/** @type {IteratorReturnResult<undefined>} */
const DONE = { done: true, value: undefined }
const asyncDispose = /** @type {typeof Symbol.asyncDispose} */ (
  Symbol.asyncDispose ?? Symbol.for("Symbol.asyncDispose")
)
/**
 * Marks iterators whose `return()` also ends a `next()` that is waiting
 * (skruv's state subscriptions, `fromCallback`, `interval`): for those,
 * untilAborted passes `next()` through and only calls `return()` on abort.
 */
const endsOnReturn = Symbol.for("skruv.endsOnReturn")

/**
 * Iterate `iterable` until `signal` aborts. When it aborts, a pending wait
 * ends at once (the `for await` loop finishes, and a component's `finally`
 * runs) and the source is closed with `return()`, so e.g. a state
 * subscription is released. Use it with the signal skruv passes to async
 * components, which aborts when the component is removed:
 *
 * ```js
 * const Clock = async function* (signal) {
 *   for await (const s of untilAborted(state, signal)) yield p(s.time)
 * }
 * ```
 *
 * Written as an iterator object rather than an async generator: it adds
 * little to each value, which matters when every row of a long list
 * follows its own item.
 *
 * @template T
 * @param {AsyncIterable<T>} iterable
 * @param {AbortSignal} signal
 * @returns {AsyncGenerator<T>}
 */
const untilAborted = (iterable, signal) => {
  let closed = signal.aborted
  /** @type {AsyncIterator<T> | undefined} */
  let source
  /** Settles the `next()` that waits on a source without the mark */
  /** @type {((result: IteratorResult<T>) => void) | undefined} */
  let settle
  /** @type {Promise<unknown> | undefined} */
  let closing
  const close = () => {
    if (!closed) {
      closed = true
      signal.removeEventListener("abort", onAbort)
      settle?.(DONE)
      settle = undefined
      closing = Promise.resolve(source?.return?.())
    }
    return closing
  }
  const onAbort = () => {
    close()?.catch(() => {})
  }
  if (!closed) {
    signal.addEventListener("abort", onAbort)
  }
  /**
   * A result of a source without the mark. Closing settles the waiting
   * next() first, so this only sees results from before the abort.
   * @param {IteratorResult<T>} result
   */
  const passOn = (result) => {
    if (result.done) {
      // The source ended by itself: nothing left to close
      closed = true
      signal.removeEventListener("abort", onAbort)
    }
    return result
  }

  // Typed without the dispose key (see fromCallback); the cast below adds it
  /** @type {Omit<AsyncGenerator<T>, typeof Symbol.asyncDispose>} */
  const iterator = {
    next: () => {
      if (closed) {
        return Promise.resolve(DONE)
      }
      source ??= iterable[Symbol.asyncIterator]()
      const it = source
      if (endsOnReturn in it) {
        // Closing it ends this next() too, and it stays done after that
        return it.next()
      }
      return new Promise((resolve, reject) => {
        settle = resolve
        it.next().then(
          (result) => {
            if (settle === resolve) {
              settle = undefined
              resolve(passOn(result))
            }
          },
          (error) => {
            if (settle === resolve) {
              settle = undefined
              reject(error)
            }
          },
        )
      })
    },
    return: async () => {
      await close()
      return DONE
    },
    throw: async (error) => {
      await close()
      throw error
    },
    [Symbol.asyncIterator]() {
      return generator
    },
    [asyncDispose]: async () => {
      await close()
    },
  }
  const generator = /** @type {AsyncGenerator<T>} */ (iterator)
  return generator
}

export default untilAborted
