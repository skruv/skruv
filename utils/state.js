/** @import { State } from "./stateTypes.js" */

/**
 * Internal view of a proxy target. Targets are always plain objects or plain
 * arrays that this module created itself, so one loose-but-honest record type
 * covers both. Values are `unknown`, so every read has to be narrowed.
 *
 * @typedef {Record<PropertyKey, unknown>} Dict
 */

/**
 * Whether `proto` is some realm's `Object.prototype`: the end of a prototype
 * chain. Checked structurally, not against this realm's `Object`, so values
 * from another realm (an iframe, or a vm context such as SSR, where `fetch`
 * results come from the server's realm) count as plain too.
 * @param {unknown} proto
 */
const isObjectPrototype = (proto) =>
  proto !== null &&
  typeof proto === "object" &&
  Object.getPrototypeOf(proto) === null

/**
 * Only plain objects and plain arrays are proxied; everything else (Date, Map,
 * class instances, null-prototype objects, ...) is stored as-is.
 *
 * @param {unknown} v
 * @returns {v is Dict}
 */
const isPlainObject = (v) =>
  typeof v === "object" &&
  v !== null &&
  !Array.isArray(v) &&
  isObjectPrototype(Object.getPrototypeOf(v))

/**
 * An array whose prototype is some realm's `Array.prototype` (not a subclass).
 * @param {unknown} v
 * @returns {v is unknown[]}
 */
const isPlainArray = (v) => {
  if (!Array.isArray(v)) return false
  const proto = Object.getPrototypeOf(v)
  return (
    Array.isArray(proto) && // only an Array.prototype is itself an array
    isObjectPrototype(Object.getPrototypeOf(proto))
  )
}

/**
 * The built-in kind of `v` (`Map`, `Set`, ...), from any realm.
 * @param {object} v
 */
const builtinTag = (v) => Object.prototype.toString.call(v).slice(8, -1)

/**
 * Every proxy created by this module, mapped to its own handler. Lets us tell
 * "a value already managed by this state" apart from "a plain object".
 *
 * @type {WeakMap<object, Handler>}
 */
const managed = new WeakMap()

/**
 * The handler of `v` if `v` is a proxy created by this module.
 *
 * @param {unknown} v
 * @returns {Handler | undefined}
 */
const handlerOf = (v) =>
  typeof v === "object" && v !== null ? managed.get(v) : undefined

/**
 * The single place where a plain object/array becomes a proxy target. Arrays
 * are not assignable to `Dict` (no symbol index signature), hence the cast.
 *
 * @param {object} target
 * @param {Handler} handler
 * @returns {Dict}
 */
const wrap = (target, handler) => {
  const proxy = new Proxy(/** @type {Dict} */ (target), handler)
  managed.set(proxy, handler)
  return proxy
}

/**
 * Make `parent` the parent of `child`, if `child` is one of our proxies. Raw
 * values stored as-is (Date, Map, class instances, ...) are never touched, so
 * user objects don't get a stray `_skruv_parent` property.
 *
 * @param {unknown} child
 * @param {Handler} parent
 */
const adopt = (child, parent) => {
  if (handlerOf(child)) {
    const dict = /** @type {Dict} */ (child)
    dict._skruv_parent = parent
  }
}

/**
 * The plain-data form of a child value: for a proxy created by this module,
 * its computed `toJSON` snapshot (recursively plain); anything else (primitives,
 * Dates, Maps, ...) is returned as-is. Checked through the registry rather than
 * with `"toJSON" in v`, because `toJSON` is synthesized by the `get` trap and
 * does not exist on the target, so `in` cannot see it.
 *
 * @param {unknown} v
 * @returns {unknown}
 */
const snapshot = (v) => (handlerOf(v) ? /** @type {Dict} */ (v).toJSON : v)

/** @type {Set<string>} */
const warned = new Set()

/**
 * `console.warn`, at most once per `id`, so a mistake inside a hot path or a
 * loop doesn't flood the console.
 *
 * @param {string} id
 * @param {string} message
 */
const warnOnce = (id, message) => {
  if (warned.has(id)) return
  warned.add(id)
  console.warn(`[skruv/state] ${message}`)
}

/**
 * Keys that the proxy answers itself, so a state value stored under them
 * cannot be read back.
 */
const RESERVED_KEYS = new Set(["getGenerator", "toJSON"])

