/**
 * @template T
 * @param {number} time
 * @param {T} value
 * @returns {AsyncGenerator<T>}
 */
declare const waitGen: <T>(time: number, value: T) => AsyncGenerator<T>;
export default waitGen;
