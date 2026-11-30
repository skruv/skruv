// skruv-ssr, run as a user runs it: the production server for a bundle built
// with skruv-bundle, in a project that has skruv in node_modules
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import { promisify } from "node:util"
import { makeProject, root, ssrApp, startServer } from "./server.js"

const script = join(root, "utils/ssr.js")
const run = promisify(execFile)

describe("skruv-ssr", () => {
  /** @type {Awaited<ReturnType<typeof makeProject>>} */
  let project
  /** @type {Awaited<ReturnType<typeof startServer>>} */
  let server

  before(async () => {
    project = await makeProject("skruv-ssr-")
    const entry = join(project.dir, "app.js")
    const bundle = join(project.dir, "app.min.js")
    await writeFile(entry, ssrApp("served"))
    await run(
      process.execPath,
      [join(root, "utils/bundle.js"), entry, bundle],
      {
        cwd: project.dir,
      },
    )
    server = await startServer(
      script,
      ["--render-timeout=200ms", bundle],
      project.dir,
    )
  })

  after(async () => {
    await server?.stop()
    await project?.remove()
  })

  test("renders the bundle as an HTML page", async () => {
    const page = await server.get("/")
    assert.equal(page.status, 200)
    assert.equal(page.headers.get("content-type"), "text/html; charset=utf-8")
    assert.match(page.body, /^<!DOCTYPE html>/)
    assert.match(page.body, /<p>served<\/p>/)
  })

  test("status and headers set with skruvHeader are sent", async () => {
    const page = await server.get("/missing")
    assert.equal(page.status, 404)
    assert.equal(page.headers.get("x-test"), "yes")
    assert.doesNotMatch(page.body, /X-Test/)
  })

  test("each request renders in a fresh copy of the app", async () => {
    for (let i = 0; i < 3; i++) {
      assert.match((await server.get("/counter")).body, /<p>renders 1<\/p>/)
    }
  })

  test("an error in the app is a 500, and the server keeps serving", async () => {
    const page = await server.get("/boom")
    assert.equal(page.status, 500)
    assert.equal(page.body, "SSR internal error")
    assert.match(server.log(), /boom/)
    assert.equal((await server.get("/")).status, 200)
  })

  test("--render-timeout limits a render", async () => {
    const started = Date.now()
    const page = await server.get("/hang")
    assert.equal(page.status, 500)
    assert.ok(Date.now() - started < 5000)
    assert.match(server.log(), /timed out after 200ms/)
  })

  test("a request whose URL cannot be parsed is a 400", async () => {
    const response = await server.raw(
      "GET / HTTP/1.1\r\nHost: [\r\nConnection: close\r\n\r\n",
    )
    assert.match(response, /^HTTP\/1\.1 400/)
    assert.match(response, /Invalid URL/)
  })

  test("a request without a Host header (HTTP/1.0) is rendered", async () => {
    const response = await server.raw("GET / HTTP/1.0\r\n\r\n")
    assert.match(response, /^HTTP\/1\.1 200/)
    assert.match(response, /<p>served<\/p>/)
  })
})

test("skruv-ssr without a bundle path prints its usage", async () => {
  await assert.rejects(
    run(process.execPath, [script]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code === 1 && e.stderr.includes("usage: skruv-ssr"),
  )
})

test("skruv-ssr with a bundle that does not exist fails to start", async () => {
  await assert.rejects(
    run(process.execPath, [script, join(root, "no-such-bundle.min.js")]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code !== 0 && e.stderr.includes("no-such-bundle.min.js"),
  )
})
