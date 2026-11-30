#!/usr/bin/env node
/**
 * SSR server: runs the app bundle in a fresh node:vm context per request.
 *
 * Why not just `skruv-ssr` (utils/ssr.js)?
 * `skruv-ssr` re-imports the *bundle* per request, so the app's own
 * module-scope state is fresh — but skruv's own modules resolve to the same
 * cached instance, so syncify's hydration state (`hydrationPromise`, waiting
 * generators, result cache) is shared across concurrent requests. And a
 * reactive app's subscriptions never end (core design), so whatever they
 * capture stays alive for the lifetime of the process.
 *
 * This server gives every request a fresh *realm*: a fresh copy of the whole
 * module graph — fresh state, fresh syncify, fresh minidom document — and
 * after the response is sent the whole context becomes unreachable and the
 * GC reclaims it. No manual teardown, no cross-request bleed.
 *
 * Requirements:
 *   - run with `node --experimental-vm-modules`
 *     (`vm.SourceTextModule` is still an experimental API)
 *   - the bundle must be self-contained (no import statements) — the linker
 *     below turns any import into a loud error
 *   - the app exports a `default` that resolves when the render is complete
 *     (same contract as utils/ssr.js: `export default doRender`), or renders
 *     synchronously at import time
 *
 * Usage:
 *   PORT=8080 node --experimental-vm-modules server-vm.js ./index.min.js
 *
 * layers of a production server plug *around* this file, not into it.
 */
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import vm from "node:vm"

import { getContext, Location, toHTML } from "../../utils/minidom.js"

const input = process.argv[2]
if (!input) {
  console.error(
    "usage: node --experimental-vm-modules server-vm.js <bundle.js>  (port: $PORT, default 8000)",
  )
  process.exit(1)
}

// Read and compile once at startup. Per-request modules reuse the compiled
// code via cachedData, so the per-request cost is context setup + execution,
// not recompilation.
const script = await readFile(input, "utf8")
// createCachedData is missing from @types/node's SourceTextModule
const cachedData =
  /** @type {vm.SourceTextModule & { createCachedData(): Buffer }} */ (
    new vm.SourceTextModule(script)
  ).createCachedData()

const server = createServer()
server.on("request", async (req, res) => {
  let location
  try {
    const url = /** @type {string} */ (req.url)
    location = new Location(
      new URL(url, `http://${req.headers.host || "localhost"}`),
    )
  } catch {
    res.statusCode = 400
    res.end("Invalid URL")
    return
  }
  try {
    // Fresh realm per request: a fresh minidom document + DOM classes +
    // CSSOM (getContext), plus the globals the app contract uses.
    const context = {
      ...getContext(),
      location,
      skruvSSRScript: script,
      console,
      fetch,
    }
    const vmContext = vm.createContext(context)
    /** @type {vm.SourceTextModuleOptions} */
    const moduleOptions = { context: vmContext }
    if (cachedData) {
      moduleOptions.cachedData = cachedData
    }
    const runningVm = new vm.SourceTextModule(script, moduleOptions)
    // The bundle must be self-contained: any import is a contract violation
    await runningVm.link((specifier) => {
      throw new Error(
        `bundle must be self-contained (no imports), got: ${specifier}`,
      )
    })
    await runningVm.evaluate()
    // Same completion contract as utils/ssr.js. typeof/then checks, not
    // instanceof — realm-crossing values fail host instanceof checks.
    const done =
      /** @type {{ default?: (() => unknown) | PromiseLike<unknown> }} */ (
        runningVm.namespace
      ).default
    if (typeof done === "function") {
      await done()
    } else if (done && typeof done.then === "function") {
      await done
    }
    /** @type {Record<string, string>} */
    const headers = {}
    const documentElement =
      /** @type {import('../../utils/minidom.js').HTMLElement} */ (
        context.document.documentElement
      )
    const body = toHTML(documentElement, "", headers)
    res.statusCode = parseInt(headers.status, 10) || 200
    for (const key in headers) {
      res.setHeader(key, headers[key])
    }
    res.end(body)
  } catch (e) {
    console.error(e)
    res.statusCode = 500
    res.end("SSR internal error")
  }
})

const port = process.env.PORT || 8000
server.listen(port)
console.log(
  `vm-ssr listening on http://127.0.0.1:${port} — one fresh node:vm context per request (bundle: ${input})`,
)
