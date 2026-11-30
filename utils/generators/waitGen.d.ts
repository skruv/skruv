/**
 * Yields `value` once, `time` ms after the first `next()`, then ends. Ending it
 * early clears the timer.
 * @template T
 * @param {number} time
 * @param {T} value
 * @returns {AsyncGenerator<T>}
 */
declare const waitGen: <T>(time: number, value: T) => AsyncGenerator<T>;
export default waitGen;
