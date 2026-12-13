/**
 * Anything with an optional re-render callback: a syncified vnode, or the
 * nearest one above a plain object/array.
 * @typedef {{ r?: () => boolean }} Rerenderable
 */
/**
 * A syncified object or array that async results are written into by key.
 * @typedef {Record<string, unknown>} Container
 */
/**
 * Where an async source's results go: `parent[key]`, re-rendered through
 * `cbparent`.
 * @typedef {{ key: string, parent: Container, cbparent: Rerenderable }} Placement
 */

let hydrating = true
/**
 * Key of a syncified vnode's link to the syncified vnode it sits in, to find
 * a skruvOnError above it. A field rather than a WeakMap: one is set for
 * every vnode copy, and WeakMap entries keyed by short-lived objects cost a
 * lot of garbage collection in long lists. A symbol keeps it out of JSON and
 * `for…in`.
 */
const enclosingKey = Symbol("enclosing")
/**
 * Key of the async sources placed directly in a syncified vnode (or
 * container), kept on it for the same reason. @type {unique symbol}
 */
const sourcesKey = Symbol("sources")
/** Key of a kept copy's original vnode, to forget the copy when released. */
const originalKey = Symbol("original")
/**
 * The fields syncify keeps on its own copies under symbol keys.
 * @param {object} copy
 * @returns {{ [enclosingKey]?: Rerenderable, [sourcesKey]?: Set<object>, [originalKey]?: object }}
 */
const fields = (copy) => copy
/**
 * @param {object} vnode a syncified vnode
 * @param {Rerenderable} parent
 */
const setEnclosing = (vnode, parent) => {
  fields(vnode)[enclosingKey] = parent
}
/**
 * What syncify knows about one async source (or function component).
 * @typedef {object} Run
 * @property {unknown} result its latest syncified result (`null` until it
 *   resolves)
 * @property {Set<Placement> | undefined} places every place it is used. A
 *   source that appears again (the same generator function re-yielded by a
 *   parent, or used twice) keeps running once and updates each place; places
 *   whose element is gone drop out
 * @property {boolean} finished it will not produce another result
 * @property {boolean} stopped skruv stopped it because no place used it any
 *   more. A stopped function component starts again (a new run) when it is
 *   used again
 * @property {AbortController | undefined} controller of its current run. Its
 *   signal is passed to function components and aborts when the component is
 *   removed; it also tells the current run apart from an earlier one that is
 *   still finishing
 * @property {AsyncIterator<unknown> | undefined} iterator of its current
 *   run, to close it
 */
/**
 * Async source -> its run. One record rather than a map per field: starting
 * and stopping a source (every row of a long list) then costs one lookup.
 * @type {WeakMap<object, Run>}
 */
let runs = new WeakMap()
/**
 * The run of `value`, made if it has none yet.
 * @param {object} value
 * @returns {Run}
 */
const runOf = (value) => {
  let run = runs.get(value)
  if (!run) {
    run = {
      result: null,
      places: undefined,
      finished: false,
      stopped: false,
      controller: undefined,
      iterator: undefined,
    }
    runs.set(value, run)
  }
  return run
}
/** For promises whose failure is not anyone's concern (closing a stopped run). */
const ignore = () => {}
/**
 * Closes an iterator without settling a `next()` that waits (see state.js).
 * syncify alone iterates the iterators it makes, so when it stops a run it
 * does not need its waiting `next()` to end: the suspended run is simply
 * dropped. Much cheaper when a long list of rows is removed at once.
 */
const detach = Symbol.for("skruv.detach")
/**
 * Hands out an iterator's current value without a promise, or undefined when
 * `next()` would wait (state subscriptions and `follow` have it). The value
 * counts as given. syncify takes a new source's first value this way and
 * shows it in the same walk, so the element is complete when it first
 * renders instead of rendering again a moment later.
 */