/** @param {PropertyKey} key */
const checkKey = (key) => {
  if (typeof key === "string" && RESERVED_KEYS.has(key)) {
    warnOnce(
      `key:${key}`,
      `The key "${key}" is reserved by state objects: reading state.${key} returns the built-in member, not your value. Rename the key.`,
    )
  }
}

/**
 * Whether anyone iterates over `v` or a state value inside it.
 *
 * @param {unknown} v
 * @param {Set<unknown>} [seen]
 * @returns {boolean}
 */
const hasSubscribers = (v, seen = new Set()) => {
  const handler = handlerOf(v)
  if (!handler || seen.has(v)) return false
  seen.add(v)
  if (handler._subscribers > 0) return true
  return Object.values(/** @type {Dict} */ (v)).some((child) =>
    hasSubscribers(child, seen),
  )
}

/** @param {unknown} v */
const describe = (v) => {
  if (v === null) return "null"
  if (Array.isArray(v)) return "an array"
  if (typeof v === "object") return "an object"
  return `a ${typeof v}`
}

/**
 * Warn when assigning to a key replaces the state object or array stored
 * there (instead of updating it in place) while something still iterates
 * over it: those loops wait on the old value and never see another update.
 *
 * @param {Dict} target
 * @param {PropertyKey} key
 * @param {unknown} value
 */
const checkReplace = (target, key, value) => {
  if (isPlainArray(target)) return // array slots get new elements by design
  const old = target[key]
  if (!handlerOf(old)) return
  const merges =
    (isPlainObject(old) && isPlainObject(value)) ||
    (isPlainArray(old) && isPlainArray(value))
  if (merges || !hasSubscribers(old)) return
  warnOnce(
    `replace:${String(key)}`,
    `state.${String(key)} changed from ${describe(old)} to ${describe(value)} while a for await loop iterates over it (or over a value inside it). That loop keeps waiting on the old value and gets no more updates. Iterate over the parent or use getGenerator("${String(key)}"), or keep the type (e.g. [] or {} instead of null).`,
  )
}

/**
 * What kind of value this is, if it is an object that is stored as-is but that
 * a developer might expect to be reactive (Map, Set, null-prototype objects and
 * user-defined classes). Other native objects (Date, RegExp, Promise, DOM
 * nodes, ...) are conventionally replaced rather than mutated, so they are not
 * reported.
 *
 * @param {unknown} v
 * @returns {string | undefined}
 */
const nonReactiveKind = (v) => {
  if (typeof v !== "object" || v === null) return undefined
  if (Object.getPrototypeOf(v) === null) return "null-prototype object"
  const tag = builtinTag(v)
  if (tag === "Map" || tag === "Set") return tag
  const ctor = v.constructor
  if (
    typeof ctor === "function" &&
    !Function.prototype.toString.call(ctor).includes("[native code]")
  ) {
    return ctor.name || "class instance"
  }
  return undefined
}

/** @type {IteratorReturnResult<undefined>} */
const DONE = { done: true, value: undefined }
/**
 * Closes an iterator without settling a `next()` that waits: only for a
 * consumer that will never look at it again. syncify uses it to stop a source
 * it alone iterates (a removed row), which saves waking it just to end.
 */
const detach = Symbol.for("skruv.detach")
/**
 * Marks iterators whose `return()` also ends a `next()` that is waiting, so
 * `untilAborted` can pass their values through without racing each one.
 */
const endsOnReturn = Symbol.for("skruv.endsOnReturn")
/**
 * Hands out the value `next()` would give right away, without a promise, or
 * returns undefined when `next()` would wait. A value taken counts as given:
 * the next `next()` waits for a change. syncify takes a source's first value
 * this way, so a row that follows its item is complete when it first renders.
 */
const takeCurrent = Symbol.for("skruv.takeCurrent")

/**
 * An endless async iterator over a state level. It yields `read()` right away,
 * then again after every change, and ends only when `return()` is called (what
 * `break`/`throw` in a `for await` does, and what a framework holding the
 * iterator can call on unmount). Closing also settles any `next()` that is
 * currently parked, so whoever awaits it can finish instead of waiting for the
 * next change.
 *
 * With `own`, it wakes only for changes of the level's own keys (see
 * `shallow`), not for changes inside the objects it holds.
 *
 * @template V
 * @param {Handler} handler
 * @param {() => V} read
 * @param {boolean} [own]
 * @returns {AsyncIterator<V, undefined>}
 */
