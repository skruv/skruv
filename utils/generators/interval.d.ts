/**
 * @template T
 * @param {number} time
 * @param {T} value
 * @returns {AsyncGenerator<T>}
 */
declare const interval: <T>(time: number, value: T) => AsyncGenerator<T>;
export default interval;
