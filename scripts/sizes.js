#!/usr/bin/env node
// Prints what skruv costs an app, minified and compressed, and fails when a
// size goes over its limit, so growth is a decision rather than an accident.
// The core is the published skruv.min.js; the other rows are what an app
// bundles from skruv with esbuild (as skruv-bundle does: ESM, minified).
//
//   node scripts/sizes.js
//
// Raise a limit in the same change that needs it, and say why in the
// changelog.

import { readFile } from "node:fs/promises"
import { join, resolve } from "node:path"
import { brotliCompressSync, constants, gzipSync } from "node:zlib"
import esbuild from "../utils/esbuildPeer.js"

const root = resolve(import.meta.dirname, "..")

/**
 * What an app imports, and the most it may cost brotli-compressed, in bytes.
 * @type {{ name: string, imports?: string[], file?: string, limit: number }[]}
 */
const rows = [
  { name: "core (skruv.min.js)", file: "skruv.min.js", limit: 2600 },
  {
    name: "core + state + syncify + memo",
    imports: [
      "skruv.js",
      "utils/state.js",
      "utils/syncify.js",
      "utils/memo.js",
    ],
    limit: 6300,
  },
  {
    name: "  + scoped CSS + follow",
    imports: [
      "skruv.js",
      "utils/state.js",
      "utils/syncify.js",
      "utils/memo.js",
      "utils/css.js",
      "utils/generators/follow.js",
    ],
    limit: 6700,
  },
]

/**
 * The minified bundle of everything `imports` export.
 * @param {string[]} imports
 */
const bundle = async (imports) => {
  const result = await esbuild.build({
    stdin: {
      contents: imports
        .map((file) =>
          file.includes("/generators/")
            ? `export { default as ${file.replace(/.*\/|\.js$/g, "")} } from ${JSON.stringify(join(root, file))}`
            : `export * from ${JSON.stringify(join(root, file))}`,
        )
        .join("\n"),
      resolveDir: root,
      loader: "js",
    },
    bundle: true,
    minify: true,
    format: "esm",
    write: false,
    logLevel: "silent",
  })
  return result.outputFiles[0].contents
}

let over = false
console.log("brotli    gzip  minified  limit  ")
for (const row of rows) {
  const code = row.file
    ? await readFile(join(root, row.file))
    : await bundle(row.imports ?? [])
  const brotli = brotliCompressSync(code, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
  }).length
  const gzip = gzipSync(code, { level: 9 }).length
  const fits = brotli <= row.limit
  over ||= !fits
  console.log(
    `${String(brotli).padStart(6)}  ${String(gzip).padStart(6)}  ${String(code.length).padStart(8)}  ${String(row.limit).padStart(5)}  ${row.name}${fits ? "" : "  OVER THE LIMIT"}`,
  )
}
await esbuild.stop()
if (over) {
  console.error(
    "A size is over its limit (scripts/sizes.js): make it smaller, or raise the limit and say why in the changelog.",
  )
  process.exit(1)
}