const takeCurrent = Symbol.for("skruv.takeCurrent")
let hydrationResolve = () => {}
export let hydrationPromise = new Promise((resolve) => {
  hydrationResolve = () => {
    hydrating = false
    hydrationResolve = () => {}
    resolve("")
  }
})
/**
 * True while walking a new result of an async source: function children in it
 * are called again instead of reusing their cached result, because the result
 * was rebuilt for new state.
 */
let walkingResult = false
/** Async sources that have not produced their first result during hydration. @type {Set<object>} */
let waitingGens = new Set()
/**
 * The syncified attribute objects of custom elements (a dash in the tag).
 * Functions in them are props to pass on (callbacks), not components.
 * @type {WeakSet<object>}
 */
const customElementProps = new WeakSet()
/**
 * The original attribute objects of custom element vnodes, marked before
 * they are walked (their copies go into customElementProps).
 * @type {WeakSet<object>}
 */
const customElementAttributes = new WeakSet()
/**
 * Vnodes whose copy may be reused when they are walked again (`memo` marks
 * the vnodes it builds). They are not changed after they are built, so their
 * copy stays exact: its async parts keep running and write their results
 * into that same copy.
 * @type {WeakSet<object>}
 */
const reusable = new WeakSet()
/**
 * Reusable vnode -> its copy, kept unless the copy has plain function
 * components (those are called again whenever an enclosing source yields).
 * Walking the same vnode again returns the same copy, so render sees an
 * unchanged row as the same object and skips it.
 * @type {WeakMap<object, object>}
 */
let copies = new WeakMap()
/**
 * Set while walking a vnode when it has a plain function component: such a
 * copy is not kept for reuse.
 */
let rerun = false

