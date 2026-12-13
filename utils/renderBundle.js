/**
 * Server-side rendering of an app bundle in a fresh `node:vm` context per
 * render, shared by `skruv-ssr`, `skruv-ssr-dev` and `skruv-ssg`.
 *
 * Each render gets a fresh realm: its own copy of the app and of skruv (state,
 * syncify's hydration state, a minidom document, `location`), so nothing is
 * shared between concurrent requests. Once the page is serialized, the
 * render's timers are cleared and the context becomes garbage.
 *
 * - The bundle must be self-contained (built with `skruv-bundle`): a static
 *   import is an error.
 * - Dynamic imports (`import()`) left in the bundle are not run on the
 *   server. `skruv-bundle` inlines every import with a literal path, so only
 *   computed paths (or ones marked external) remain. They fail with an error
 *   marked `skruvSSRSkipped`; syncify leaves such a lazy part empty and does
 *   not wait for it, and the browser loads it after hydration. Code that
 *   awaits a dynamic import itself can check `globalThis.isSkruvSSR` first.
 * - Completion: the bundle's `default` export is awaited (a function is
 *   called first), e.g. `export default doRender` where `doRender` awaits
 *   `hydrationPromise` and renders.
 * - Top-level await is not supported in the bundle (the bundle is run as a
 *   classic script, whose contexts can be garbage collected; a context that
 *   ran a `vm.SourceTextModule` stays in memory in Node 26).
 * - A render that has not finished after the timeout (default 10 s, the
 *   commands' `--render-timeout`) fails, and its context is released.
 * - The context gets the server's own `fetch`, `Response`, `TextEncoder`,
 *   `crypto`, … (see renderBundle). What they return belongs to the server's
 *   realm: checks against the page's built-ins fail (`.constructor ===
 *   Object`, `instanceof Uint8Array`); createState accepts such objects and
 *   arrays. README "Server-side rendering" documents this.
 * - Needs `esbuild-wasm` (an optional peer dependency of skruv), used once per
 *   bundle to turn it into a script.
 */
import { parseArgs } from "node:util"
import vm from "node:vm"
import esbuild from "./esbuildPeer.js"

import { getContext, Location, toHTML } from "./minidom.js"

/** The default render timeout, in milliseconds. */
export const defaultRenderTimeout = 10_000

/**
 * Parse a duration such as `500ms`, `10s` or `2m` into milliseconds. `0`
 * means no timeout (Infinity).
 * @param {string} value
 * @returns {number}
 */
export const parseRenderTimeout = (value) => {
  if (value.trim() === "0") {
    return Number.POSITIVE_INFINITY
  }
  const match = /^(\d+(?:\.\d+)?)(ms|s|m)$/.exec(value.trim())
  if (!match?.[1] || !match[2]) {
    throw new Error(
      `invalid render timeout "${value}": use e.g. 500ms, 10s or 2m (0 for none)`,
    )
  }
  const unit = { ms: 1, s: 1000, m: 60_000 }[match[2]] ?? 1
  return Number(match[1]) * unit
}

/**
 * Parse the `--origin` of the SSR servers: an http(s) URL with nothing after
 * the host and port, e.g. `https://example.com`.
 * @param {string} value
 * @returns {string} the origin, e.g. "https://example.com"
 */
export const parseOrigin = (value) => {
  /** @type {URL | undefined} */
  let url
  try {
    url = new URL(value)
  } catch {}
  if (
    !url ||
    (url.protocol !== "http:" && url.protocol !== "https:") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      `invalid origin "${value}": use e.g. https://example.com (no path)`,
    )
  }
  return url.origin
}

/**
 * The command line of the SSR commands: positional arguments, plus
 * `--render-timeout=<duration>`, and `--origin=<url>` when `withOrigin` is
 * set (the servers). Prints `usage` and exits on bad input.
 * @param {string[]} args usually `process.argv.slice(2)`
 * @param {string} usage
 * @param {number} count the number of positional arguments
 * @param {{ withOrigin?: boolean }} [options]
 * @returns {{ positionals: string[], renderTimeout: number, origin: string | undefined }}
 */
