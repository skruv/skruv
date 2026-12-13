// examples/ssr-data: the server sends the state it loaded in the page, as
// JSON, so the browser does not load it again
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { promisify } from "node:util"
import { compileBundle, renderBundle } from "../utils/renderBundle.js"
import { root } from "./server.js"

const run = promisify(execFile)

/** @type {Awaited<ReturnType<typeof compileBundle>>} */
let compiled
/** @type {string} */
let dir = ""
before(async () => {
  dir = await mkdtemp(join(tmpdir(), "skruv-ssr-data-"))
  const output = join(dir, "index.min.js")
  await run(
    process.execPath,
    [join(root, "utils/bundle.js"), "index.js", output],
    { cwd: join(root, "examples/ssr-data") },
  )
  compiled = await compileBundle(await readFile(output, "utf8"))
})
after(() => rm(dir, { recursive: true, force: true }))

/**
 * Render the page with `fetch` answering every request with `respond()`.
 * @param {() => Response} respond
 */
const renderWith = async (respond) => {
  const realFetch = globalThis.fetch
  /** @type {string[]} */
  const requested = []
  globalThis.fetch = async (url) => {
    requested.push(String(url))
    return respond()
  }
  try {
    return { ...(await renderBundle(compiled, "http://localhost/")), requested }
  } finally {
    globalThis.fetch = realFetch
  }
}

/** The state the page sends, parsed, or undefined without one. @param {string} body */
const sentState = (body) => {
  const json = body.match(
    // up to the real end: an escaped one inside reads `<\/script`
    /<script type="application\/json" id="skruv-state">([\s\S]*?)<\/script>/,
  )?.[1]
  return json === undefined ? undefined : JSON.parse(json)
}

test("the page has the loaded todos and the state they came from", async () => {
  const todos = [
    { text: "Buy milk", done: false },
    { text: "</script><!-- not the end", done: true },
  ]
  const { body, status, requested } = await renderWith(() =>
    Response.json(todos),
  )
  assert.equal(status, 200)
  assert.deepEqual(requested, ["http://127.0.0.1:3000/api/todos.json"])
  assert.match(body, /Buy milk<\/label><\/li>/)
  assert.match(body, /&lt;\/script&gt;&lt;!-- not the end<\/label>/)
  // Text that would end the script is escaped, and still parses as the
  // same JSON
  assert.deepEqual(sentState(body), { todos, loaded: true })
  // The state comes before the app's script
  assert.ok(
    body.indexOf('id="skruv-state"') < body.indexOf('<script type="module">'),
  )
})

test("each render loads and sends its own state", async () => {
  let n = 0
  const first = await renderWith(() =>
    Response.json([{ text: `todo ${++n}`, done: false }]),
  )
  const second = await renderWith(() =>
    Response.json([{ text: `todo ${++n}`, done: false }]),
  )
  assert.equal(sentState(first.body).todos[0].text, "todo 1")
  assert.equal(sentState(second.body).todos[0].text, "todo 2")
})

test("a failed load shows the error, and sends a state that is not loaded", async () => {
  const { body, status } = await renderWith(
    () => new Response("", { status: 503 }),
  )
  assert.equal(status, 200)
  assert.match(body, /<p role="alert">Could not load: HTTP 503<\/p>/)
  // The browser then tries again
  assert.deepEqual(sentState(body), { todos: [], loaded: false })
})
