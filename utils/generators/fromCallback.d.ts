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
declare const fromCallback: <T>(setupFunc: (callback: (value: T) => void, done: (error?: unknown) => void, signal: AbortSignal) => (() => void) | void) => AsyncGenerator<T>;
export default fromCallback;