const iterate = (handler, read, own = false) => {
  const version = own ? () => handler._ownVersion : () => handler._version
  const waiters = own ? handler._ownWaiters : handler._waiters
  let seen = -1
  let closed = false
  handler._subscribers++
  /** @type {Set<() => void>} */
  const parked = new Set()
  /** Release the subscription; parked next() calls are left as they are */
  const close = () => {
    if (!closed) handler._subscribers--
    closed = true
    for (const wake of parked) waiters.delete(wake)
    parked.clear()
  }

  // A cast, not a type: the mark is not part of AsyncIterator
  return /** @type {AsyncIterator<V, undefined>} */ ({
    [endsOnReturn]: true,
    next: async () => {
      // Only wait if nothing changed since the last value we handed out.
      if (!closed && seen === version()) {
        await new Promise((resolve) => {
          const wake = () => {
            parked.delete(wake)
            resolve(undefined)
          }
          parked.add(wake)
          waiters.add(wake)
        })
      }
      if (closed) return { done: true, value: undefined }
      seen = version()
      return { done: false, value: read() }
    },
    // Not async: closing many subscriptions at once (a long list cleared)
    // should not cost a promise chain each
    return: () => {
      const waiting = [...parked]
      close()
      for (const wake of waiting) wake()
      return Promise.resolve(DONE)
    },
    [detach]: close,
    [takeCurrent]: () => {
      if (closed || seen === version()) return undefined
      seen = version()
      return { value: read() }
    },
  })
}

/**
 * Wraps a `getGenerator` iterator, which wakes on every change of the parent
 * level, so that a primitive value that did not change is not yielded again
 * (another key of the parent changed). Objects and arrays are always yielded:
 * the same proxy may have changed inside.
 *
 * @template V
 * @param {AsyncIterator<V, undefined>} iterator
 * @returns {AsyncIterator<V, undefined>}
 */
const skipRepeats = (iterator) => {
  let first = true
  /** @type {V | undefined} */
  let last
  // A cast, not a type: the mark is not part of AsyncIterator
  return /** @type {AsyncIterator<V, undefined>} */ ({
    [endsOnReturn]: true,
    next: async () => {
      for (;;) {
        const result = await iterator.next()
        if (result.done) return result
        const value = result.value
        const isObject =
          (typeof value === "object" && value !== null) ||
          typeof value === "function"
        if (first || isObject || !Object.is(value, last)) {
          first = false
          last = value
          return result
        }
      }
    },
    return: () => {
      const closing = iterator.return?.()
      return closing ? closing.then(() => DONE) : Promise.resolve(DONE)
    },
    [detach]: () => {
      const inner = /** @type {{ [detach]?: () => void }} */ (iterator)
      inner[detach]?.()
    },
    [takeCurrent]: () => {
      const inner =
        /** @type {{ [takeCurrent]?: () => { value: V } | undefined }} */ (
          iterator
        )
      const result = inner[takeCurrent]?.()
      if (!result) return undefined
      const value = result.value
      const isObject =
        (typeof value === "object" && value !== null) ||
        typeof value === "function"
      if (!first && !isObject && Object.is(value, last)) return undefined
      first = false
      last = value
      return result
    },
  })
}

/** @implements {ProxyHandler<Dict>} */
class Handler {
  /** @type {Handler | undefined} */
  _skruv_parent
  /**
   * Bumped on every change at or below this level. Iterators compare it with
   * the version they last yielded, so a change that happens while a consumer
   * is busy (between two `next()` calls) is never missed.
   *
   * @type {number}
   */
  _version = 0
  /**
   * Parked `next()` calls waiting for a change at or below this level. An
   * explicit registry (rather than one shared promise) lets a waiter be
   * removed again when its iterator is closed, and costs nothing per mutation
   * when nobody is listening.
   *
   * @type {Set<() => void>}
   */
  _waiters = new Set()
  /**
   * Bumped only when one of this level's own keys changes: a key added,
   * removed, or given another value (another object counts; changes inside
   * the same object do not). For arrays: items added, removed or moved.
   *
   * @type {number}
   */
  _ownVersion = 0
  /**
   * Parked `next()` calls of `shallow` iterators over this level.
   *
   * @type {Set<() => void>}
   */
  _ownWaiters = new Set()
  /**
   * Open iterators over this level (`for await` loops that have not ended).
   * Used only to warn when a value someone iterates is replaced.
   *
   * @type {number}
   */
  _subscribers = 0

