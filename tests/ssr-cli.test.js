// skruv-ssr, run as a user runs it: the production server for a bundle built
// with skruv-bundle, in a project that has skruv in node_modules
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { writeFile } from "node:fs/promises"
import { createServer } from "node:http"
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
  /** The origin the server renders pages for */
  const origin = () => server.base.replace("127.0.0.1", "localhost")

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
    assert.equal(page.headers.get("status"), null, "status is not a header")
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

test("skruv-ssr rejects an --origin with a path", async () => {
  await assert.rejects(
    run(process.execPath, [
      script,
      "--origin=https://example.com/app",
      "app.min.js",
    ]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code === 1 &&
      e.stderr.includes('invalid origin "https://example.com/app"'),
  )
})

test("skruv-ssr on a port in use says so and exits", async () => {
  const project = await makeProject("skruv-ssr-port-")
  const blocker = createServer()
  try {
    const entry = join(project.dir, "app.js")
    const bundle = join(project.dir, "app.min.js")
    await writeFile(entry, ssrApp("blocked"))
    await run(
      process.execPath,
      [join(root, "utils/bundle.js"), entry, bundle],
      {
        cwd: project.dir,
      },
    )
    await new Promise((r) => blocker.listen(0, () => r(undefined)))
    const { port } = /** @type {import("node:net").AddressInfo} */ (
      blocker.address()
    )
    await assert.rejects(
      run(process.execPath, [script, bundle], {
        cwd: project.dir,
        env: { ...process.env, PORT: `${port}` },
      }),
      (/** @type {{ code: number, stdout: string, stderr: string }} */ e) =>
        e.code === 1 &&
        e.stderr.includes(`port ${port} is already in use`) &&
        !e.stdout.includes("listening on"),
    )
  } finally {
    blocker.close()
    await project.remove()
  }
})

test("skruv-ssr with a bundle that does not exist fails to start", async () => {
  await assert.rejects(
    run(process.execPath, [script, join(root, "no-such-bundle.min.js")]),
    (/** @type {{ code: number, stderr: string }} */ e) =>
      e.code !== 0 && e.stderr.includes("no-such-bundle.min.js"),
  )
})
