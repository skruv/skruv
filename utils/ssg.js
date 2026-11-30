#!/usr/bin/env node
// skruv-ssg <location> <bundle.js> <output>: render the bundle once, in a
// fresh node:vm context (see renderBundle.js), and write the page to a file.
import { readFile, writeFile } from "node:fs/promises"

import { compileBundle, renderBundle } from "./renderBundle.js"

const [location, input, output] = process.argv.slice(2)

if (!location || !input || !output) {
  console.error(
    "please supply a location url, one input file and one output path",
  )
  process.exit(1)
}
const bundle = await compileBundle(await readFile(input, "utf8"), input)
const { body } = await renderBundle(bundle, location)
await writeFile(output, body)
