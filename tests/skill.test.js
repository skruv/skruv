// The agent skill (skills/skruv/SKILL.md), checked as a user copies it: its
// header is valid, and its code examples run unchanged in a project with
// skruv in node_modules
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import { promisify } from "node:util"
import { compileBundle, renderBundle } from "../utils/renderBundle.js"
import { bundleApp, makeProject, root } from "./server.js"

const run = promisify(execFile)
const skillDir = join(root, "skills/skruv")
const skill = await readFile(join(skillDir, "SKILL.md"), "utf8")

/**
 * The code of the first fenced block in `language` after the line that
 * starts with `heading`, without the block's own indentation.
 * @param {string} heading
 * @param {string} language
 */
const codeBlock = (heading, language) => {
  const lines = skill.split("\n")
  const start = lines.findIndex((line) => line.startsWith(heading))
  assert.ok(start >= 0, `SKILL.md has a "${heading}" line`)
  const open = lines.findIndex(
    (line, i) => i > start && line.trim() === `\`\`\`${language}`,
  )
  assert.ok(open > start, `"${heading}" is followed by a ${language} block`)
  const indent = lines[open]?.match(/^ */)?.[0].length ?? 0
  const close = lines.findIndex((line, i) => i > open && line.trim() === "```")
  return lines
    .slice(open + 1, close)
    .map((line) => line.slice(indent))
    .join("\n")
}

test("the header is a valid Agent Skills header", () => {
  const header = skill.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? ""
  assert.match(header, /^name: skruv$/m, "name matches the folder name")
  const description = header.match(/^description: \|\n((?: {2}.*\n?)+)/m)?.[1]
  assert.ok(description, "description is an indented block")
  assert.ok(description.length <= 1024, "description is at most 1024 chars")
  assert.match(header, /^compatibility: .*skruv \d+\.\d+\.\d+/m)
})

