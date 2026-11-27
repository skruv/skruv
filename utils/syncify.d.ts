export declare let hydrationPromise: Promise<any>;
export declare const reset: () => void;
/**
 * @template T
 * @param {AsyncGenerator<T>|AsyncIterator<T>|Promise<T>|(()=>T)|string|number|boolean|T} value
 * @param {(string|number)?} key
 * @param {(Array<any>|Object)?} parent
 * @param {{r:() => boolean}?} cbparent
 * @returns {T}
 */
export declare const syncify: <T>(value: AsyncGenerator<T> | AsyncIterator<T> | Promise<T> | (() => T) | string | number | boolean | T, key?: (string | number) | null, parent?: (Array<any> | Object) | null, cbparent?: {
    r: () => boolean;
} | null, root?: boolean) => T;
