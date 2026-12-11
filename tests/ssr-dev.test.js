// skruv-ssr-dev, run as a user runs it: a command that bundles and watches an
// entry in a project that has skruv in node_modules, and serves its renders
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { readFile, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import { promisify } from "node:util"
import { makeProject, root, ssrApp, startServer, until } from "./server.js"

const script = join(root, "utils/ssr-dev.js")

describe("skruv-ssr-dev", () => {
  /** @type {Awaited<ReturnType<typeof makeProject>>} */
  let project
  /** @type {Awaited<ReturnType<typeof startServer>>} */
  let server
  /** The origin the server renders pages for */
  const origin = () => "https://app.example"
  let entry = ""
  let output = ""
  /** How many builds have ended (with or without errors) */
  const builds = () =>
    server.log().match(/build ended with \d+ errors/g)?.length ?? 0

  before(async () => {
    project = await makeProject("skruv-ssr-dev-")
    entry = join(project.dir, "app.js")
    output = join(project.dir, "app.min.js")
    await writeFile(entry, ssrApp("first"))
    server = await startServer(
      script,
      ["--render-timeout=200ms", "--origin=https://app.example", entry, output],
      project.dir,
      (log) => /build ended with \d+ errors/.test(log),
    )
  })

  after(async () => {
    await server?.stop()
    await project?.remove()
  })

  test("renders the first build, which reloads the page after rebuilds", async () => {
    assert.equal(server.log().match(/build ended with (\d+) errors/)?.[1], "0")
    const page = await server.get("/")
    assert.equal(page.status, 200)
    assert.match(page.body, /<p>first<\/p>/)
    assert.ok(
      (await readFile(output, "utf8")).includes("/_skruv_sse_reload"),
      "the bundle listens for reloads",
    )
  })

  test("a change rebuilds, sends a reload event and serves the new build", async () => {
    const controller = new AbortController()
    const res = await fetch(`${server.base}/_skruv_sse_reload`, {
      signal: controller.signal,
    })
    assert.equal(
      res.headers.get("content-type"),
      "text/event-stream; charset=utf-8",
    )
    const reader = /** @type {ReadableStreamDefaultReader<Uint8Array>} */ (
      res.body?.getReader()
    )
    let events = ""
    const reading = (async () => {
      const decoder = new TextDecoder()
      try {
        for (;;) {
          const { done, value } = await reader.read()
          if (done) return
          events += decoder.decode(value)
        }
      } catch {
        // aborted below
      }
    })()
    await until(
      () => events.includes("event: ping"),
      "the keep-alive ping",
      5000,
    )

    const before = builds()
    await writeFile(entry, ssrApp("second"))
    await until(() => events.includes("event: reload"), "the reload event")
    assert.ok(builds() > before)
    assert.match((await server.get("/")).body, /<p>second<\/p>/)
    controller.abort() // the server forgets this listener
    await reading
  })

  test("a failed build keeps serving the last good one", async () => {
    const before = builds()
    await writeFile(entry, "export default (")
    await until(() => builds() > before, "the failed build")
    assert.match(server.log(), /build ended with 1 errors/)
    assert.match((await server.get("/")).body, /<p>second<\/p>/)
    await writeFile(entry, ssrApp("second"))
    await until(() => builds() > before + 1, "the fixed build")
  })

  test("an error in the app is a 500", async () => {
    const page = await server.get("/boom")
    assert.equal(page.status, 500)
    assert.equal(page.body, "SSR internal error")
  })

  test("--render-timeout limits a render", async () => {
    const started = Date.now()
    const page = await server.get("/hang")
    assert.equal(page.status, 500)
    assert.ok(Date.now() - started < 5000)
    assert.match(server.log(), /timed out after 200ms/)
  })

  test("a request target that is not a path is a 400", async () => {
    const response = await server.raw(
      "GET http://evil.example/where HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n",
    )
    assert.match(response, /^HTTP\/1\.1 400/)
    assert.match(response, /Invalid URL/)
  })

  test("pages are rendered for the origin, never for the Host header", async () => {
    for (const [target, path] of [
      ["/where?q=1", "/where?q=1"],
      ["//evil.example/where", "//evil.example/where"],
    ]) {
      const response = await server.raw(
        `GET ${target} HTTP/1.1\r\nHost: evil.example\r\nConnection: close\r\n\r\n`,
      )
      assert.match(response, /^HTTP\/1\.1 200/)
      assert.ok(
        response.includes(`<p>at ${origin()}${path}</p>`),
        `${target} renders at ${origin()}${path}: ${response}`,
      )
    }
  })

  test("a request without a Host header (HTTP/1.0) is rendered", async () => {
    const response = await server.raw("GET / HTTP/1.0\r\n\r\n")
    assert.match(response, /^HTTP\/1\.1 200/)
    assert.match(response, /<p>second<\/p>/)
  })
})

test("skruv-ssr-dev without an entry and a bundle path prints its usage", async () => {
  await assert.rejects(
    promisify(execFile)(process.execPath, [script, "only-entry.js"]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code === 1 && e.stderr.includes("usage: skruv-ssr-dev"),
  )
})
