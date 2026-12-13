#!/usr/bin/env node
// skruv-ssr-dev <entry> <bundle.js>: like skruv-ssr, but bundles <entry> to
// <bundle.js> with esbuild in watch mode, renders the latest build and
// reloads the page after each rebuild. Port: $PORT, default 8000; address:
// $HOST, default every interface. Pages are rendered for --origin (default
// http://localhost:$PORT), never for the Host header the client sends.
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"
import httpPlugin from "./esbuildHttpPlugin.js"
import esbuild from "./esbuildPeer.js"
import {
  compileBundle,
  listen,
  parseCommandLine,
  respond,
  serverPort,
} from "./renderBundle.js"

const {
  positionals: [input = "", output = ""],
  renderTimeout,
  origin: originOption,
} = parseCommandLine(
  process.argv.slice(2),
  "skruv-ssr-dev [--render-timeout=10s] [--origin=https://example.com] <entry> <bundle.js>  (port: $PORT, default 8000; address: $HOST, default every interface)",
  2,
  { withOrigin: true },
)
const port = serverPort()
// The pages' location: never taken from the request's Host header
const origin = originOption ?? `http://localhost:${port}`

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

/** @type {import("esbuild-wasm").Plugin} */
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
  await respond(req, res, latest, { origin, timeout: renderTimeout })
})

listen(server, "skruv-ssr-dev", port, origin)
