/**
 * Anything with an optional re-render callback: a syncified vnode, or the
 * nearest one above a plain object/array.
 * @typedef {{ r?: () => boolean }} Rerenderable
 */
/**
 * A syncified object or array that async results are written into by key.
 * @typedef {Record<string, unknown>} Container
 */

let hydrating = true
/** Async source -> its latest syncified result (`null` until it resolves). @type {WeakMap<object, unknown>} */
let generatorResults = new WeakMap()
let hydrationResolve = () => {}
export let hydrationPromise = new Promise((resolve) => {
  hydrationResolve = () => {
    hydrating = false
    hydrationResolve = () => {}
    resolve("")
  }
})
/** Async sources that have not produced their first result during hydration. @type {Set<object>} */
let waitingGens = new Set()

export const reset = () => {
  hydrating = true
  generatorResults = new WeakMap()
  hydrationResolve = () => {}
  hydrationPromise = new Promise((resolve) => {
    hydrationResolve = () => {
      hydrating = false
      hydrationResolve = () => {}
      resolve("")
    }
  })
  waitingGens = new Set()
}

/**
 * @param {unknown} value
 * @returns {value is Record<string, unknown>}
 */
const isRecord = (value) => typeof value === "object" && value !== null

/**
 * An async iterable, or an async generator function that returns one.
 * @param {unknown} value
 * @returns {value is AsyncIterable<unknown> | (() => AsyncIterable<unknown>)}
 */
const isAsyncIterableSource = (value) =>
  (isRecord(value) && Symbol.asyncIterator in value) ||
  (typeof value === "function" &&
    value.constructor.name === "AsyncGeneratorFunction")

/**
 * A promise (any thenable), or an async function that returns one.
 * @param {unknown} value
 * @returns {value is PromiseLike<unknown> | (() => PromiseLike<unknown>)}
 */
const isPromiseSource = (value) =>
  (isRecord(value) && typeof value.then === "function") ||
  (typeof value === "function" && value.constructor.name === "AsyncFunction")

/**
 * A vnode whose content is not finished yet (`skruvFinished: false`), so it
 * still counts as waiting during hydration.
 * @param {unknown} result
 */
const isUnfinished = (result) =>
  isRecord(result) &&
  Array.isArray(result.c) &&
  isRecord(result.c[0]) &&
  result.c[0].skruvFinished === false

/**
 * Store a new result for an async source and re-render through `cbparent`.
 * @param {object} value the async source
 * @param {string} key
 * @param {Container} parent
 * @param {Rerenderable} cbparent
 * @param {unknown} result
 * @returns {boolean} false once the target is gone, to stop the source
 */
const process = (value, key, parent, cbparent, result) => {
  if (hydrating && !isUnfinished(result)) {
    waitingGens.delete(value)
    if (!waitingGens.size) {
      hydrationResolve()
    }
  }
  generatorResults.set(value, result)
  parent[key] = result
  if (cbparent.r) {
    return cbparent.r()
  } else {
    return true
  }
}

/**
 * The untyped core of `syncify`.
 * @param {unknown} value
 * @param {string | null} key
 * @param {Container | null} parent
 * @param {Rerenderable | null} cbparent
 * @param {boolean} root
 * @returns {unknown}
 */
const walk = (value, key, parent, cbparent, root) => {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return value
  }
  if (
    (typeof value === "object" || typeof value === "function") &&
    generatorResults.has(value)
  ) {
    return generatorResults.get(value)
  }
  if (key && parent && cbparent) {
    if (isAsyncIterableSource(value)) {
      if (hydrating) {
        waitingGens.add(value)
      }
      generatorResults.set(value, null)
      const hydrate = async () => {
        const iterable = typeof value === "function" ? value() : value
        for await (const result of iterable) {
          if (
            !process(
              value,
              key,
              parent,
              cbparent,
              walk(result, key, parent, cbparent, false),
            )
          ) {
            break
          }
        }
      }
      hydrate()
      return null
    }
    if (isPromiseSource(value)) {
      if (hydrating) {
        waitingGens.add(value)
      }
      generatorResults.set(value, null)
      const hydrate = async () => {
        process(
          value,
          key,
          parent,
          cbparent,
          walk(
            await (typeof value === "function" ? value() : value),
            key,
            parent,
            cbparent,
            false,
          ),
        )
      }
      hydrate()
      return null
    }
    if (typeof value === "function") {
      // check for eventlisteners or internal functions
      // TODO: Have some sort of way to pass functions to web components, check for - in parent tag name
      if (
        (key[0] === "o" && key[1] === "n") ||
        (key === "r" && parent.isSkruvDom === true) ||
        key === "skruvAfterCreate"
      ) {
        // Kept as-is; Syncified<T> maps these keys to their original type
        return value
      }
      const newValue = walk(value(), key, parent, cbparent, false)
      generatorResults.set(value, newValue)
      return newValue
    }
  }
  if (isRecord(value)) {
    /** @type {Container} */
    let newVal = {}
    /** @type {Rerenderable | null} */
    let cb = newVal
    if (value.isSkruvDom === true) {
      newVal.r = () => {
        if ((hydrating && !waitingGens.size) || !hydrating) {
          hydrationResolve()
        }
        return true
      }
    } else if (cbparent?.r) {
      cb = cbparent
    }
    if (Array.isArray(value)) {
      // Written into by index like any other container
      newVal = /** @type {Container} */ (/** @type {unknown} */ ([]))
    }
    // Object with dummy default rerender callback
    for (const key in value) {
      // skruvKey values are identity: keep them by reference so keyed
      // reconciliation can match nodes across yields (deep copying them
      // would create a new key object on every pass). Key objects must
      // only contain plain identity data (no promises/generators).
      const child = value[key]
      if (key === "skruvKey" && isRecord(child)) {
        newVal[key] = child
        continue
      }
      const partialNewVal = walk(child, key, newVal, cb, false)
      if (partialNewVal !== null || child === null) {
        newVal[key] = partialNewVal
      }
    }
    // If we are at the root and did a pass with no async work the promise should resolve
    if (root && hydrating && !waitingGens.size) {
      hydrationResolve()
    }
    return newVal
  }
  // Remaining values (undefined, bigint, symbol, root-level functions) are kept
  return value
}

/**
 * Resolve every async part of `value` (promises, async iterables, functions)
 * into a plain copy. Async parts are `null` until they resolve, then the copy is
 * updated in place and the nearest `r` callback re-renders.
 * @template T
 * @param {T} value
 * @param {string | null} [key] internal: the key `value` is stored under
 * @param {Container | null} [parent] internal: the copy `value` is written into
 * @param {Rerenderable | null} [cbparent] internal: what re-renders on updates
 * @param {boolean} [root] internal: false for nested calls
 * @returns {import("../utilityTypes.js").Syncified<T>}
 */
export const syncify = (
  value,
  key = null,
  parent = null,
  cbparent = null,
  root = true,
) =>
  // walk mirrors Syncified<T> at runtime; TS cannot follow it through `unknown`
  /** @type {import("../utilityTypes.js").Syncified<T>} */ (
    walk(value, key, parent, cbparent, root)
  )
