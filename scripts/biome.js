#!/usr/bin/env node
// Runs Biome through its WebAssembly build (@biomejs/wasm-nodejs) so linting
// works on any platform Node runs on, without Biome's native CLI binaries.
//
//   node scripts/biome.js           like `biome ci`: report lint, assist and
//                                   format problems, exit 1 if there are any
//   node scripts/biome.js --write   like `biome check --write`: apply safe
//                                   fixes and formatting, then report what is left

import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join, relative, resolve } from "node:path"
import { styleText } from "node:util"
import { DiagnosticPrinter, Workspace } from "@biomejs/wasm-nodejs"

const write = process.argv.includes("--write")
const root = resolve(import.meta.dirname, "..")
/** @type {import("@biomejs/wasm-nodejs").RuleCategories} */
const categories = ["syntax", "lint", "action"]

const workspace = new Workspace()
const { projectKey } = workspace.openProject({
  path: root,
  openUninitialized: true,
})
workspace.updateSettings({
  projectKey,
  workspaceDirectory: root,
  configuration: JSON.parse(readFileSync(join(root, "biome.json"), "utf8")),
})

/** @param {string} dir @returns {Generator<string>} */
function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue
    const path = join(dir, entry.name)
    const isDir = entry.isDirectory()
    if (
      workspace.isPathIgnored({
        projectKey,
        path,
        features: [],
        ignoreKind: "ancestors",
        isDir,
      })
    ) {
      continue
    }
    if (isDir) yield* walk(path)
    else if (entry.isFile()) yield path
  }
}

// printDiagnostics renders HTML; turn it into terminal text
const colors = /** @type {Record<string, Parameters<typeof styleText>[0]>} */ ({
  Tomato: "red",
  Orange: "yellow",
  lightgreen: "green",
  rgb: "blue",
})
/** @param {string} html */
const toTerminal = (html) =>
  html
    .replace(/<a href="[^"]*">([^<]*)<\/a>/g, "$1")
    .replace(/<strong>([^<]*)<\/strong>/g, (_, text) => styleText("bold", text))
    .replace(
      /<span style="color: ([a-zA-Z]+)[^"]*;?">([^<]*)<\/span>/g,
      (_, color, text) =>
        colors[color] ? styleText(colors[color], text) : text,
    )
    .replace(/<[^>]+>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&amp;", "&")

let checked = 0
let fixed = 0
let errors = 0
let warnings = 0

for (const path of walk(root)) {
  const { featuresSupported } = workspace.fileFeatures({
    projectKey,
    path,
    features: ["format", "lint", "assist"],
    // Skip files inside ignored folders too, as the biome CLI does
    ignoreKind: "ancestors",
  })
  const supports = (/** @type {"format" | "lint" | "assist"} */ feature) =>
    featuresSupported[feature] === "supported"
  const canFormat = supports("format")
  if (!canFormat && !supports("lint") && !supports("assist")) continue

  checked++
  const name = relative(root, path)
  const original = readFileSync(path, "utf8")
  workspace.openFile({
    projectKey,
    path,
    content: { type: "fromClient", content: original, version: 0 },
  })
  try {
    let content = original
    if (write) {
      const result = workspace.fixFile({
        projectKey,
        path,
        fixFileMode: "safeFixes",
        shouldFormat: canFormat,
        ruleCategories: categories,
      })
      if (result.code !== original) {
        content = result.code
        writeFileSync(path, content)
        workspace.changeFile({ projectKey, path, content, version: 1 })
        fixed++
      }
    }

    const { diagnostics } = workspace.pullDiagnostics({
      projectKey,
      path,
      categories,
    })
    // Like the CLI, an assist action that would change the file is an error
    const reported = diagnostics.map((d) =>
      d.category?.startsWith("assist/")
        ? { ...d, severity: /** @type {const} */ ("error") }
        : d,
    )
    const hasSyntaxErrors = diagnostics.some(
      (d) => d.category === "parse" && d.severity === "error",
    )
    if (reported.length) {
      const printer = new DiagnosticPrinter(name, content)
      for (const d of reported) printer.print_verbose(d)
      process.stdout.write(toTerminal(printer.finish()))
    }
    for (const d of reported) {
      if (d.severity === "error" || d.severity === "fatal") errors++
      else if (d.severity === "warning") warnings++
    }

    if (canFormat) {
      const problem = hasSyntaxErrors
        ? "Code formatting aborted due to parsing errors"
        : workspace.formatFile({ projectKey, path }).code !== content
          ? "File content differs from formatting output"
          : undefined
      if (problem) {
        errors++
        console.log(
          `${styleText("bold", name)} format ${styleText("red", `✖ ${problem}`)}\n`,
        )
      }
    }
  } finally {
    workspace.closeFile({ projectKey, path })
  }
}

/** @param {number} n @param {string} word */
const count = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`
console.log(
  `Checked ${count(checked, "file")}.` +
    (write ? ` Fixed ${count(fixed, "file")}.` : "") +
    (warnings ? ` Found ${count(warnings, "warning")}.` : "") +
    (errors ? ` Found ${count(errors, "error")}.` : ""),
)
if (errors) process.exitCode = 1