  /** Notify the waiters for this level's own keys (see `_ownVersion`). */
  _resolveOwn() {
    this._ownVersion++
    const waiters = [...this._ownWaiters]
    this._ownWaiters.clear()
    for (const wake of waiters) wake()
  }

  /** Notify waiters on this level and all parents. */
  _resolve() {
    this._version++
    this._skruv_parent?._resolve()
    const waiters = [...this._waiters]
    this._waiters.clear()
    for (const wake of waiters) wake()
  }

  /**
   * @param {Dict} target
   * @param {string | symbol} key
   * @param {unknown} value
   * @returns {boolean}
   */
  set(target, key, value) {
    // Internal re-parenting always passes a Handler; anything else stored under
    // this name is ordinary user data.
    if (key === "_skruv_parent" && value instanceof Handler) {
      this._skruv_parent = value
      return true
    }
    checkKey(key)
    if (target[key] !== value) {
      checkReplace(target, key, value)
      const had = Object.hasOwn(target, key)
      const old = target[key]
      target[key] = this.recurse(key, value, target)
      // An object merged into the one already there keeps the key's value
      if (!had || target[key] !== old) this._resolveOwn()
    }
    return true
  }

  /**
   * @param {Dict} target
   * @param {string | symbol} key
   * @param {Dict} proxy
   * @returns {unknown}
   */
  get(target, key, proxy) {
    if (key === "getGenerator") {
      /** @param {PropertyKey} prop */
      return (prop) => ({
        key: [prop, target],
        [Symbol.asyncIterator]: () =>
          skipRepeats(iterate(this, () => proxy[prop])),
      })
    }
    if (key === "toJSON") {
      if (isPlainArray(target)) {
        return target.map(snapshot)
      }
      if (isPlainObject(target)) {
        return Object.getOwnPropertyNames(target).reduce(
          (acc, curr) => {
            acc[curr] = snapshot(target[curr])
            return acc
          },
          /** @type {Dict} */ ({}),
        )
      }
      return target
    }
    if (key === Symbol.asyncIterator) {
      return () => iterate(this, () => proxy)
    }
    return target[key]
  }

  /**
   * @param {Dict} target
   * @param {string | symbol} key
   * @returns {boolean}
   */
  deleteProperty(target, key) {
    const had = Object.hasOwn(target, key)
    const res = delete target[key]
    if (had) this._resolveOwn()
    this._resolve()
    return res
  }

