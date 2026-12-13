import assert from "node:assert"
import { execFile } from "node:child_process"
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { after, before, describe, test } from "node:test"
import { promisify } from "node:util"
import * as esbuild from "esbuild-wasm"

import {
  compileBundle,
  defaultRenderTimeout,
  parseOrigin,
  parseRenderTimeout,
  renderBundle,
  requestURL,
} from "../utils/renderBundle.js"

const root = resolve(import.meta.dirname, "..")
const skruv = JSON.stringify(join(root, "skruv.js"))
const syncifyPath = JSON.stringify(join(root, "utils/syncify.js"))

/**
 * An app module: `body` is the tree's body content (code), with `p`, `div`,
 * `html`, `head`, `body` and syncify in scope.
 * @param {string} setup code before the tree
 * @param {string} content the body's children
 */
const app = (setup, content) => `
import { elementFactory, render } from ${skruv}
import { hydrationPromise, syncify } from ${syncifyPath}
const { html, head, body, p, div } = elementFactory
${setup}
const dom = syncify(html(head(), body(${content})))
export default async () => { await hydrationPromise; render(dom) }
`

/** @param {{ body: string }} page */
const bodyOf = (page) => page.body.match(/<body>(.*)<\/body>/)?.[1]

// The tests in this process and those in child processes share nothing: the
// two groups run at the same time
describe("renderBundle", { concurrency: true }, () => {
  /** @type {string} */
  let dir = ""
  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "skruv-render-test-"))
  })
  after(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  /**
   * Bundle an app source like skruv-bundle does.
   * @param {string} source
   */
  const bundleSource = async (source) => {
    const entry = join(dir, `app-${Math.random().toString(36).slice(2)}.js`)
    await writeFile(entry, source)
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      format: "esm",
      logLevel: "silent",
    })
    return result.outputFiles[0]?.text ?? ""
  }
  /**
   * Bundle an app source and compile it for SSR.
   * @param {string} source
   */
  const compile = async (source) =>
    compileBundle(await bundleSource(source), "app.min.js")

  // One at a time: some of them mock console.log
  describe("in this process", () => {
    test("renders the ssr example exactly like the checked-in skruv-ssg output", async () => {
      const example = join(root, "examples/ssr")
      const bundle = await compileBundle(
        await readFile(join(example, "index.min.js"), "utf8"),
      )
      const page = await renderBundle(bundle, "https://skruv.io")
      assert.strictEqual(
        page.body,
        await readFile(join(example, "index.html"), "utf8"),
      )
      assert.strictEqual(page.status, 200)
    })

    test("concurrent renders do not share location or state", async () => {
      const bundle = await compile(
        app(
          `const slow = new Promise((r) => setTimeout(() => r(p("now " + location.pathname)), location.pathname === "/a" ? 40 : 5))`,
          `p("path " + location.pathname), slow`,
        ),
      )
      const [a, b] = await Promise.all([
        renderBundle(bundle, "http://localhost/a"),
        renderBundle(bundle, "http://localhost/b"),
      ])
      assert.strictEqual(bodyOf(a), "<p>path /a</p><p>now /a</p>")
      assert.strictEqual(bodyOf(b), "<p>path /b</p><p>now /b</p>")
    })

    test("dynamic imports are not run; lazy parts stay empty and do not block hydration", async () => {
      const bundle = await compile(
        app(
          `const url = "./lazy.js"
  const Lazy = () => import(url).then((m) => m.default())
  const LazyGen = async function* () { yield p("first"); yield (await import(url)).default() }
  const marked = import(url).then(() => "loaded", (e) => (e.skruvSSRSkipped ? "marked" : "unmarked"))`,
          `p("before"), div(Lazy), div(LazyGen), p(marked), p("after")`,
        ),
      )
      const page = await renderBundle(bundle, "http://localhost/")
      assert.strictEqual(
        bodyOf(page),
        "<p>before</p><div></div><div><p>first</p></div><p>marked</p><p>after</p>",
      )
    })

    test("a literal dynamic import the bundle left external is not run either", async () => {
      const entry = join(dir, "external-import.js")
      await writeFile(
        entry,
        app(
          `const Chart = () => import("./chart.js").then((m) => m.default())`,
          `p("before"), div(Chart), p("after")`,
        ),
      )
      const result = await esbuild.build({
        entryPoints: [entry],
        bundle: true,
        write: false,
        format: "esm",
        logLevel: "silent",
        external: ["./chart.js"],
      })
      const bundle = await compileBundle(result.outputFiles[0]?.text ?? "")
      const page = await renderBundle(bundle, "http://localhost/")
      assert.strictEqual(bodyOf(page), "<p>before</p><div></div><p>after</p>")
    })

    test("a default export that is a promise is awaited like a function's", async () => {
      const source = app("", `p("from a promise")`).replace(
        "export default async () => { await hydrationPromise; render(dom) }",
        "export default (async () => { await hydrationPromise; render(dom) })()",
      )
      assert.ok(source.includes("export default (async"))
      const page = await renderBundle(
        await compile(source),
        "http://localhost/",
      )
      assert.strictEqual(bodyOf(page), "<p>from a promise</p>")
    })

    test("timers the app clears itself do not run", async (t) => {
      const bundle = await compile(
        app(
          `const timeout = setTimeout(() => console.log("cleared timeout ran"), 5)
  clearTimeout(timeout)
  const interval = setInterval(() => console.log("cleared interval ran"), 1)
  clearInterval(interval)
  const done = new Promise((r) => setTimeout(() => r(p("waited")), 20))`,
          `done`,
        ),
      )
      const log = t.mock.method(console, "log", () => {})
      const page = await renderBundle(bundle, "http://localhost/")
      assert.strictEqual(bodyOf(page), "<p>waited</p>")
      await new Promise((r) => setTimeout(r, 30))
      assert.deepStrictEqual(
        log.mock.calls.map((c) => c.arguments[0]),
        [],
      )
    })

    test("static imports and top-level await are compile errors", async () => {
      await assert.rejects(
        compileBundle('import x from "./other.js"\nexport default x', "a.js"),
        /a\.js: the bundle must be self-contained .* "\.\/other\.js"/,
      )
      await assert.rejects(
        compileBundle("await 1\nexport default 1", "b.js"),
        /b\.js: top-level await is not supported/,
      )
    })

    test("timers left by a render are cleared", async (t) => {
      const bundle = await compile(
        app(`setInterval(() => console.log("tick"), 1)`, `p("x")`),
      )
      // The context shares the host's console object, so the ticks can be counted
      const log = t.mock.method(console, "log", () => {})
      await renderBundle(bundle, "http://localhost/")
      const ticks = log.mock.callCount()
      await new Promise((r) => setTimeout(r, 30))
      assert.strictEqual(log.mock.callCount(), ticks)
    })

    test("a render that does not finish in time fails with a timeout", async () => {
      const hang = await compile(
        app("const never = new Promise(() => {})", `p("x"), never`),
      )
      const started = Date.now()
      await assert.rejects(
        renderBundle(hang, "http://localhost/slow", { timeout: 50 }),
        /render of http:\/\/localhost\/slow timed out after 50ms/,
      )
      assert.ok(Date.now() - started < 1000)
      // a synchronous endless loop in the bundle is stopped too
      const loop = await compileBundle("while (true) {}\nexport default 1")
      await assert.rejects(
        renderBundle(loop, "http://localhost/", { timeout: 50 }),
        /timed out after 50ms/,
      )
    })

    test("a skruvText page root renders as plain text, also when the app renders at load", async () => {
      for (const atLoad of [false, true]) {
        const bundle = await compile(`
  import { elementFactory, render } from ${skruv}
  const { skruvText } = elementFactory
  const doRender = async () => { render(skruvText("User-agent: *\\nDisallow: /a&b<c")) }
  ${atLoad ? "doRender()" : ""}
  export default doRender
  `)
        const page = await renderBundle(bundle, "http://localhost/robots.txt")
        assert.strictEqual(page.body, "User-agent: *\nDisallow: /a&b<c")
        assert.strictEqual(page.status, 200)
        assert.strictEqual(page.headers["content-type"], undefined)
      }
    })

    test("render timeouts parse as durations; 10 s by default", () => {
      assert.strictEqual(defaultRenderTimeout, 10_000)
      assert.strictEqual(parseRenderTimeout("10s"), 10_000)
      assert.strictEqual(parseRenderTimeout("250ms"), 250)
      assert.strictEqual(parseRenderTimeout("1.5s"), 1500)
      assert.strictEqual(parseRenderTimeout("2m"), 120_000)
      assert.strictEqual(parseRenderTimeout("0"), Number.POSITIVE_INFINITY)
      for (const bad of ["10", "s", "-1s", "10 h", ""]) {
        assert.throws(() => parseRenderTimeout(bad), /invalid render timeout/)
      }
    })

    test("origins are http(s) URLs without a path", () => {
      assert.strictEqual(
        parseOrigin("https://example.com"),
        "https://example.com",
      )
      assert.strictEqual(
        parseOrigin("http://localhost:8000/"),
        "http://localhost:8000",
      )
      for (const bad of [
        "example.com",
        "ftp://example.com",
        "https://example.com/app",
        "https://example.com/?q",
        "https://u:p@example.com",
        "",
      ]) {
        assert.throws(() => parseOrigin(bad), /invalid origin/)
      }
    })

    test("request URLs keep the origin whatever the request target", () => {
      const origin = "https://example.com"
      assert.strictEqual(
        requestURL("/a?b=1", origin)?.href,
        "https://example.com/a?b=1",
      )
      assert.strictEqual(
        requestURL("//evil.example/x", origin)?.href,
        "https://example.com//evil.example/x",
      )
      for (const bad of [
        undefined,
        "",
        "*",
        "http://evil.example/x",
        "evil.example",
      ]) {
        assert.strictEqual(requestURL(bad, origin), undefined)
      }
    })
  })

  // Each of these runs a child process with its own esbuild: they use
  // files of their own and mock nothing, so they run at the same time
  describe("in child processes", { concurrency: true }, () => {
    test("a rejection that is not from a render still crashes the process", async () => {
      // In a child process: the crash is the point
      await writeFile(
        join(dir, "slow.min.js"),
        await bundleSource(
          app(
            `const slow = new Promise((r) => setTimeout(() => r(p("slow")), 200))`,
            `slow`,
          ),
        ),
      )
      const runner = join(dir, "host-rejection.mjs")
      await writeFile(
        runner,
        `import { readFile } from "node:fs/promises"
  import { compileBundle, renderBundle } from ${JSON.stringify(join(root, "utils/renderBundle.js"))}
  const bundle = await compileBundle(await readFile(${JSON.stringify(join(dir, "slow.min.js"))}, "utf8"))
  renderBundle(bundle, "http://localhost/")
  await new Promise((r) => setTimeout(r, 10))
  Promise.reject(new Error("host bug"))
  `,
      )
      await assert.rejects(
        promisify(execFile)(process.execPath, [runner]),
        (/** @type {{ code: number, stderr: string }} */ e) =>
          e.code !== 0 && e.stderr.includes("host bug"),
      )
    })

    test("an app failure rejects that render only, and the process keeps running", async () => {
      // In a child process: the test runner reports unhandled rejections itself
      await writeFile(
        join(dir, "broken.min.js"),
        await bundleSource(
          app(
            `const Broken = () => new Promise((_, reject) => setTimeout(() => reject(new Error("app bug")), 5))`,
            `p("x"), Broken`,
          ),
        ),
      )
      await writeFile(
        join(dir, "ok.min.js"),
        await bundleSource(app("", `p("ok")`)),
      )
      const runner = join(dir, "runner.mjs")
      await writeFile(
        runner,
        `import { readFile } from "node:fs/promises"
  import { compileBundle, renderBundle } from ${JSON.stringify(join(root, "utils/renderBundle.js"))}
  const load = async (name) => compileBundle(await readFile(${JSON.stringify(dir)} + "/" + name, "utf8"))
  // Compile first: a render's own promise must have a handler when it rejects
  const broken = await load("broken.min.js")
  const ok = await load("ok.min.js")
  const results = await Promise.allSettled([
    renderBundle(broken, "http://localhost/"),
    renderBundle(ok, "http://localhost/"),
  ])
  await new Promise((r) => setTimeout(r, 20))
  console.log(JSON.stringify(results.map((r) => r.status === "fulfilled" ? r.value.body.match(/<body>(.*)<\\/body>/)[1] : "rejected: " + r.reason.message)))
  `,
      )
      const { stdout } = await promisify(execFile)(process.execPath, [runner])
      assert.deepStrictEqual(JSON.parse(stdout), [
        "rejected: app bug",
        "<p>ok</p>",
      ])
    })

    test("skruv-ssg writes the rendered page to the output file", async () => {
      const bundle = join(dir, "page.min.js")
      const output = join(dir, "page.html")
      await writeFile(
        bundle,
        await bundleSource(app("", `p("path " + location.pathname)`)),
      )
      await promisify(execFile)(process.execPath, [
        join(root, "utils/ssg.js"),
        "http://localhost/about",
        bundle,
        output,
      ])
      const page = await readFile(output, "utf8")
      assert.match(page, /^<!DOCTYPE html>/)
      assert.strictEqual(bodyOf({ body: page }), "<p>path /about</p>")
    })

    test("skruv-ssg with the location not first says so, with the usage", async () => {
      await assert.rejects(
        promisify(execFile)(process.execPath, [
          join(root, "utils/ssg.js"),
          "app.min.js",
          "http://localhost/",
          join(dir, "swapped.html"),
        ]),
        (/** @type {{ code: number, stderr: string }} */ e) =>
          e.code === 1 &&
          e.stderr.includes(
            'skruv-ssg: the location must be an http(s) URL, got "app.min.js"',
          ) &&
          e.stderr.includes("usage: skruv-ssg"),
      )
    })

    test("skruv-ssg with a bundle it cannot read says which, with the usage", async () => {
      const missing = join(dir, "no-such-bundle.min.js")
      await assert.rejects(
        promisify(execFile)(process.execPath, [
          join(root, "utils/ssg.js"),
          "http://localhost/",
          missing,
          join(dir, "missing.html"),
        ]),
        (/** @type {{ code: number, stderr: string }} */ e) =>
          e.code === 1 &&
          e.stderr.includes(`cannot read the bundle "${missing}" (ENOENT)`) &&
          e.stderr.includes("usage: skruv-ssg"),
      )
    })

    test("skruv-ssg takes --render-timeout and reports a timeout", async () => {
      const bundle = join(dir, "hang.min.js")
      await writeFile(
        bundle,
        await bundleSource(
          app("const never = new Promise(() => {})", `p("x"), never`),
        ),
      )
      await assert.rejects(
        promisify(execFile)(process.execPath, [
          join(root, "utils/ssg.js"),
          "--render-timeout=100ms",
          "http://localhost/",
          bundle,
          join(dir, "out.html"),
        ]),
        (/** @type {{ code: number, stderr: string }} */ e) =>
          e.code === 1 &&
          e.stderr.includes(
            "skruv-ssg: render of http://localhost/ timed out after 100ms",
          ),
      )
    })
  })
})
