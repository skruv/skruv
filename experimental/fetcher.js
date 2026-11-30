// Experimental: not part of skruv's API and not published to npm. See README.md.

import combine from "../utils/generators/combineGens.js"
import channel from "./channel.js"

// TODO: make query builder with join/search support
// Example: http://localhost.local/api/rpc/objects_search?q=test&language=simple&limit=10&select=*,child:links!links_parent_fkey(created,objects!links_child_fkey(*)),parent:links!links_child_fkey(created,objects!links_parent_fkey(*))
/**
 * @typedef {{table: string, select: select[]}} select
 */
/**
 * @param {select[]} [select]
 * @returns {string}
 */
const buildSelect = (select) =>
  select
    ?.map((v) => {
      if (typeof v === "object") {
        return `${v.table}(${buildSelect(v.select)})`
      }
      return encodeURIComponent(v)
    })
    ?.join() || "*"

/**
 * @typedef {{field: string, condition: string, value: string}} andOr
 * @typedef {{field: string, direction: string}} order
 * @typedef {Object} pgReq
 * @property {string} table
 * @property {select[]} [select]
 * @property {andOr[]} [and]
 * @property {andOr[]} [or]
 * @property {order[]} [order]
 * @property {string} [limit]
 * @property {string} [offset]
 * @property {{ [key: string]: string; }} [where]
 */
/**
 * @param {pgReq} pg
 */
const objToPgUrl = (pg) =>
  [
    "/.system/db/",
    pg.table,
    "?select=",
    buildSelect(pg?.select),
    pg?.and?.[0]
      ? `&and=(${pg.and
          .map(
            (dir) =>
              `${encodeURIComponent(dir.field)}.${encodeURIComponent(
                dir.condition,
              )}.${encodeURIComponent(dir.value)}`,
          )
          .join()})`
      : "",
    pg?.or?.[0]
      ? `&or=(${pg.or
          .map(
            (dir) =>
              `${encodeURIComponent(dir.field)}.${encodeURIComponent(
                dir.condition,
              )}.${encodeURIComponent(dir.value)}`,
          )
          .join()})`
      : "",
    pg?.order?.[0]
      ? `&order=${pg.order
          .map(
            (dir) =>
              `${encodeURIComponent(dir.field)}.${encodeURIComponent(
                dir.direction,
              )}`,
          )
          .join(",")}`
      : "",
    pg?.limit ? `&limit=${parseInt(pg.limit, 10)}` : "",
    pg?.offset ? `&offset=${parseInt(pg.offset, 10)}` : "",
    ...Object.keys(pg?.where || {}).map(
      (k) =>
        `&${encodeURIComponent(k)}=${encodeURIComponent(pg?.where?.[k] ?? "")}`,
    ),
  ].join("")

export class HTTPError extends Error {
  /**
   * @param {FetchRequest} request
   * @param {number} status
   * @param {Headers} headers
   * @param {JSONValue} body
   */
  constructor(request, status, headers, body) {
    super("HTTPError")
    this.name = "HTTPError"
    this.ok = false
    this.request = request
    this.status = status
    this.headers = headers
    this.body = body
  }
}

export class HTTPEmptyError extends HTTPError {
  /**
   * @param {FetchRequest} request
   * @param {number} status
   * @param {Headers} headers
   * @param {JSONValue} body
   */
  constructor(request, status, headers, body) {
    super(request, status, headers, body)
    this.name = "HTTPEmptyError"
  }
}

/**
 * @typedef {Object} SkruvRequestInitAdditional
 * @property {Boolean} [allowEmpty]
 *
 * @typedef {RequestInit & SkruvRequestInitAdditional} SkruvRequestInit
 */

/**
 * @typedef {null | string | number | boolean | JSONValue[] | { [x: string]: JSONValue }} JSONValue
 */

/**
 * @typedef {{ req: string | pgReq, url: string, opt: SkruvRequestInit }} FetchRequest
 */

/**
 * @typedef {Object} SkruvResponse
 * @property {Boolean} ok
 * @property {FetchRequest} request
 * @property {Headers} headers
 * @property {JSONValue} body
 */

/**
 * @typedef {HTTPEmptyError | HTTPError | SkruvResponse | Error} FetchResult
 */

/**
 * @param {string | pgReq} req
 * @param {SkruvRequestInit} opt
 * @returns {Promise<FetchResult>}
 */
const fetchAndParse = async (req, opt = {}) => {
  const url = typeof req === "string" ? req : objToPgUrl(req)
  let res
  try {
    // Set the current location as a base
    res = await fetch(new URL(url, globalThis.location.toString()), opt)
  } catch (e) {
    if (e instanceof Error) {
      return e
    }
    return new Error("Unknown fetcher error")
  }
  if (!res.ok) {
    return new HTTPError(
      { req, url, opt },
      res.status,
      res.headers,
      await res.text(),
    )
  }
  const contentType = res.headers.get("content-type")
  if (contentType?.includes("application/") && contentType.includes("json")) {
    const body = /** @type {JSONValue} */ (await res.json())
    if (
      !opt.allowEmpty &&
      ((Array.isArray(body) && !body.length) ||
        (typeof body === "object" && body !== null && !Object.keys(body)))
    ) {
      return new HTTPEmptyError(
        { req, url, opt },
        res.status,
        res.headers,
        body,
      )
    }
    return {
      ok: res.ok,
      request: { req, url, opt },
      headers: res.headers,
      body,
    }
  } else {
    return {
      ok: res.ok,
      request: { req, url, opt },
      headers: res.headers,
      body: await res.blob().then((blob) => URL.createObjectURL(blob)),
    }
  }
}
/**
 * @template T
 * @param {T | AsyncIterable<T>} obj
 * @returns {obj is AsyncIterable<T>}
 */
