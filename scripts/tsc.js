#!/usr/bin/env node
// Runs tsc from TypeScript's official WebAssembly build
// (@typescript/typescript-wasip1-wasm) under Node's WASI, so type checking works
// on any platform Node runs on, without TypeScript 7's native binaries.
// Arguments are passed through to tsc.
//
// Node marks WASI experimental; run with --disable-warning=ExperimentalWarning
// to hide the notice.

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { WASI } from "node:wasi"

const root = resolve(import.meta.dirname, "..")
// tsc sees the repo at /repo: mounting it at / makes tsc fail on an empty path
const mount = "/repo"

const wasi = new WASI({
  version: "preview1",
  args: ["tsc", ...process.argv.slice(2)],
  env: { PWD: mount },
  preopens: { [mount]: root },
  returnOnExit: true,
})
const wasm = readFileSync(
  fileURLToPath(
    import.meta.resolve("@typescript/typescript-wasip1-wasm/lib/tsc.wasm"),
  ),
)
const instance = await WebAssembly.instantiate(
  await WebAssembly.compile(wasm),
  /** @type {WebAssembly.Imports} */ (wasi.getImportObject()),
)
process.exitCode = wasi.start(instance)
