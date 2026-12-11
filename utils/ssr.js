#!/usr/bin/env node
// skruv-ssr <bundle.js>: an HTTP server that renders the bundle for each
// request, each in a fresh node:vm context (see renderBundle.js).
// Port: $PORT, default 8000; address: $HOST, default every interface.
// Pages are rendered for --origin (default http://localhost:$PORT), never
// for the Host header the client sends.
import { readFile } from "node:fs/promises"
import { createServer } from "node:http"

import {
  compileBundle,
  listen,
  parseCommandLine,
  respond,
  serverPort,
} from "./renderBundle.js"

const {
  positionals: [input = ""],
  renderTimeout,
  origin: originOption,
} = parseCommandLine(
  process.argv.slice(2),
  "skruv-ssr [--render-timeout=10s] [--origin=https://example.com] <bundle.js>  (port: $PORT, default 8000; address: $HOST, default every interface)",
  1,
  { withOrigin: true },
)
const port = serverPort()
// The pages' location: never taken from the request's Host header
const origin = originOption ?? `http://localhost:${port}`
// Compiled once; each request reuses the compiled code
const bundle = await compileBundle(await readFile(input, "utf8"), input)

const server = createServer((req, res) =>
  respond(req, res, bundle, { origin, timeout: renderTimeout }),
)
listen(server, "skruv-ssr", port, origin)
