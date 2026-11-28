/**
 * @template T
 * @param {(value: (value: T[]) => void) => T} setupFunc
 * @returns {AsyncGenerator<T[]>}
 */
declare const fromCallback: <T>(setupFunc: (value: (value: T[]) => void) => T) => AsyncGenerator<T[]>;
export default fromCallback;
