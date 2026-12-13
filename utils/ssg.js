#!/usr/bin/env node
// skruv-ssg <location> <bundle.js> <output>: render the bundle once, in a
// fresh node:vm context (see renderBundle.js), and write the page to a file.
import { readFile, writeFile } from "node:fs/promises"

import {
  compileBundle,
  parseCommandLine,
  renderBundle,
} from "./renderBundle.js"

const usage = "skruv-ssg [--render-timeout=10s] <location> <bundle.js> <output>"
const {
  positionals: [location = "", input = "", output = ""],
  renderTimeout,
} = parseCommandLine(process.argv.slice(2), usage, 3)

/**
 * Stop with `message` and the usage: the arguments are wrong.
 * @param {string} message
 * @returns {never}
 */
const usageError = (message) => {
  console.error(`skruv-ssg: ${message}\nusage: ${usage}`)
  process.exit(1)
}
// The location comes first: a file name here means the arguments are swapped
if (!/^https?:$/.test(URL.parse(location)?.protocol ?? "")) {
  usageError(`the location must be an http(s) URL, got "${location}"`)
}
/** @type {string} */
let source
try {
  source = await readFile(input, "utf8")
} catch (e) {
  // usageError exits: the assignment only tells the type checker so
  source = usageError(
    `cannot read the bundle "${input}" (${/** @type {NodeJS.ErrnoException} */ (e).code ?? e})`,
  )
}
/** @type {Awaited<ReturnType<typeof compileBundle>>} */
let bundle
try {
  bundle = await compileBundle(source, input)
} catch (e) {
  console.error(`skruv-ssg: ${/** @type {Error} */ (e).message}`)
  process.exit(1)
}
try {
  const { body } = await renderBundle(bundle, location, {
    timeout: renderTimeout,
  })
  await writeFile(output, body)
} catch (e) {
  console.error(`skruv-ssg: ${/** @type {Error} */ (e).message}`)
  process.exit(1)
}
