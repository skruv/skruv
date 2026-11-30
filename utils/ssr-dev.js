#!/usr/bin/env node
// skruv-ssr-dev <entry> <bundle.js>: like skruv-ssr, but bundles <entry> to
// <bundle.js> with esbuild in watch mode, renders the latest build and
// reloads the page after each rebuild. Port: $PORT, default 8000.
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import esbuild from "esbuild-wasm"

import httpPlugin from "./esbuildHttpPlugin.js"
import {
  compileBundle,
  parseCommandLine,
  renderBundle,
} from "./renderBundle.js"

const {
  positionals: [input = "", output = ""],
  renderTimeout,
} = parseCommandLine(
  process.argv.slice(2),
  "skruv-ssr-dev [--render-timeout=10s] <entry> <bundle.js>  (port: $PORT, default 8000)",
  2,
)

/** @type {Array<() => void>} */
const listeners = []

/** @type {(bundle: import("./renderBundle.js").CompiledBundle) => void} */
let firstBuild = () => {}
/** The latest successful build, compiled once per build. */
let latest = new Promise(
  /** @param {(bundle: import("./renderBundle.js").CompiledBundle) => void} resolve */
  (resolve) => {
    firstBuild = resolve
  },
)

/** @type {esbuild.Plugin} */
const reloadPlugin = {
  name: "skruv-ssr-dev-reload",
  setup(build) {
    build.onEnd(async (result) => {
      console.log(`build ended with ${result.errors.length} errors`)
      if (!result.errors.length) {
        const bundle = await compileBundle(
          await readFile(output, "utf8"),
          output,
        )
        latest = Promise.resolve(bundle)
        firstBuild(bundle)
      }
      for (const listener of [...listeners]) {
        listener()
      }
    })
  },
}

const ctx = await esbuild.context({
  bundle: true,
  minify: true,
  format: "esm",
  sourcemap: "inline",
  entryPoints: [input],
  jsx: "automatic",
  jsxImportSource: "skruv",
  banner: {
    js: ' (() => new EventSource("/_skruv_sse_reload").addEventListener("reload", () => { location.reload() }))();',
  },
  plugins: [httpPlugin, reloadPlugin],
  outfile: output,
})
await ctx.watch()

const server = createServer()
server.on("request", async (req, res) => {
  if (req.url === "/_skruv_sse_reload") {
    res.statusCode = 200
    res.setHeader("content-type", "text/event-stream; charset=utf-8")
    const listener = () => {
      res.write("retry: 1000\nevent: reload\ndata: reload\n\n\n")
    }
    listeners.push(listener)
    res.on("close", () => {
      listeners.splice(listeners.indexOf(listener), 1)
    })
    setTimeout(() => {
      if (!res.writableEnded) {
        res.write("retry: 1000\nevent: ping\n\n\n")
      }
    }, 1000)
    return
  }
  let url
  try {
    url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`)
  } catch {
    res.statusCode = 400
    res.end("Invalid URL")
    return
  }
  try {
    const { body, status, headers } = await renderBundle(await latest, url, {
      timeout: renderTimeout,
    })
    res.statusCode = status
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
  `listening on http://127.0.0.1:${port}. Change port with the environment variable PORT`,
)
