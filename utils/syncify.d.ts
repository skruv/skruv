export declare let hydrationPromise: Promise<any>;
export declare const reset: () => void;
/**
 * @template T
 * @param {T} value
 * @param {any} key
 * @param {any} parent
 * @param {any} cbparent
 * @returns {T}
 */
export declare const syncify: <T>(value: T, key?: any, parent?: any, cbparent?: any, root?: boolean) => T;
