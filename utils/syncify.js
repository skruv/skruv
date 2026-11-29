let hydrating = true
let generatorResults = new WeakMap()
let hydrationResolve = () => {}
export let hydrationPromise = new Promise((resolve) => {
  hydrationResolve = () => {
    hydrating = false
    hydrationResolve = () => {}
    resolve("")
  }
})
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
 * @param {any} value
 * @param {any} key
 * @param {any} parent
 * @param {any} cbparent
 * @param {any} result
 * @returns {boolean}
 */
const process = (value, key, parent, cbparent, result) => {
  if (
    hydrating &&
    !(
      typeof result === "object" &&
      "c" in result &&
      result?.c?.[0]?.skruvFinished === false
    )
  ) {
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
 * Resolve every async part of `value` (promises, async iterables, functions)
 * into a plain copy. Async parts are `null` until they resolve, then the copy is
 * updated in place and the nearest `r` callback re-renders.
 * @template T
 * @param {T} value
 * @param {any} key
 * @param {any} parent
 * @param {any} cbparent
 * @returns {import("../utilityTypes.js").Syncified<T>}
 */
export const syncify = (
  value,
  key = null,
  parent = null,
  cbparent = null,
  root = true,
) => {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return /** @type {any} */ (value)
  }
  if (generatorResults.has(/** @type {any} */ (value))) {
    return generatorResults.get(/** @type {any} */ (value))
  }
  if (key && parent && cbparent) {
    if (
      (typeof value === "object" &&
        Symbol.asyncIterator in /** @type {any} */ (value)) ||
      (typeof value === "function" &&
        /** @type {any} */ (value).constructor.name ===
          "AsyncGeneratorFunction")
    ) {
      if (hydrating) {
        waitingGens.add(value)
      }
      generatorResults.set(/** @type {any} */ (value), null)
      const hydrate = async () => {
        const iterable = /** @type {any} */ (
          typeof value === "function" ? /** @type {any} */ (value)() : value
        )
        for await (const result of iterable) {
          if (
            !process(
              value,
              key,
              parent,
              cbparent,
              syncify(result, key, parent, cbparent, false),
            )
          ) {
            break
          }
        }
      }
      hydrate()
      return /** @type {any} */ (null)
    }
    if (
      (typeof value === "object" &&
        "then" in /** @type {any} */ (value) &&
        typeof (/** @type {any} */ (value).then) === "function") ||
      (typeof value === "function" &&
        /** @type {any} */ (value).constructor.name === "AsyncFunction")
    ) {
      if (hydrating) {
        waitingGens.add(value)
      }
      generatorResults.set(/** @type {any} */ (value), null)
      const hydrate = async () => {
        process(
          value,
          key,
          parent,
          cbparent,
          syncify(
            await /** @type {any} */ (
              typeof value === "function" ? /** @type {any} */ (value)() : value
            ),
            key,
            parent,
            cbparent,
            false,
          ),
        )
      }
      hydrate()
      return /** @type {any} */ (null)
    }
    if (typeof value === "function") {
      // check for eventlisteners or internal functions
      // TODO: Have some sort of way to pass functions to web components, check for - in parent tag name
      if (
        (key[0] === "o" && key[1] === "n") ||
        (key === "r" && parent?.isSkruvDom === true) ||
        key === "skruvAfterCreate"
      ) {
        // Kept as-is; Syncified<T> maps these keys to their original type
        return /** @type {any} */ (value)
      }
      const newValue = syncify(
        /** @type {any} */ (value)(),
        key,
        parent,
        cbparent,
        false,
      )
      generatorResults.set(/** @type {any} */ (value), newValue)
      return newValue
    }
  }
  if (typeof value === "object") {
    /** @type {any} */
    let newVal = {}
    let cb = newVal
    if (/** @type {any} */ (value).isSkruvDom === true) {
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
      newVal = []
    }
    // Object with dummy default rerender callback
    for (const key in value) {
      // skruvKey values are identity: keep them by reference so keyed
      // reconciliation can match nodes across yields (deep copying them
      // would create a new key object on every pass). Key objects must
      // only contain plain identity data (no promises/generators).
      const skruvKeyValue = /** @type {any} */ (value)[key]
      if (
        key === "skruvKey" &&
        typeof skruvKeyValue === "object" &&
        skruvKeyValue !== null
      ) {
        newVal[key] = skruvKeyValue
        continue
      }
      const partialNewVal = syncify(
        /** @type {any} */ (value)[key],
        key,
        newVal,
        cb,
        false,
      )
      if (partialNewVal !== null || /** @type {any} */ (value)[key] === null) {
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
  return /** @type {any} */ (value)
}