export const reset = () => {
  hydrating = true
  runs = new WeakMap()
  copies = new WeakMap()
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
 * The attribute object of a vnode, as render finds it: its first child, if
 * that is a plain object (from any realm) and not a vnode.
 * @param {Record<string, unknown>} vnode
 * @returns {object | undefined}
 */
const attributesOf = (vnode) => {
  const first = Array.isArray(vnode.c) ? vnode.c[0] : undefined
  if (!isRecord(first) || first.isSkruvDom === true) {
    return undefined
  }
  const proto = Object.getPrototypeOf(first)
  return proto && !Object.getPrototypeOf(proto) ? first : undefined
}

/**
 * An async iterable, or an async generator function that returns one.
 * @param {unknown} value
 * @returns {value is AsyncIterable<unknown> | ((signal: AbortSignal) => AsyncIterable<unknown>)}
 */
const isAsyncIterableSource = (value) =>
  (isRecord(value) && Symbol.asyncIterator in value) ||
  (typeof value === "function" &&
    value.constructor.name === "AsyncGeneratorFunction")

/**
 * A promise (any thenable), or an async function that returns one.
 * @param {unknown} value
 * @returns {value is PromiseLike<unknown> | ((signal: AbortSignal) => PromiseLike<unknown>)}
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
 * Record that an async source is used at `parent[key]`.
 * @param {object} value the async source
 * @param {Placement} placement
 */
const place = (value, placement) => {
  const run = runOf(value)
  const places = run.places ?? new Set()
  // Drop places whose vnode a newer one has replaced: they would only be
  // dropped when the source yields again, which may be never
  for (const old of places) {
    const vnode =
      /** @type {{ isSkruvDom?: boolean, alive?: () => boolean }} */ (
        old.cbparent
      )
    // Plain containers can be a cbparent too; only vnodes have `alive`
    if (vnode.isSkruvDom === true && vnode.alive?.() === false) {
      places.delete(old)
    }
  }
  places.add(placement)
  run.places = places
  const holder = fields(placement.cbparent)
  const sources = holder[sourcesKey] ?? new Set()
  sources.add(value)
  holder[sourcesKey] = sources
}

/**
 * The reason a stopped source's signal aborts with: one AbortError shared by
 * all, since making one per source is a noticeable part of removing many rows.
 * Made by aborting a controller, so no DOMException global is needed (the
 * SSR context has none).
 * @type {unknown}
 */
let stopReason
/** @returns {unknown} */
const removedReason = () => {
  if (stopReason === undefined) {
    const controller = new AbortController()
    controller.abort()
    stopReason = controller.signal.reason
  }
  return stopReason
}

/**
 * Stop an async source that no place uses any more: abort its signal, close
 * its iterator and stop waiting for it during hydration.
 * @param {object} value the async source
 * @param {Run} [run] its run, if the caller has it already
 */
const stop = (value, run = runOf(value)) => {
  if (run.finished) {
    return
  }
  run.finished = true
  run.stopped = true
  run.places = undefined
  if (hydrating) {
    waitingGens.delete(value)
    if (!waitingGens.size) {
      hydrationResolve()
    }
  }
  run.controller?.abort(removedReason())
  const iterator = /** @type {{ [detach]?: () => void } | undefined} */ (
    run.iterator
  )
  if (iterator?.[detach]) {
    iterator[detach]()
  } else {
    run.iterator?.return?.()?.catch?.(ignore)
  }
}

/**
 * A vnode no longer renders anything (render removed its element, or gave the
 * element to a newer vnode): drop the places in it, and stop the async
 * sources that are left without a place.
 * @param {object} vnode
 */
const release = (vnode) => {
  // A kept copy that no longer renders has its async parts stopped: if its
  // vnode is shown again, it is copied (and its parts started) anew
  const held = fields(vnode)
  const original = held[originalKey]
  if (original) {
    copies.delete(original)
    held[originalKey] = undefined
  }
  const sources = held[sourcesKey]
  if (!sources) {
    return
  }
  held[sourcesKey] = undefined
  for (const value of sources) {
    const run = runs.get(value)
    const places = run?.places
    if (!run || !places) {
      continue
    }
    for (const placement of places) {
      if (placement.cbparent === vnode) {
        places.delete(placement)
      }
    }
    if (!places.size) {
      stop(value, run)
    }
  }
}

/**
 * A result no place could show: release it and every vnode in
 * it that never rendered, so the async sources started for it stop and their
 * places do not keep it alive. Vnodes that rendered (render sets `alive`) are
 * live content shared with the page, e.g. a cached result; they are left as
 * they are, and so is everything below them.
 * @param {unknown} value
 */
const discard = (value) => {
  if (Array.isArray(value)) {
    for (const child of value) {
      discard(child)
    }
    return
  }
  if (!isRecord(value) || value.isSkruvDom !== true || value.alive) {
    return
  }
  release(value)
  discard(value.c)
}

/**
 * Start a run of an async source at a place, with a new controller.
 * @param {object} value the async source
 * @param {Placement} placement
 * @returns {AbortController}
 */
const start = (value, placement) => {
  if (hydrating) {
    waitingGens.add(value)
  }
  const run = runOf(value)
  run.finished = false
  run.stopped = false
  run.result = null
  place(value, placement)
  // Only a function receives the signal; for an iterable or a promise a
  // flag that stop() sets does the same job, and is much cheaper to make
  // and to abort for every row of a long list
  const controller =
    typeof value === "function" ? new AbortController() : stopFlag()
  run.controller = controller
  return controller
}

/**
 * The part of an AbortController that a run without a function uses.
 * @returns {AbortController}
 */
const stopFlag = () => {
  const signal = { aborted: false }
  return /** @type {AbortController} */ (
    /** @type {unknown} */ ({
      signal,
      abort: () => {
        signal.aborted = true
      },
    })
  )
}

/**
 * The most recent place an async source was used (nested async parts of its
 * results re-render through it).
 * @param {object} value the async source
 * @returns {Placement | undefined}
 */
const latestPlacement = (value) => {
  /** @type {Placement | undefined} */
  let latest
  for (const placement of runs.get(value)?.places ?? []) {
    latest = placement
  }
  return latest
}

/**
 * Store a new result for an async source and re-render each place it is used.
 * @param {object} value the async source
 * @param {unknown} result
 * @returns {boolean} false once every place is gone, to stop the source
 */
const process = (value, result) => {
  if (hydrating && !isUnfinished(result)) {
    waitingGens.delete(value)
    if (!waitingGens.size) {
      hydrationResolve()
    }
  }
  const run = runOf(value)
  run.result = result
  const places = run.places
  if (!places) {
    return false
  }
  for (const placement of places) {
    placement.parent[placement.key] = result
    if (placement.cbparent.r && !placement.cbparent.r()) {
      places.delete(placement)
    }
  }
  if (!places.size) {
    // no place showed it: what was started for it can stop
    discard(result)
  }
  return places.size > 0
}

/**
 * The skruvOnError handler of `vnode` or the nearest vnode it sits in.
 * @param {Rerenderable | null} vnode
 * @returns {((error: unknown) => unknown) | undefined}
 */
const errorHandler = (vnode) => {
  for (
    let current = /** @type {any} */ (vnode);
    current;
    current = current[enclosingKey]
  ) {
    const handler = current.isSkruvDom === true && current.c?.[0]?.skruvOnError
    if (typeof handler === "function") {
      return handler
    }
  }
  return undefined
}

/**
 * End an async source that failed. Hydration no longer waits for it, so the
 * rest of the page renders (in a browser; see below for the server). A failure marked `skruvSSRSkipped` (the SSR
 * utilities do this for dynamic imports, which they do not run) means "no
 * result on the server": its place stays empty. Any other failure goes to the
 * nearest skruvOnError above each place the source is shown in, and what that
 * returns is shown there instead. A failure with a place that has no
 * skruvOnError above it is passed on.
 * @param {object} value the async source
 * @param {unknown} error
 */
const fail = (value, error) => {
  const run = runOf(value)
  const places = run.places
  run.finished = true
  run.places = undefined
  const stopWaiting = () => {
    waitingGens.delete(value)
    if (hydrating && !waitingGens.size) {
      hydrationResolve()
    }
  }
  if (isRecord(error) && error.skruvSSRSkipped === true) {
    stopWaiting()
    return
  }
  // Every place with a handler shows its fallback, whatever the order of the
  // places. The error is passed on if a place has no handler (or there is no
  // place at all); an error thrown by a handler is passed on instead
  let unhandled = !places?.size
  /** @type {{ error: unknown } | undefined} */
  let handlerFailed
  for (const placement of places ?? []) {
    const handler = errorHandler(placement.cbparent)
    if (!handler) {
      unhandled = true
      continue
    }
    const outer = walkingResult
    walkingResult = true
    try {
      const fallback = walk(
        handler(error),
        placement.key,
        placement.parent,
        placement.cbparent,
        false,
      )
      run.result = fallback
      placement.parent[placement.key] = fallback
      placement.cbparent.r?.()
    } catch (handlerError) {
      handlerFailed ??= { error: handlerError }
    } finally {
      walkingResult = outer
    }
  }
  if (unhandled || handlerFailed) {
    // Released a macrotask later: the rejection below is reported first
    // (Node reports unhandled rejections before timers run), so a server
    // render (renderBundle) fails instead of serving a page with a hole,
    // while a browser renders the rest of the page.
    setTimeout(stopWaiting, 0)
    throw handlerFailed ? handlerFailed.error : error
  }
  stopWaiting()
}

/**
 * Walk a new result of an async source in its latest place.
 * @param {object} value the async source
 * @param {unknown} result
 * @returns {boolean} false once every place is gone, to stop the source
 */
const processResult = (value, result) => {
  const placement = latestPlacement(value)
  if (!placement) {
    return false
  }
  const outer = walkingResult
  walkingResult = true
  try {
    return process(
      value,
      walk(result, placement.key, placement.parent, placement.cbparent, false),
    )
  } finally {
    walkingResult = outer
  }
}

/**
 * Walk the first result of an async source that had it at once, in the place
 * being walked: the caller puts it there, as for a plain child. Hydration no
 * longer waits for the source; whoever walks the tree resolves it when
 * nothing else is waiting (copy at the root, or process for an enclosing
 * source), since parts after this one may not have started yet.
 * @param {object} value the async source
 * @param {unknown} result
 * @param {string} key
 * @param {Container} parent
 * @param {Rerenderable} cbparent
 * @returns {unknown}
 */
const firstResult = (value, result, key, parent, cbparent) => {
  const outer = walkingResult
  walkingResult = true
  let walked
  try {
    walked = walk(result, key, parent, cbparent, false)
  } finally {
    walkingResult = outer
  }
  runOf(value).result = walked
  if (hydrating && !isUnfinished(walked)) {
    waitingGens.delete(value)
  }
  return walked
}

/**
 * A plain (not async) function child, as opposed to an async source.
 * @param {unknown} value
 */
const isSyncFunction = (value) =>
  typeof value === "function" &&
  !isAsyncIterableSource(value) &&
  !isPromiseSource(value)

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
  // A custom element's callback prop: passed on as it is (sync or async)
  if (typeof value === "function" && parent && customElementProps.has(parent)) {
    return value
  }
  // Vnodes and arrays are never async sources: copy them right away
  if (isRecord(value) && (value.isSkruvDom === true || Array.isArray(value))) {
    return copy(value, cbparent, root)
  }
  const run =
    typeof value === "object" || typeof value === "function"
      ? runs.get(value)
      : undefined
  if (
    run &&
    !(walkingResult && isSyncFunction(value)) &&
    // a stopped function component runs again when an enclosing async source
    // yields it again (repeated top-level syncify calls reuse the result)
    !(walkingResult && run.stopped && typeof value === "function")
  ) {
    // An async source that already runs: show its latest result here too (a
    // finished one writes nothing more, so there is no place to record)
    if (isSyncFunction(value)) {
      rerun = true
    }
    if (key && parent && cbparent && !run.finished) {
      // only objects and functions have a run
      place(/** @type {object} */ (value), { key, parent, cbparent })
    }
    return run.result
  }
  if (key && parent && cbparent) {
    if (isAsyncIterableSource(value)) {
      const controller = start(value, { key, parent, cbparent })
      const { signal } = controller
      const run = runOf(value)
      const current = () => run.controller === controller
      /** @type {AsyncIterator<unknown> & { [takeCurrent]?: () => { value: unknown } | undefined } | undefined} */
      let iterator
      /** @type {unknown} */
      let shown = null
      /** @type {{ error: unknown } | undefined} */
      let failed
      try {
        const iterable = typeof value === "function" ? value(signal) : value
        iterator = iterable[Symbol.asyncIterator]()
        run.iterator = iterator
        const first = iterator[takeCurrent]?.()
        if (first) {
          shown = firstResult(value, first.value, key, parent, cbparent)
        }
      } catch (error) {
        // Failed like a rejected next(), through the loop below
        shown = null
        failed = { error }
      }
      const hydrate = async () => {
        if (failed || !iterator) {
          throw failed?.error
        }
        for (;;) {
          const next = await iterator.next()
          if (next.done || signal.aborted || !current()) {
            break
          }
          if (!processResult(value, next.value)) {
            stop(value)
            break
          }
        }
        if (current()) {
          run.finished = true
          run.places = undefined
        }
      }
      hydrate().catch((error) => {
        // a stopped run may fail on its way out (e.g. an aborted fetch)
        if (!signal.aborted) {
          fail(value, error)
        }
      })
      return shown
    }
    if (isPromiseSource(value)) {
      const controller = start(value, { key, parent, cbparent })
      const { signal } = controller
      const run = runOf(value)
      const hydrate = async () => {
        const result = await (typeof value === "function"
          ? value(signal)
          : value)
        if (signal.aborted || run.controller !== controller) {
          return
        }
        processResult(value, result)
        run.finished = true
        run.places = undefined
      }
      hydrate().catch((error) => {
        if (!signal.aborted) {
          fail(value, error)
        }
      })
      return null
    }
    if (typeof value === "function") {
      // check for eventlisteners or internal functions (functions in a
      // custom element's attributes were returned as props above)
      if (
        (key[0] === "o" && key[1] === "n") ||
        (key === "r" && parent.isSkruvDom === true) ||
        key === "skruvAfterCreate" ||
        key === "skruvOnRemove" ||
        key === "skruvOnError"
      ) {
        // Kept as-is; Syncified<T> maps these keys to their original type
        return value
      }
      // Cached for repeated syncify calls on the same tree, but called again
      // whenever an enclosing async source yields (see walkingResult)
      rerun = true
      const newValue = walk(value(), key, parent, cbparent, false)
      runOf(value).result = newValue
      return newValue
    }
  }
  if (isRecord(value)) {
    return copy(value, cbparent, root)
  }
  // Remaining values (undefined, bigint, symbol, root-level functions) are kept
  return value
}

