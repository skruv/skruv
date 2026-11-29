/**
 * Turns a callback-style source into an async generator: `setupFunc` is called
 * once with a callback, and every value passed to it is yielded.
 * @template T
 * @param {(callback: (value: T) => void) => void} setupFunc
 * @returns {AsyncGenerator<T>}
 */
declare const fromCallback: <T>(setupFunc: (callback: (value: T) => void) => void) => AsyncGenerator<T>;
export default fromCallback;
