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
declare const interval: <T>(time: number, value: T) => AsyncGenerator<T>;
export default interval;
