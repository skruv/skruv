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
 * Yields `value` every `time` ms, counted from each `next()` call, so a slow
 * consumer gets no backlog. Ending it (`break`, `return()`, `untilAborted`)
 * clears the timer at once.
 *
 * Written as an iterator object rather than an async generator so that
 * `return()` takes effect at once instead of after the next tick.
 * @template T
 * @param {number} time
 * @param {T} value
 * @returns {AsyncGenerator<T>}
 */
const interval = (time, value) => {
  let closed = false
  /** Pending ticks: their timers, and how to settle their `next()` calls */
  /** @type {Map<ReturnType<typeof setTimeout>, (result: IteratorResult<T, undefined>) => void>} */
  const pending = new Map()
  const close = () => {
    closed = true
    for (const [timer, resolve] of pending) {
      clearTimeout(timer)
      resolve(DONE)
    }
    pending.clear()
  }
  // Typed without the dispose key, which TypeScript only knows by the
  // built-in symbol; the cast below adds it
  /** @type {Omit<AsyncGenerator<T>, typeof Symbol.asyncDispose>} */
  const iterator = {
    next: () =>
      closed
        ? Promise.resolve(DONE)
        : new Promise((resolve) => {
            const timer = setTimeout(() => {
              pending.delete(timer)
              resolve({ done: false, value })
            }, time)
            pending.set(timer, resolve)
          }),
    return: async () => {
      close()
      return DONE
    },
    throw: async (error) => {
      close()
      throw error
    },
    [Symbol.asyncIterator]() {
      return generator
    },
    // Like an async generator's: `await using` closes it. The fallback key is
    // the one TypeScript uses where the symbol is not built in.
    [asyncDispose]: async () => {
      close()
    },
  }
  Object.assign(iterator, { [endsOnReturn]: true })
  const generator = /** @type {AsyncGenerator<T>} */ (iterator)
  return generator
}

export default interval
