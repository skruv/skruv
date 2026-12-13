#!/usr/bin/env node

import { bundleOptions } from "./esbuildBundleOptions.js"
import esbuild from "./esbuildPeer.js"

const input = globalThis?.process?.argv?.[2]
const output = globalThis?.process?.argv?.[3]

if (!input || !output) {
  console.error("please supply one input file and one output path")
  globalThis.process.exit(1)
}

;(async () => {
  await esbuild.build(bundleOptions(input, output, "skruv/react"))
})()
