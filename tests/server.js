// Helpers for tests that run skruv's commands as a user does: in a project
// with skruv in node_modules, as child processes
import { spawn } from "node:child_process"
import { mkdir, mkdtemp, rm, symlink } from "node:fs/promises"
import { createServer } from "node:http"
import { connect } from "node:net"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"

export const root = resolve(import.meta.dirname, "..")

/**
 * A temporary project folder with skruv in node_modules (a link to this
 * repository), so `skruv/...` imports resolve through the package's exports.
 * @param {string} prefix
 */
export const makeProject = async (prefix) => {
  const dir = await mkdtemp(join(tmpdir(), prefix))
  await mkdir(join(dir, "node_modules"))
  await symlink(root, join(dir, "node_modules/skruv"), "dir")
  return {
    dir,
    remove: () => rm(dir, { recursive: true, force: true }),
  }
}

/**
 * Resolves once `check()` is true, polling every 20 ms; fails after `ms`.
 * @param {() => boolean} check
 * @param {string} what
 * @param {number} [ms]
 */
export const until = async (check, what, ms = 15_000) => {
  const started = Date.now()
  while (!check()) {
    if (Date.now() - started > ms) {
      throw new Error(`timed out waiting for ${what}`)
    }
    await new Promise((r) => setTimeout(r, 20))
  }
}

/** @returns {Promise<number>} a port that was free a moment ago */
const freePort = () =>
  new Promise((resolvePort) => {
    const server = createServer().listen(0, () => {
      const address = server.address()
      server.close(() =>
        resolvePort(typeof address === "object" && address ? address.port : 0),
      )
    })
  })

// Node writes a child's coverage only when it exits normally, and a server
// is stopped with a signal: exit normally on SIGTERM instead
const exitOnSigterm =
  'data:text/javascript,process.on("SIGTERM",()=>process.exit(0))'

/**
 * Starts the server command `script` with `args` in `cwd` on a free port, and
 * resolves once it listens and `ready(log)` is true.
 * @param {string} script
 * @param {string[]} args
 * @param {string} cwd
 * @param {(log: string) => boolean} [ready]
 */
export const startServer = async (script, args, cwd, ready = () => true) => {
  const port = await freePort()
  const child = spawn(
    process.execPath,
    ["--import", exitOnSigterm, script, ...args],
    { cwd, env: { ...process.env, PORT: `${port}` } },
  )
  let log = ""
  child.stdout?.on("data", (d) => {
    log += d
  })
  child.stderr?.on("data", (d) => {
    log += d
  })
  await until(
    () => log.includes("listening on") && ready(log),
    `${script} to start`,
  )
  const base = `http://127.0.0.1:${port}`
  return {
    base,
    /** Everything the server printed so far */
    log: () => log,
    /** @param {string} path */
    get: async (path) => {
      const res = await fetch(base + path)
      return {
        status: res.status,
        headers: res.headers,
        body: await res.text(),
      }
    },
    /**
     * Sends `request` as is over a socket and returns the raw response.
     * @param {string} request
     * @returns {Promise<string>}
     */
    raw: (request) =>
      new Promise((resolveResponse, reject) => {
        const socket = connect(port, "127.0.0.1", () => {
          socket.write(request)
        })
        let data = ""
        socket.on("data", (d) => {
          data += d
        })
        socket.on("end", () => resolveResponse(data))
        socket.on("error", reject)
      }),
    stop: async () => {
      if (child.exitCode === null) {
        const exited = new Promise((r) => child.once("exit", r))
        child.kill("SIGTERM")
        await exited
      }
    },
  }
}

/**
 * An app module for the SSR commands: its page shows `text`. /boom throws,
 * /hang never finishes, /missing is a 404 with an X-Test header,
 * /counter shows how often this copy of the module has rendered, and /where
 * shows the page's location.
 * @param {string} text
 */
export const ssrApp = (text) => `
import { elementFactory, render } from "skruv"
import { hydrationPromise, syncify } from "skruv/utils/syncify.js"
const { html, head, body, p, skruvHeader } = elementFactory
let renders = 0
export default async () => {
  renders++
  if (location.pathname === "/boom") throw new Error("boom")
  const content =
    location.pathname === "/hang" ? new Promise(() => {})
    : location.pathname === "/counter" ? "renders " + renders
    : location.pathname.endsWith("/where") ? "at " + location.href
    : ${JSON.stringify(text)}
  const headers = location.pathname === "/missing"
    ? [skruvHeader({ name: "status", value: "404" }), skruvHeader({ name: "X-Test", value: "yes" })]
    : []
  const dom = syncify(html(head(), body(p(content), ...headers)))
  await hydrationPromise
  render(dom)
}
`

/**
 * Bundles `input` into `output` like `skruv-bundle` run in `cwd`, but in this
 * process: every esbuild-wasm process starts and warms up its own copy of
 * esbuild, which costs about a second of CPU. Tests that are not about the
 * command itself use this, and share the copy that renderBundle uses.
 * @param {string} input
 * @param {string} output
 * @param {string} cwd
 */
export const bundleApp = async (input, output, cwd) => {
  const { default: esbuild } = await import("../utils/esbuildPeer.js")
  const { bundleOptions } = await import("../utils/esbuildBundleOptions.js")
  await esbuild.build({ ...bundleOptions(input, output), absWorkingDir: cwd })
}
