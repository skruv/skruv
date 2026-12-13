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
declare const untilAborted: <T>(iterable: AsyncIterable<T>, signal: AbortSignal) => AsyncGenerator<T>;
export default untilAborted;
