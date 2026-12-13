/** @type {IteratorReturnResult<undefined>} */
const DONE = { done: true, value: undefined }
const asyncDispose = /** @type {typeof Symbol.asyncDispose} */ (
  Symbol.asyncDispose ?? Symbol.for("Symbol.asyncDispose")
)

/**
 * Marks iterators whose `return()` also ends a `next()` that is waiting, so
 * `untilAborted` can pass their values through without racing each one.
 */
const endsOnReturn = Symbol.for("skruv.endsOnReturn")

/**
 * Turns a callback-style source into an async iterator. `setupFunc` is called
 * on the first `next()` with:
 *
 * - `callback(value)`: every value is yielded, in order. Values that arrive
 *   while the consumer is busy are queued, not dropped.
 * - `done(error?)`: ends the iteration once the queued values are read. With
 *   an error, the `next()` after them rejects with it (as `for await` throws).
 * - `signal`: an `AbortSignal` that aborts when the iteration ends, for
 *   `addEventListener(type, fn, { signal })`, `fetch(url, { signal })`, …
 *
 * It may also return a cleanup function. The signal aborts and the cleanup
 * runs once, when the iteration ends: by `done`, or by `return()`/`throw()`
 * (what `break` in a `for await` loop and `untilAborted` call).
 *
 * Written as an iterator object rather than an async generator so that
 * `return()` takes effect at once: an async generator waiting for its next
 * value would only see `return()` after that value arrived.
 * @template T
 * @param {(callback: (value: T) => void, done: (error?: unknown) => void, signal: AbortSignal) => (() => void) | void} setupFunc
 * @returns {AsyncGenerator<T>}
 */
const fromCallback = (setupFunc) => {
  /** @type {T[]} */
  const queue = []
  /** Parked `next()` calls, oldest first */
  /** @type {{ resolve: (result: IteratorResult<T, undefined>) => void, reject: (error: unknown) => void }[]} */
  const waiting = []
  const controller = new AbortController()
  let started = false
  let ending = false
  let closed = false
  /** The error `done` was called with, until a `next()` has rejected with it */
  /** @type {{ error: unknown } | undefined} */
  let failure
  /** @type {(() => void) | void} */
  let cleanup

  const close = () => {
    if (closed) {
      return
    }
    closed = true
    queue.length = 0
    const parked = waiting.splice(0)
    // Like a generator: the first waiting next() gets the error, later ones
    // see the end
    if (failure && parked.length) {
      parked.shift()?.reject(failure.error)
      failure = undefined
    }
    for (const { resolve } of parked) {
      resolve(DONE)
    }
    controller.abort()
    cleanup?.()
  }
  /** @param {T} value */
  const push = (value) => {
    if (closed || ending) {
      return
    }
    const parked = waiting.shift()
    if (parked) {
      parked.resolve({ done: false, value })
    } else {
      queue.push(value)
    }
  }
  /** @param {unknown} [error] */
  const done = (error) => {
    if (closed || ending) {
      return
    }
    ending = true
    if (error !== undefined) {
      failure = { error }
    }
    if (!queue.length) {
      close()
    }
  }

  // Typed without the dispose key, which TypeScript only knows by the
  // built-in symbol; the cast below adds it
  /** @type {Omit<AsyncGenerator<T>, typeof Symbol.asyncDispose>} */
  const iterator = {
    next: async () => {
      if (!started && !closed) {
        started = true
        try {
          cleanup = setupFunc(push, done, controller.signal)
        } catch (error) {
          failure = undefined
          close()
          throw error
        }
        // done() may have been called during setup, before cleanup was known
        if (closed) {
          cleanup?.()
        }
      }
      if (queue.length) {
        const value = /** @type {T} */ (queue.shift())
        if (ending && !queue.length) {
          close()
        }
        return { done: false, value }
      }
      if (failure) {
        const { error } = failure
        failure = undefined
        throw error
      }
      if (closed) {
        return DONE
      }
      return new Promise((resolve, reject) => waiting.push({ resolve, reject }))
    },
    return: async () => {
      failure = undefined
      close()
      return DONE
    },
    throw: async (error) => {
      failure = undefined
      close()
      throw error
    },
    [Symbol.asyncIterator]() {
      return generator
    },
    // Like an async generator's: `await using` closes it. The fallback key is
    // the one TypeScript uses where the symbol is not built in.
    [asyncDispose]: async () => {
      failure = undefined
      close()
    },
  }
  Object.assign(iterator, { [endsOnReturn]: true })
  const generator = /** @type {AsyncGenerator<T>} */ (iterator)
  return generator
}

export default fromCallback