export const parseCommandLine = (
  args,
  usage,
  count,
  { withOrigin = false } = {},
) => {
  try {
    const { values, positionals } = parseArgs({
      args,
      options: {
        "render-timeout": { type: "string" },
        ...(withOrigin ? { origin: { type: "string" } } : {}),
      },
      allowPositionals: true,
    })
    if (positionals.length !== count) {
      throw new Error(`expected ${count} argument${count === 1 ? "" : "s"}`)
    }
    const timeout = values["render-timeout"]
    const origin = /** @type {string | undefined} */ (values.origin)
    return {
      positionals,
      renderTimeout:
        timeout === undefined
          ? defaultRenderTimeout
          : parseRenderTimeout(timeout),
      origin: origin === undefined ? undefined : parseOrigin(origin),
    }
  } catch (e) {
    console.error(`${/** @type {Error} */ (e).message}\nusage: ${usage}`)
    process.exit(1)
  }
}

/**
 * The port the SSR servers listen on: `$PORT`, default 8000.
 * @returns {number}
 */
export const serverPort = () => {
  const port = Number(process.env.PORT || 8000)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    console.error(`invalid PORT "${process.env.PORT}": use 0-65535`)
    process.exit(1)
  }
  return port
}

/**
 * The page URL for a request: its path and query on `origin`. The Host
 * header is never used: the client controls it, and pages (links, and
 * `fetch(new URL(path, location))` on the server) are built from `location`.
 * Returns undefined for a request target that is not a path (an absolute
 * URL, `*`).
 * @param {string | undefined} target the request target (`req.url`)
 * @param {string} origin
 * @returns {URL | undefined}
 */
export const requestURL = (target, origin) => {
  if (!target?.startsWith("/")) {
    return undefined
  }
  try {
    // Concatenated, not resolved: "//other.host/x" stays a path on origin
    const url = new URL(origin + target)
    return url.origin === origin ? url : undefined
  } catch {
    return undefined
  }
}

/**
 * Render `bundle` for a request and send the result: the status and the
 * headers set with skruvHeader, then the page. An invalid request target is
 * a 400, a failed render a 500.
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 * @param {CompiledBundle | Promise<CompiledBundle>} bundle
 * @param {{ origin: string, timeout: number }} options
 */
export const respond = async (req, res, bundle, { origin, timeout }) => {
  const url = requestURL(req.url, origin)
  if (!url) {
    res.writeHead(400, { "content-type": "text/plain; charset=utf-8" })
    res.end("Invalid URL")
    return
  }
  /** @type {Awaited<ReturnType<typeof renderBundle>>} */
  let page
  try {
    page = await renderBundle(await bundle, url, { timeout })
    // Validates the status and headers before anything is sent
    res.writeHead(page.status, page.headers)
  } catch (e) {
    console.error(e)
    if (!res.headersSent) {
      res.writeHead(500, { "content-type": "text/plain; charset=utf-8" })
    }
    res.end("SSR internal error")
    return
  }
  res.end(page.body)
}

/**
 * Start `server` on `$PORT` (default 8000) and `$HOST` (default: every
 * interface), and print where it listens once it does. Exits with a message
 * if it cannot listen (e.g. the port is in use).
 * @param {import("node:http").Server} server
 * @param {string} name the command, for messages
 * @param {number} port
 * @param {string} origin the origin pages are rendered for
 */
export const listen = (server, name, port, origin) => {
  const host = process.env.HOST || undefined
  /** @param {NodeJS.ErrnoException} e */
  const failed = (e) => {
    console.error(
      e.code === "EADDRINUSE"
        ? `${name}: port ${port} is already in use. Set another with the environment variable PORT`
        : `${name}: cannot listen on ${host ?? "every interface"}, port ${port}: ${e.message}`,
    )
    process.exit(1)
  }
  server.once("error", failed)
  server.listen(port, host, () => {
    server.off("error", failed)
    const address = /** @type {import("node:net").AddressInfo} */ (
      server.address()
    )
    const where = host
      ? `http://${address.family === "IPv6" ? `[${address.address}]` : address.address}:${address.port}`
      : `port ${address.port} on every interface (set HOST to listen on one address only)`
    console.log(
      `listening on ${where}, rendering pages for ${origin}. Set PORT to change the port`,
    )
  })
}