/**
 * walk for an object: a copy of it with its async parts started, or the kept
 * copy of a reusable vnode.
 * @param {Record<string, unknown>} value
 * @param {Rerenderable | null} cbparent
 * @param {boolean} root
 * @returns {unknown}
 */
const copy = (value, cbparent, root) => {
  const kept = copies.get(value)
  if (kept) {
    // It may sit somewhere else now: errors in it go to the new parent
    if (cbparent) {
      setEnclosing(kept, cbparent)
    }
    return kept
  }
  const outerRerun = rerun
  rerun = false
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
    // render calls this when the vnode no longer renders anything
    const vnode = newVal
    newVal.released = () => release(vnode)
    if (cbparent) {
      setEnclosing(vnode, cbparent)
    }
  } else if (cbparent?.r) {
    cb = cbparent
  }
  if (Array.isArray(value)) {
    // Written into by index like any other container
    newVal = /** @type {Container} */ (/** @type {unknown} */ ([]))
  }
  if (customElementAttributes.has(value)) {
    customElementProps.add(newVal)
  }
  if (value.isSkruvDom === true && String(value.t).includes("-")) {
    const attributes = attributesOf(value)
    if (attributes) {
      customElementAttributes.add(attributes)
    }
  }
  // Object with dummy default rerender callback
  if (Array.isArray(value)) {
    // An index loop: for…in over an array is slow, and arrays have no
    // skruvKey to keep
    for (let i = 0; i < value.length; i++) {
      if (!(i in value)) {
        continue
      }
      const child = value[i]
      const partialNewVal = walk(child, String(i), newVal, cb, false)
      if (partialNewVal !== null || child === null) {
        newVal[i] = partialNewVal
      }
    }
  } else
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
  if (!rerun && reusable.has(value)) {
    copies.set(value, newVal)
    fields(newVal)[originalKey] = value
  }
  rerun ||= outerRerun
  // If we are at the root and did a pass with no async work the promise should resolve
  if (root && hydrating && !waitingGens.size) {
    hydrationResolve()
  }
  return newVal
}

/**
 * Let syncify reuse its copy of `vnode` each time it meets it again, as long
 * as nothing in it is async. Only for vnodes that are never changed after
 * they are built (`memo` uses it); returns `vnode`.
 * @template {object} T
 * @param {T} vnode
 * @returns {T}
 */
export const reuseCopy = (vnode) => {
  reusable.add(vnode)
  return vnode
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
