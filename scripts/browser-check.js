#!/usr/bin/env node
// Loads every example in a real headless Chrome and checks that it renders,
// still works, and logs no errors, then runs the real-browser tests in
// tests/browser/ (keyed moves and focus, teardown). No dependencies: node:http serves the
// repo, and Chrome is driven over the DevTools protocol with Node's built-in
// WebSocket. Uses $CHROME, or the first of google-chrome, chromium and
// chromium-browser on the PATH.
//
//   node scripts/browser-check.js

import { spawn } from "node:child_process"
import { access, mkdtemp, readFile, rm } from "node:fs/promises"
import { createServer } from "node:http"
import { tmpdir } from "node:os"
import { delimiter, extname, join, resolve, sep } from "node:path"

/**
 * A page to load: `ready` is evaluated in the page until it is true; then
 * `act` runs and `after` is evaluated until it is true. `results` is
 * evaluated last, for a test page: a list of named results, each failed one
 * with an `error`, and `known` for an open issue that is reported without
 * failing the run.
 * @typedef {{ page: string, ready: string, act?: string, after?: string, results?: string }} Check
 * @typedef {{ name: string, error?: string, known?: boolean }} Result
 */

// The todo, todo-core and SSR examples are the same app: adding a todo puts
// it first, which also changes the h1 (for SSR this proves hydration took
// over the server-rendered page)
const addTodo = {
  act: `document.querySelector("input[name=todo]").value = "Buy milk"
    document.querySelector("form").requestSubmit()`,
  after: `document.querySelector("h1")?.textContent === "Buy milk" &&
    document.querySelector("li")?.textContent.startsWith("Buy milk")`,
}
const h1Is = (/** @type {string} */ text) =>
  `document.querySelector("h1")?.textContent === ${JSON.stringify(text)}`
const color = (/** @type {number} */ i) =>
  `getComputedStyle(document.querySelectorAll("p")[${i}]).color`

/** @type {Check[]} */
const checks = [
  { page: "examples/todo/index.html", ready: h1Is("Write todos"), ...addTodo },
  {
    page: "examples/todo-core/index.html",
    ready: h1Is("Write todos"),
    ...addTodo,
  },
  // @scope applies inside the scoped element and stops at its boundary
  {
    page: "examples/scopedcss/index.html",
    ready: `${color(0)} === "rgb(170, 170, 170)" && ${color(1)} === "rgb(241, 241, 241)"`,
  },
  {
    page: "examples/jsx/index.html",
    ready: `document.body.textContent.includes("Hello world")`,
  },
  {
    page: "examples/loader/index.html",
    ready: `document.body.textContent.includes("Content loaded")`,
  },
  { page: "examples/ssr/index.html", ready: h1Is("Write todos"), ...addTodo },
  {
    page: "examples/ssr/index-nobuild.html",
    ready: h1Is("Write todos"),
    ...addTodo,
  },
  {
    page: "tests/browser/index.html",
    ready: "Array.isArray(globalThis.skruvBrowserTests)",
    results: "globalThis.skruvBrowserTests",
  },
]

const root = resolve(import.meta.dirname, "..")
const timeout = 10_000
const sleep = (/** @type {number} */ ms) =>
  new Promise((r) => setTimeout(r, ms))

/** @type {Record<string, string>} */
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".map": "application/json",
}
const server = createServer(async (req, res) => {
  const path = resolve(
    root,
    `.${decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)}`,
  )
  if (!path.startsWith(root + sep)) {
    res.statusCode = 403
    res.end()
    return
  }
  try {
    const body = await readFile(path)
    res.setHeader("content-type", types[extname(path)] ?? "text/plain")
    res.end(body)
  } catch {
    // Chrome asks for /favicon.ico on its own; that is not an example's error
    res.statusCode = path.endsWith("favicon.ico") ? 204 : 404
    res.end()
  }
})
await new Promise((r) => server.listen(0, "127.0.0.1", () => r(undefined)))
const address = server.address()
const origin = `http://127.0.0.1:${typeof address === "object" ? address?.port : ""}`

/** The Chrome to use: $CHROME, or the first known name on the PATH. */
const findChrome = async () => {
  if (process.env.CHROME) {
    await access(process.env.CHROME).catch(() => {
      throw new Error(`CHROME=${process.env.CHROME} does not exist`)
    })
    return process.env.CHROME
  }
  for (const name of ["google-chrome", "chromium", "chromium-browser"]) {
    for (const dir of (process.env.PATH ?? "").split(delimiter)) {
      const path = join(dir, name)
      try {
        await access(path)
        return path
      } catch {}
    }
  }
  throw new Error("no Chrome found: set CHROME to its path")
}

