/**
 * @template T
 * @param {number} time
 * @param {T?} value
 * @returns {Promise<T?>}
 */
declare const waitPromise: <T>(time: number, value?: T | null) => Promise<T | null>;
export default waitPromise;