/** @param {number} ms */
const formatDuration = (ms) =>
  ms % 60_000 === 0
    ? `${ms / 60_000}m`
    : ms % 1000 === 0
      ? `${ms / 1000}s`
      : `${ms}ms`

/**
 * A bundle compiled once, rendered many times.
 * @typedef {{ source: string, script: vm.Script }} CompiledBundle
 */

const exportsName = "__skruvBundleExports"
const importName = "__skruvSSRImport"

/**
 * Turn an ESM bundle into a classic script, once: dynamic imports become
 * calls to `require`, which each render defines; static imports are errors.
 * @param {string} source the bundle's source (also inlined in the page as
 *   `globalThis.skruvSSRScript`)
 * @param {string} [name] the bundle's file name, for error messages
 * @returns {Promise<CompiledBundle>}
 */
export const compileBundle = async (source, name = "bundle.js") => {
  /** @type {import("esbuild-wasm").BuildResult} */
  let result
  try {
    result = await esbuild.build({
      stdin: { contents: source, sourcefile: name, loader: "js" },
      bundle: true,
      write: false,
      format: "iife",
      globalName: exportsName,
      // import() becomes Promise.resolve().then(() => require(path))
      supported: { "dynamic-import": false },
      logLevel: "silent",
      plugins: [
        {
          name: "skruv-ssr-imports",
          setup(build) {
            build.onResolve({ filter: /.*/ }, (args) => {
              if (args.kind === "dynamic-import") {
                return { path: args.path, external: true }
              }
              return {
                errors: [
                  {
                    text: `the bundle must be self-contained (build it with skruv-bundle), but it imports "${args.path}"`,
                  },
                ],
              }
            })
          },
        },
      ],
    })
  } catch (e) {
    const errors =
      /** @type {{ errors?: import("esbuild-wasm").Message[] }} */ (e).errors
    if (errors?.length) {
      const texts = errors.map((m) =>
        m.text.startsWith("Top-level await")
          ? "top-level await is not supported in a server-rendered bundle (await in the exported default function instead)"
          : m.text,
      )
      throw new Error(`${name}: ${texts.join("; ")}`)
    }
    throw e
  }
  const code = result.outputFiles?.[0]?.text ?? ""
  return {
    source,
    // Called with `require` (dynamic imports) as an argument, so it is not a
    // global that libraries see; the render passes it in through a temporary
    // global that is deleted before any bundle code runs
    script: new vm.Script(
      `(function (require) {\ndelete globalThis.${importName}\n${code}\nreturn ${exportsName}\n})(globalThis.${importName})`,
      { filename: name },
    ),
  }
}

/**
 * Defined inside each render's context, so the error and the rejected promise
 * belong to the app's realm.
 */
const skippedImportSource = `(path) => {
  const error = new Error("dynamic import of " + path + " is not run during server-side rendering")
  error.skruvSSRSkipped = true
  throw error
}`

/**
 * Timer functions for one render, so its pending timers can be cleared once
 * the page is serialized.
 */
const renderTimers = () => {
  /** @type {Set<ReturnType<typeof setTimeout>>} */
  const timeouts = new Set()
  /** @type {Set<ReturnType<typeof setInterval>>} */
  const intervals = new Set()
  return {
    globals: {
      /**
       * @param {(...args: unknown[]) => void} fn
       * @param {number} [ms]
       * @param {unknown[]} args
       */
      setTimeout: (fn, ms, ...args) => {
        const id = setTimeout(() => {
          timeouts.delete(id)
          fn(...args)
        }, ms)
        timeouts.add(id)
        return id
      },
      /** @param {ReturnType<typeof setTimeout>} id */
      clearTimeout: (id) => {
        timeouts.delete(id)
        clearTimeout(id)
      },
      /**
       * @param {(...args: unknown[]) => void} fn
       * @param {number} [ms]
       * @param {unknown[]} args
       */
      setInterval: (fn, ms, ...args) => {
        const id = setInterval(fn, ms, ...args)
        intervals.add(id)
        return id
      },
      /** @param {ReturnType<typeof setInterval>} id */
      clearInterval: (id) => {
        intervals.delete(id)
        clearInterval(id)
      },
    },
    clear: () => {
      for (const id of timeouts) clearTimeout(id)
      for (const id of intervals) clearInterval(id)
      timeouts.clear()
      intervals.clear()
    },
  }
}