const isAsyncIterable = (obj) =>
  typeof obj === "object" && obj !== null && Symbol.asyncIterator in obj

/**
 * @template T
 * @param {T | AsyncIterable<T>} obj
 * @returns {AsyncGenerator<T>}
 */
const toGenerator = async function* (obj) {
  if (isAsyncIterable(obj)) {
    yield* obj
    return
  }
  yield obj
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isRecord = (value) => typeof value === "object" && value !== null

/**
 * The `id` of a response object, if it has one.
 * @param {unknown} value
 * @returns {unknown}
 */
const idOf = (value) => (isRecord(value) ? value.id : undefined)

// Add to the combined generators, and delete the whole cache
globalThis.addEventListener?.("new_cookie_state", () => {
  // TODO: Clear cache and reload all urls
})

/**
 * @param {string} _key
 * @param {unknown} value
 * @returns {unknown}
 */
export const replacer = (_key, value) => {
  if (value instanceof Error && value.constructor.name === "Error") {
    // Plain errors may carry the HTTPError fields when set by hand
    const fields = /** @type {Error & Record<string, unknown>} */ (value)
    return {
      type: "Error",
      name: value.name,
      message: value.message,
      stack: value.stack,
      cause: value.cause,
      request: fields.request,
      status: fields.status,
      headers: fields.headers,
      body: fields.body,
    }
  }
  return value
}

/**
 * @typedef {{ request: FetchRequest, status: number, headers: Headers, body: JSONValue }} SerializedHTTPError
 */

/**
 * @param {string} _key
 * @param {unknown} value
 * @returns {unknown}
 */
const reviver = (_key, value) => {
  if (!isRecord(value)) {
    return value
  }
  // Serialized by JSON.stringify (see replacer), so the fields are trusted
  const e = /** @type {SerializedHTTPError} */ (/** @type {unknown} */ (value))
  if (value.name === "HTTPEmptyError") {
    return new HTTPEmptyError(e.request, e.status, e.headers, e.body)
  }
  if (value.name === "HTTPError") {
    return new HTTPError(e.request, e.status, e.headers, e.body)
  }
  return value
}

// TODO: Ignore cache if authenticated
/** Request key -> its result. @type {Map<string, FetchResult>} */
export const cache = new Map(
  JSON.parse(
    document?.querySelector?.('[type="application/skruvcache+json"]')
      ?.textContent || "[]",
    reviver,
  ),
)
/** Request key -> ids of the objects in its result. @type {Map<string, unknown[]>} */
export const idMap = new Map(
  JSON.parse(
    document?.querySelector?.('[type="application/skruvidmap+json"]')
      ?.textContent || "[]",
    reviver,
  ),
)

/**
 * @param {string | pgReq | AsyncIterable<string | pgReq>} _req
 * @param {SkruvRequestInit} opt
 * @returns {AsyncGenerator<FetchResult>}
 */
export const fetchGenerator = async function* (_req, opt = {}) {
  const reqGen = toGenerator(_req)
  for await (const [update, req] of combine(
    channel("https://127.0.0.1/event-source", "event"),
    reqGen,
  )) {
    const cacheKey = JSON.stringify({ req, opt })
    const ids = idMap.get(cacheKey) || []
    const updatedId = idOf(update)
    if (
      (typeof updatedId === "string" || typeof updatedId === "number") &&
      (cacheKey.includes(`${updatedId}`) || ids.includes(updatedId))
    ) {
      cache.delete(cacheKey)
    }
    let res = cache.get(cacheKey)
    if (!res) {
      if (req === undefined) {
        // An update arrived before the first request: nothing to fetch yet
        continue
      }
      res = await fetchAndParse(req, opt)
      cache.set(cacheKey, res)
      if (!(res instanceof Error)) {
        idMap.set(
          cacheKey,
          [
            idOf(res.body),
            ...(Array.isArray(res.body) ? res.body.map(idOf) : []),
            ...(Array.isArray(res.body)
              ? res.body
                  .filter((val) => Array.isArray(val))
                  .map((val) => val.map(idOf))
              : []),
          ].filter((id) => !!id),
        )
      }
    }
    yield res
  }
}

/**
 * Fetching a single value
 *
 * @param {string | pgReq | AsyncIterable<string | pgReq>} req
 * @param {SkruvRequestInit} opt
 * @returns {Promise<FetchResult | undefined>}
 */
export const fetchSingle = (req, opt) =>
  fetchGenerator(req, opt)
    .next()
    .then((res) => res.value)