describe("the skill's examples", () => {
  /** @type {Awaited<ReturnType<typeof makeProject>>} */
  let project

  before(async () => {
    project = await makeProject("skruv-skill-")
    await mkdir(join(project.dir, "test"))
    await writeFile(
      join(project.dir, "package.json"),
      JSON.stringify({ type: "module" }),
    )
  })

  after(async () => {
    await project?.remove()
  })

  test("the app pattern passes the test recipe", async () => {
    await writeFile(
      join(project.dir, "app.js"),
      codeBlock("## The app pattern", "js"),
    )
    await writeFile(
      join(project.dir, "test/smoke.test.js"),
      codeBlock("## Testing with minidom", "js"),
    )
    // Without NODE_TEST_CONTEXT, the inner run reports like a top-level one
    const { NODE_TEST_CONTEXT: _, ...env } = process.env
    const { stdout } = await run(
      process.execPath,
      ["--test", "--test-reporter=tap", "test/smoke.test.js"],
      { cwd: project.dir, env },
    )
    assert.match(stdout, /# pass 1/)
    assert.match(stdout, /# fail 0/)
  })

  test("the loading-data example renders data and errors", async () => {
    const dir = join(project.dir, "data")
    await mkdir(join(dir, "test"), { recursive: true })
    await writeFile(
      join(dir, "app.js"),
      [
        'import { elementFactory, render } from "skruv"',
        'import { createState } from "skruv/utils/state.js"',
        'import { syncify, hydrationPromise } from "skruv/utils/syncify.js"',
        "const { html, body, main, ul, li, p } = elementFactory",
        codeBlock("### Loading data", "js"),
        "const dom = syncify(tree)",
        "await hydrationPromise",
        "render(dom)",
      ].join("\n"),
    )
    // test/setup.js as the skill shows it, plus the fetch stub it describes
    await writeFile(
      join(dir, "test/setup.js"),
      `${codeBlock("- If the app reads `location`", "js")}
globalThis.fetch = async () => process.env.FAIL
  ? new Response("", { status: 500 })
  : Response.json([{ text: "Buy milk" }])
`,
    )
    await writeFile(
      join(dir, "test/page.js"),
      `import "skruv/utils/minidom.js"
import "./setup.js"
import { getDocumentElement, toHTML } from "skruv/utils/minidom.js"
await import("../app.js")
console.log(toHTML(getDocumentElement(), "", {}))
`,
    )
    const page = async (/** @type {Record<string, string>} */ env) =>
      (
        await run(process.execPath, ["test/page.js"], {
          cwd: dir,
          env: { ...process.env, ...env },
        })
      ).stdout
    assert.match(await page({}), /<ul><li>Buy milk<\/li><\/ul>/)
    assert.match(
      await page({ FAIL: "1" }),
      /<p role="alert">Could not load: HTTP 500<\/p>/,
    )
  })

  test("the SSR example inlines its own script in the page", async () => {
    const dir = join(project.dir, "ssr")
    await mkdir(dir)
    await writeFile(
      join(dir, "app.js"),
      codeBlock("- The app must `await hydrationPromise`", "js"),
    )
    await bundleApp("app.js", "app.min.js", dir)
    const source = await readFile(join(dir, "app.min.js"), "utf8")
    const { body, status } = await renderBundle(
      await compileBundle(source),
      "http://localhost/",
    )
    assert.equal(status, 200)
    assert.match(body, /<button>Clicked 0 times<\/button>/)
    // The page carries the bundle, so the browser can take it over
    const inline = body.match(/<script type="module">([\s\S]*)<\/script>/)
    assert.ok(inline, "the page has an inline module script")
    assert.ok(inline[1].includes("Clicked"), "the script is the app bundle")
  })

  test("the SSR state example sends the loaded state with the page", async () => {
    const dir = join(project.dir, "ssr-state")
    await mkdir(dir)
    await writeFile(
      join(dir, "app.js"),
      codeBlock("- Data the server loaded is not in the browser", "js"),
    )
    await bundleApp("app.js", "app.min.js", dir)
    const compiled = await compileBundle(
      await readFile(join(dir, "app.min.js"), "utf8"),
    )
    const realFetch = globalThis.fetch
    /** @type {string[]} */
    const requested = []
    globalThis.fetch = async (url) => {
      requested.push(String(url))
      return Response.json([{ text: "Buy milk" }])
    }
    try {
      const { body, status } = await renderBundle(compiled, "http://localhost/")
      assert.equal(status, 200)
      assert.match(body, /<ul><li>Buy milk<\/li><\/ul>/)
      const sent = body.match(
        /<script type="application\/json" id="skruv-state">([^<]*)<\/script>/,
      )
      assert.ok(sent, "the page has the state as JSON")
      assert.deepEqual(JSON.parse(sent[1]), {
        todos: [{ text: "Buy milk" }],
        loaded: true,
      })
      assert.deepEqual(requested, ["http://127.0.0.1:3000/api/todos.json"])
    } finally {
      globalThis.fetch = realFetch
    }
  })

  test("the long-list app toggles one row, keeps its count and saves later", async () => {
    const dir = join(project.dir, "long-list")
    await mkdir(join(dir, "test"), { recursive: true })
    await writeFile(join(dir, "app.js"), codeBlock("### Very long lists", "js"))
    await writeFile(
      join(dir, "test/app.test.js"),
      `import assert from 'node:assert/strict'
import test, { mock } from 'node:test'
import 'skruv/utils/minidom.js'
// The app saves a second after a change: a mocked clock skips the wait
mock.timers.enable({ apis: ['setTimeout'] })
/** @type {Map<string, string>} */
const store = new Map()
Object.defineProperty(globalThis, 'localStorage', { value: {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => { store.set(key, value) },
} })
const { state } = await import('../app.js')
const { hydrationPromise } = await import('skruv/utils/syncify.js')

const tick = () => new Promise(r => setImmediate(r))
const act = async fn => { fn(); await tick(); await tick() }
const later = async ms => { mock.timers.tick(ms); await tick(); await tick() }
const findAll = (root, name) => root.childNodes.flatMap(c =>
  [...(c.nodeName === name ? [c] : []), ...findAll(c, name)])
const $$ = (name, pred = () => true) => findAll(document.documentElement, name).filter(pred)

await hydrationPromise
await tick()

test('long list', async () => {
  const input = $$('input', i => i.getAttribute('name') === 'todo')[0]
  for (const text of ['a', 'b', 'c']) {
    input.value = text
    await act(() => $$('form')[0].dispatchEvent({ type: 'submit' }))
  }
  const rows = $$('li')
  assert.deepEqual(rows.map(r => r.textContent), ['a×', 'b×', 'c×'])
  assert.equal($$('footer')[0].textContent, '3 left')
  // Text changed behind skruv's back shows which rows render again
  for (const span of $$('span')) span.textContent += '!'
  // Let the first save run (a second after start) before the toggle
  await later(1100)
  const before = store.get('todos')
  await act(() => $$('input', i => i.getAttribute('type') === 'checkbox')[1].dispatchEvent({ type: 'change' }))
  assert.equal($$('li')[1], rows[1])
  assert.equal($$('li')[1].getAttribute('class'), 'done')
  assert.equal($$('li')[0].getAttribute('class'), null)
  assert.deepEqual($$('span').map(s => s.textContent), ['a!', 'b', 'c!'])
  assert.equal($$('footer')[0].textContent, '2 left')
  assert.equal(store.get('todos'), before, 'not saved during the toggle')

  await act(() => $$('button', b => b.textContent === 'open')[0].dispatchEvent({ type: 'click' }))
  assert.equal($$('div', d => d.getAttribute('data-filter') === 'open').length, 1)
  await act(() => $$('button', b => b.getAttribute('aria-label') === 'Delete a')[0].dispatchEvent({ type: 'click' }))
  assert.equal($$('footer')[0].textContent, '1 left')
  assert.equal($$('li').length, 2)

  await later(1100)
  assert.deepEqual(JSON.parse(store.get('todos') ?? 'null'), {
    todos: [{ text: 'b', done: true }, { text: 'c', done: false }],
    filter: 'open',
  })
  assert.equal(state.left, 1)
})
`,
    )
    const { NODE_TEST_CONTEXT: _, ...env } = process.env
    const { stdout } = await run(
      process.execPath,
      ["--test", "--test-reporter=tap", "test/app.test.js"],
      { cwd: dir, env },
    ).catch((/** @type {{ stdout: string }} */ error) => error)
    assert.match(stdout, /# pass 1/, stdout)
    assert.match(stdout, /# fail 0/)
  })
})
