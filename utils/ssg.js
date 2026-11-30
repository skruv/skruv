#!/usr/bin/env node
// skruv-ssg <location> <bundle.js> <output>: render the bundle once, in a
// fresh node:vm context (see renderBundle.js), and write the page to a file.
import { readFile, writeFile } from "node:fs/promises"

import {
  compileBundle,
  parseCommandLine,
  renderBundle,
} from "./renderBundle.js"

const {
  positionals: [location = "", input = "", output = ""],
  renderTimeout,
} = parseCommandLine(
  process.argv.slice(2),
  "skruv-ssg [--render-timeout=10s] <location> <bundle.js> <output>",
  3,
)
const bundle = await compileBundle(await readFile(input, "utf8"), input)
try {
  const { body } = await renderBundle(bundle, location, {
    timeout: renderTimeout,
  })
  await writeFile(output, body)
} catch (e) {
  console.error(`skruv-ssg: ${/** @type {Error} */ (e).message}`)
  process.exit(1)
}