  /**
   * Wrap plain objects/arrays in child proxies (recursively), or merge into
   * the existing object in place when the shape already matches.
   *
   * @param {PropertyKey} path
   * @param {unknown} value
   * @param {Dict} [target]
   * @returns {unknown}
   */
  recurse(path, value, target) {
    // Array containers have reference semantics for their elements. Array
    // methods (sort, reverse, splice, shift, unshift) move elements by assigning
    // proxies that already live in this array into other slots, so such an
    // assignment keeps the object and its identity. It must not be merged into
    // whatever sits in the destination slot, because that object may still be
    // waiting to be moved (or already sits in another slot).
    // Proxies from other containers, and values nested in a value being built,
    // fall through and are copied.
    if (isPlainArray(target) && handlerOf(value)?._skruv_parent === this) {
      this._resolve()
      return value
    }
    // Object containers keep a stable object per key: assigning a plain object
    // or array to a key updates the one already there, so whoever is iterating
    // or holding it stays live. Array slots are never updated this way (see
    // above): a raw value assigned to a slot becomes a new element.
    const existing = isPlainArray(target) ? undefined : target?.[path]
    if (isPlainObject(value)) {
      if (isPlainObject(existing)) {
        for (const key of Object.getOwnPropertyNames(value)) {
          if (existing[key] !== value[key]) {
            existing[key] = value[key]
          }
        }
        for (const key of Object.getOwnPropertyNames(existing).filter(
          (item) => !Object.getOwnPropertyNames(value).includes(item),
        )) {
          delete existing[key]
          this._resolve()
        }
        return existing
      }
      const subProxy = new Handler()
      // check object properties for other objects or arrays
      const children = Object.keys(value).reduce(
        (acc, key) => {
          checkKey(key)
          acc[key] = this.recurse(`${String(path)}.${key}`, value[key])
          adopt(acc[key], subProxy)
          return acc
        },
        /** @type {Dict} */ ({}),
      )
      const proxy = wrap(children, subProxy)
      proxy._skruv_parent = this
      this._resolve()
      return proxy
    }
    if (isPlainArray(value)) {
      if (isPlainArray(existing)) {
        // Each slot is written through the existing proxy, so the slot rules
        // apply: elements already in this array are moved, others are copied in.
        // `value` may be a plain array of our own elements (a `filter` result)
        // or another state array; either way it is only read here.
        for (let i = 0; i < value.length; i++) {
          if (existing[i] !== value[i]) {
            existing[i] = value[i]
          }
        }
        if (existing.length > value.length) {
          existing.length = value.length
        }
        return existing
      }
      const subProxy = new Handler()
      // check arrays for objects or arrays. Array.from, not value.map: map
      // would build the copy with the value's own realm's Array
      const children = Array.from(value, (child, key) => {
        const newValue = this.recurse(`${String(path)}[${key}]`, child)
        adopt(newValue, subProxy)
        return newValue
      })
      const proxy = wrap(children, subProxy)
      proxy._skruv_parent = this
      this._resolve()
      return proxy
    }
    const kind = nonReactiveKind(value)
    if (kind) {
      warnOnce(
        `kind:${kind}`,
        `A ${kind} was stored in state. Only plain objects and arrays are reactive, so changes made inside it will not notify listeners. Assign a new value to trigger an update, or use plain objects/arrays.`,
      )
    }
    this._resolve()
    return value
  }
}

/**
 * Typed assignment. Plain `state.key = value` only type-checks for
 * primitive-valued keys, because reads are typed `State<T[K]>` while writes
 * accept the raw `T[K]` and TypeScript cannot express that asymmetry on a
 * mapped type. This is the same assignment, typed for writing. It works on the
 * root, on any nested state object, and on array elements (`setState(list, 0, v)`).
 *
 * @template {object} T
 * @template {keyof T} K
 * @param {State<T>} state
 * @param {K} key
 * @param {T[K]} value
 * @returns {void}
 */
export const setState = (state, key, value) => {
  const dict = /** @type {Dict} */ (/** @type {unknown} */ (state))
  dict[key] = value
}

/**
 * Create a reactive state object. The returned proxy has the same shape as
 * `stateObj`, plus `getGenerator`, `[Symbol.asyncIterator]` and `toJSON` on
 * the root and on every nested plain object/array.
 *
 * @template {object} T
 * @param {T} stateObj
 * @returns {State<T>}
 */
export const createState = (stateObj) => {
  // create root proxy
  const rootProxy = wrap(isPlainArray(stateObj) ? [] : {}, new Handler())
  Object.assign(rootProxy, stateObj)

  // The proxy is the state, but its type is only known at runtime.
  return /** @type {State<T>} */ (/** @type {unknown} */ (rootProxy))
}

/**
 * How many times `value` or anything inside it has changed, if it is a state
 * object or array; `undefined` for anything else. Two equal versions of the
 * same state object mean nothing in it changed in between (changes to its
 * parent or siblings do not count). `memo` uses it to tell an unchanged list
 * item apart from a changed one.
 *
 * @param {unknown} value
 * @returns {number | undefined}
 */
export const versionOf = (value) => handlerOf(value)?._version

/**
 * Subscribe to a state object's or array's own changes only: it yields
 * `value` now, then again when a key of it is added, removed or given another
 * value. For an array: when items are added, removed or moved (`push`,
 * `splice`, `sort`, ...). Changes inside the objects it holds (`todo.done =
 * true` for an item of the array) do not wake it; subscribe to those objects
 * themselves (`for await (const t of todo)`). Several synchronous changes
 * arrive as one update, as with other subscriptions.
 *
 * @template {object} T
 * @param {T} value a `createState` object or array (or one inside it)
 * @returns {AsyncIterable<T>}
 */
export const shallow = (value) => {
  const handler = handlerOf(value)
  if (!handler) {
    throw new TypeError("shallow needs a createState object or array")
  }
  return {
    [Symbol.asyncIterator]: () => iterate(handler, () => value, true),
  }
}
