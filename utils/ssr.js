#!/usr/bin/env node
// skruv-ssr <bundle.js>: an HTTP server that renders the bundle for each
// request, each in a fresh node:vm context (see renderBundle.js).
// Port: $PORT, default 8000.
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"

import {
  compileBundle,
  parseCommandLine,
  renderBundle,
} from "./renderBundle.js"

const {
  positionals: [input = ""],
  renderTimeout,
} = parseCommandLine(
  process.argv.slice(2),
  "skruv-ssr [--render-timeout=10s] <bundle.js>  (port: $PORT, default 8000)",
  1,
)
// Compiled once; each request reuses the compiled code
const bundle = await compileBundle(await readFile(input, "utf8"), input)

const server = createServer()
server.on("request", async (req, res) => {
  let url
  try {
    url = new URL(req.url ?? "/", `http://${req.headers.host || "localhost"}`)
  } catch {
    res.statusCode = 400
    res.end("Invalid URL")
    return
  }
  try {
    const { body, status, headers } = await renderBundle(bundle, url, {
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
