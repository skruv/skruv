export declare let hydrationPromise: Promise<any>;
export declare const reset: () => void;
/**
 * Resolve every async part of `value` (promises, async iterables, functions)
 * into a plain copy. Async parts are `null` until they resolve, then the copy is
 * updated in place and the nearest `r` callback re-renders.
 * @template T
 * @param {T} value
 * @param {any} key
 * @param {any} parent
 * @param {any} cbparent
 * @returns {import("../utilityTypes.js").Syncified<T>}
 */
export declare const syncify: <T>(value: T, key?: any, parent?: any, cbparent?: any, root?: boolean) => import("../utilityTypes.js").Syncified<T>;