const profile = await mkdtemp(join(tmpdir(), "skruv-browser-check-"))
const chromePath = await findChrome()
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--no-first-run",
    `--user-data-dir=${profile}`,
    "--remote-debugging-port=0",
    "about:blank",
  ],
  // stderr is kept to explain a failed start
  { stdio: ["ignore", "ignore", "pipe"] },
)
/** @type {Error | undefined} */
let chromeError
chrome.on("error", (e) => {
  chromeError = e
})
/** How Chrome exited, if it did */
let chromeExit = ""
chrome.on("exit", (code, signal) => {
  chromeExit = signal ? `killed by ${signal}` : `exited with code ${code}`
})
/** The end of Chrome's stderr */
let chromeOutput = ""
chrome.stderr?.on("data", (data) => {
  chromeOutput = (chromeOutput + data).slice(-4000)
})

let failed = false
try {
  // Chrome writes the port it chose to DevToolsActivePort. A first start on
  // a fresh machine (e.g. a CI runner) can take a while
  const startTimeout = 30_000
  let port = ""
  for (
    const start = Date.now();
    !port && !chromeError && !chromeExit && Date.now() - start < startTimeout;
  ) {
    await sleep(100)
    port = await readFile(join(profile, "DevToolsActivePort"), "utf8").then(
      (text) => text.split("\n")[0] ?? "",
      () => "",
    )
  }
  if (!port) {
    const reason =
      chromeError?.message ??
      (chromeExit ||
        `no DevToolsActivePort in ${profile} after ${startTimeout / 1000}s`)
    throw new Error(
      `Chrome (${chromePath}) did not start: ${reason}${
        chromeOutput ? `\nChrome's output:\n${chromeOutput.trim()}` : ""
      }`,
    )
  }
  const targets =
    /** @type {{ type: string, webSocketDebuggerUrl: string }[]} */ (
      await (await fetch(`http://127.0.0.1:${port}/json`)).json()
    )
  const target = targets.find((t) => t.type === "page")
  if (!target) {
    throw new Error("Chrome has no page to drive")
  }
  const ws = new WebSocket(target.webSocketDebuggerUrl)
  await new Promise((r) => ws.addEventListener("open", r, { once: true }))

  /** @type {string[]} */
  let errors = []
  let nextId = 0
  /** @type {Map<number, (result: any) => void>} */
  const pending = new Map()
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data))
    if (msg.id) {
      pending.get(msg.id)?.(msg)
      pending.delete(msg.id)
    } else if (msg.method === "Runtime.exceptionThrown") {
      const details = msg.params.exceptionDetails
      errors.push(details.exception?.description ?? details.text)
    } else if (
      msg.method === "Runtime.consoleAPICalled" &&
      msg.params.type === "error"
    ) {
      errors.push(
        msg.params.args
          .map((/** @type {{ value?: unknown }} */ a) => a.value)
          .join(" "),
      )
    } else if (
      msg.method === "Log.entryAdded" &&
      msg.params.entry.level === "error"
    ) {
      errors.push(`${msg.params.entry.text} ${msg.params.entry.url ?? ""}`)
    }
  })
  /**
   * @param {string} method
   * @param {object} [params]
   * @returns {Promise<any>}
   */
  const send = (method, params = {}) =>
    new Promise((r) => {
      const id = ++nextId
      pending.set(id, r)
      ws.send(JSON.stringify({ id, method, params }))
    })
  /** @param {string} expression */
  const evaluate = async (expression) =>
    (await send("Runtime.evaluate", { expression, returnByValue: true })).result
      ?.result?.value
  /** @param {string} expression */
  const waitFor = async (expression) => {
    for (const start = Date.now(); Date.now() - start < timeout; ) {
      if ((await evaluate(expression)) === true) {
        return true
      }
      await sleep(50)
    }
    return false
  }

  await send("Runtime.enable")
  await send("Log.enable")
  for (const check of checks) {
    errors = []
    await send("Page.navigate", { url: `${origin}/${check.page}` })
    let problem = ""
    if (!(await waitFor(check.ready))) {
      problem = `not rendered: ${check.ready}`
    } else if (check.act) {
      await evaluate(check.act)
      if (check.after && !(await waitFor(check.after))) {
        problem = `no update: ${check.after}`
      }
    }
    /** @type {Result[]} */
    const results =
      !problem && check.results ? ((await evaluate(check.results)) ?? []) : []
    await sleep(100) // late errors
    if (!problem && errors.length) {
      problem = `errors: ${errors.join("; ")}`
    }
    const failures = results.filter((r) => r.error && !r.known)
    failed ||= Boolean(problem) || failures.length > 0
    const ok = !problem && !failures.length
    console.log(
      `${ok ? "✔" : "✖"} ${check.page}${problem ? ` (${problem})` : ""}`,
    )
    for (const { name, error, known } of results) {
      if (known) {
        console.log(
          error
            ? `  ⚠ ${name} (known issue: ${error})`
            : `  ✔ ${name} (marked as a known issue, but passes: unmark it)`,
        )
      } else {
        console.log(
          `  ${error ? "✖" : "✔"} ${name}${error ? ` (${error})` : ""}`,
        )
      }
    }
  }
  ws.close()
} catch (e) {
  failed = true
  console.error(e)
} finally {
  chrome.kill()
  server.close()
  await rm(profile, { recursive: true, force: true }).catch(() => {})
}
process.exitCode = failed ? 1 : 0
