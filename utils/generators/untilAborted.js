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
 * @template T
 * @param {AsyncIterable<T>} iterable
 * @param {AbortSignal} signal
 * @returns {AsyncGenerator<T>}
 */
const untilAborted = async function* (iterable, signal) {
  if (signal.aborted) {
    return
  }
  const iterator = iterable[Symbol.asyncIterator]()
  /** @type {() => void} */
  let onAbort = () => {}
  const aborted = new Promise((resolve) => {
    onAbort = () => resolve(undefined)
    signal.addEventListener("abort", onAbort, { once: true })
  })
  try {
    while (!signal.aborted) {
      const next = await Promise.race([iterator.next(), aborted])
      if (!next || next.done) {
        return
      }
      yield next.value
    }
  } finally {
    signal.removeEventListener("abort", onAbort)
    await iterator.return?.()
  }
}

export default untilAborted