/**
 * Renders in progress, by their context's `Promise.prototype`: an unhandled
 * rejection from a render's realm fails that render instead of the process.
 * @type {Map<object, (reason: unknown) => void>}
 */
const activeRenders = new Map()

/** @param {unknown} reason @param {Promise<unknown>} promise */
const onUnhandledRejection = (reason, promise) => {
  const failRender = activeRenders.get(Object.getPrototypeOf(promise))
  if (!failRender) {
    // Not from a render: keep Node's default (crash on unhandled rejection)
    throw reason
  }
  failRender(reason)
}

/**
 * Render a compiled bundle for one URL in a fresh `node:vm` context.
 * @param {CompiledBundle} bundle
 * @param {string | URL} url the page's location
 * @param {{ timeout?: number }} [options] `timeout`: milliseconds until the
 *   render fails (default 10 s; Infinity for none)
 * @returns {Promise<{ body: string, status: number, headers: Record<string, string> }>}
 */
export const renderBundle = async (
  bundle,
  url,
  { timeout = defaultRenderTimeout } = {},
) => {
  const timers = renderTimers()
  const context = vm.createContext({
    ...getContext(),
    ...timers.globals,
    FormData: globalThis.FormData, // minidom's, which reads minidom forms
    location: new Location(url),
    skruvSSRScript: bundle.source,
    console,
    fetch,
    Headers,
    Request,
    Response,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    AbortController,
    AbortSignal,
    queueMicrotask,
    structuredClone,
    atob,
    btoa,
    crypto,
    performance,
  })
  const contextPromise = /** @type {object} */ (
    vm.runInContext("Promise.prototype", context)
  )
  /** @type {(reason: unknown) => void} */
  let failRender = () => {}
  const failed = new Promise((_, reject) => {
    failRender = reject
  })
  if (!activeRenders.size) {
    process.on("unhandledRejection", onUnhandledRejection)
  }
  activeRenders.set(contextPromise, failRender)
  const finite = Number.isFinite(timeout)
  const timedOut = () =>
    new Error(`render of ${url} timed out after ${formatDuration(timeout)}`)
  const timer = finite
    ? setTimeout(() => failRender(timedOut()), timeout)
    : undefined
  try {
    context[importName] = vm.runInContext(skippedImportSource, context)
    /** @type {Record<string, unknown>} */
    let exports
    try {
      exports = /** @type {Record<string, unknown>} */ (
        // the timeout also stops a synchronous endless loop in the bundle
        bundle.script.runInContext(context, finite ? { timeout } : {})
      )
    } catch (e) {
      if (
        /** @type {{ code?: string }} */ (e)?.code ===
        "ERR_SCRIPT_EXECUTION_TIMEOUT"
      ) {
        throw timedOut()
      }
      throw e
    }
    // typeof/then checks, not instanceof: values from the context's realm
    // fail the host's instanceof checks
    const done =
      /** @type {(() => unknown) | PromiseLike<unknown> | undefined} */ (
        exports.default
      )
    if (typeof done === "function") {
      await Promise.race([done(), failed])
    } else if (done && typeof done.then === "function") {
      await Promise.race([done, failed])
    }
    /** @type {Record<string, string>} */
    const headers = {}
    const body = toHTML(
      /** @type {import("./minidom.js").HTMLElement} */ (
        context.document.documentElement
      ),
      "",
      headers,
    )
    // `status` sets the status code; it is not an HTTP header
    const { status, ...httpHeaders } = headers
    return {
      body,
      status: parseInt(status ?? "", 10) || 200,
      headers: httpHeaders,
    }
  } finally {
    clearTimeout(timer)
    timers.clear()
    activeRenders.delete(contextPromise)
    if (!activeRenders.size) {
      process.off("unhandledRejection", onUnhandledRejection)
    }
  }
}
