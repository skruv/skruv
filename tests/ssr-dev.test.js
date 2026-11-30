// skruv-ssr-dev, run as a user runs it: a command that bundles and watches an
// entry in a project that has skruv in node_modules, and serves its renders
import assert from "node:assert/strict"
import { execFile, spawn } from "node:child_process"
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { createServer } from "node:http"
import { connect } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { after, before, describe, test } from "node:test"
import { promisify } from "node:util"

const root = resolve(import.meta.dirname, "..")
const script = join(root, "utils/ssr-dev.js")
// Node writes a child's coverage only when it exits normally, and a server
// is stopped with a signal: exit normally on SIGTERM instead
const exitOnSigterm =
  'data:text/javascript,process.on("SIGTERM",()=>process.exit(0))'

/**
 * An app whose page shows `text`. /boom throws, and /hang never finishes.
 * @param {string} text
 */
const appSource = (text) => `
import { elementFactory, render } from "skruv"
import { hydrationPromise, syncify } from "skruv/utils/syncify.js"
const { html, head, body, p } = elementFactory
export default async () => {
  if (location.pathname === "/boom") throw new Error("boom")
  const content = location.pathname === "/hang" ? new Promise(() => {}) : ${JSON.stringify(text)}
  const dom = syncify(html(head(), body(p(content))))
  await hydrationPromise
  render(dom)
}
`

/** A port that was free a moment ago */
const freePort = () =>
  new Promise((resolvePort) => {
    const server = createServer().listen(0, () => {
      const address = server.address()
      server.close(() =>
        resolvePort(typeof address === "object" ? address?.port : 0),
      )
    })
  })

/**
 * Resolves once `check()` is true, polling every 20 ms; fails after `ms`.
 * @param {() => boolean} check
 * @param {string} what
 * @param {number} [ms]
 */
const until = async (check, what, ms = 15_000) => {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > ms) {
      throw new Error(`timed out waiting for ${what}`)
    }
    await new Promise((r) => setTimeout(r, 20))
  }
}

describe("skruv-ssr-dev", () => {
  /** @type {string} */
  let project = ""
  /** @type {string} */
  let entry = ""
  /** @type {string} */
  let output = ""
  /** @type {import("node:child_process").ChildProcess | undefined} */
  let server
  let log = ""
  /** @type {string} */
  let base = ""
  /** How many builds have ended (with or without errors) */
  const builds = () => log.match(/build ended with \d+ errors/g)?.length ?? 0

  before(async () => {
    project = await mkdtemp(join(tmpdir(), "skruv-ssr-dev-"))
    await mkdir(join(project, "node_modules"))
    await symlink(root, join(project, "node_modules/skruv"), "dir")
    entry = join(project, "app.js")
    output = join(project, "app.min.js")
    await writeFile(entry, appSource("first"))
    const port = await freePort()
    base = `http://127.0.0.1:${port}`
    server = spawn(
      process.execPath,
      [
        "--import",
        exitOnSigterm,
        script,
        "--render-timeout=200ms",
        entry,
        output,
      ],
      { cwd: project, env: { ...process.env, PORT: `${port}` } },
    )
    server.stdout?.on("data", (d) => {
      log += d
    })
    server.stderr?.on("data", (d) => {
      log += d
    })
    await until(
      () => log.includes("listening on") && builds() > 0,
      "the first build and the server",
    )
  })

  after(async () => {
    if (server && server.exitCode === null) {
      const exited = new Promise((r) => server?.once("exit", r))
      server.kill("SIGTERM")
      await exited
    }
    await rm(project, { recursive: true, force: true })
  })

  /** @param {string} path */
  const get = async (path) => {
    const res = await fetch(base + path)
    return { status: res.status, body: await res.text() }
  }

  test("renders the first build, which reloads the page after rebuilds", async () => {
    assert.equal(log.match(/build ended with (\d+) errors/)?.[1], "0")
    const page = await get("/")
    assert.equal(page.status, 200)
    assert.match(page.body, /<p>first<\/p>/)
    assert.ok(
      (await readFile(output, "utf8")).includes("/_skruv_sse_reload"),
      "the bundle listens for reloads",
    )
  })

  test("a change rebuilds, sends a reload event and serves the new build", async () => {
    const controller = new AbortController()
    const res = await fetch(`${base}/_skruv_sse_reload`, {
      signal: controller.signal,
    })
    assert.equal(
      res.headers.get("content-type"),
      "text/event-stream; charset=utf-8",
    )
    const reader = /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (
      res.body?.getReader()
    )
    let events = ""
    const reading = (async () => {
      const decoder = new TextDecoder()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) return
          events += decoder.decode(value)
        }
      } catch {
        // aborted below
      }
    })()
    await until(
      () => events.includes("event: ping"),
      "the keep-alive ping",
      5000,
    )

    const before = builds()
    await writeFile(entry, appSource("second"))
    await until(() => events.includes("event: reload"), "the reload event")
    assert.ok(builds() > before)
    assert.match((await get("/")).body, /<p>second<\/p>/)
    controller.abort() // the server forgets this listener
    await reading
  })

  test("a failed build keeps serving the last good one", async () => {
    const before = builds()
    await writeFile(entry, "export default (")
    await until(() => builds() > before, "the failed build")
    assert.match(log, /build ended with 1 errors/)
    assert.match((await get("/")).body, /<p>second<\/p>/)
    await writeFile(entry, appSource("second"))
    await until(() => builds() > before + 1, "the fixed build")
  })

  test("an error in the app is a 500", async () => {
    const page = await get("/boom")
    assert.equal(page.status, 500)
    assert.equal(page.body, "SSR internal error")
  })

  test("--render-timeout limits a render", async () => {
    const started = Date.now()
    const page = await get("/hang")
    assert.equal(page.status, 500)
    assert.ok(Date.now() - started < 5000)
    assert.match(log, /timed out after 200ms/)
  })

  /**
   * Sends `request` as is over a socket and returns the raw response.
   * @param {string} request
   * @returns {Promise<string>}
   */
  const raw = (request) =>
    new Promise((resolveResponse, reject) => {
      const socket = connect(Number(new URL(base).port), "127.0.0.1", () => {
        socket.write(request)
      })
      let data = ""
      socket.on("data", (d) => {
        data += d
      })
      socket.on("end", () => resolveResponse(data))
      socket.on("error", reject)
    })

  test("a request whose URL cannot be parsed is a 400", async () => {
    const response = await raw(
      "GET / HTTP/1.1\r\nHost: [\r\nConnection: close\r\n\r\n",
    )
    assert.match(response, /^HTTP\/1\.1 400/)
    assert.match(response, /Invalid URL/)
  })

  test("a request without a Host header (HTTP/1.0) is rendered", async () => {
    const response = await raw("GET / HTTP/1.0\r\n\r\n")
    assert.match(response, /^HTTP\/1\.1 200/)
    assert.match(response, /<p>second<\/p>/)
  })
})

test("skruv-ssr-dev without an entry and a bundle path prints its usage", async () => {
  await assert.rejects(
    promisify(execFile)(process.execPath, [script, "only-entry.js"]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code === 1 && e.stderr.includes("usage: skruv-ssr-dev"),
  )
})
