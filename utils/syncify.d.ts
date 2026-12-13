/**
 * Anything with an optional re-render callback: a syncified vnode, or the
 * nearest one above a plain object/array.
 * @typedef {{ r?: () => boolean }} Rerenderable
 */
/**
 * A syncified object or array that async results are written into by key.
 * @typedef {Record<string, unknown>} Container
 */
/**
 * Where an async source's results go: `parent[key]`, re-rendered through
 * `cbparent`.
 * @typedef {{ key: string, parent: Container, cbparent: Rerenderable }} Placement
 */
export type Rerenderable = {
    r?: () => boolean;
};
export type Container = Record<string, unknown>;
export type Placement = {
    key: string;
    parent: Container;
    cbparent: Rerenderable;
};
export declare let hydrationPromise: Promise<any>;
export declare const reset: () => void;
/**
 * Let syncify reuse its copy of `vnode` each time it meets it again, as long
 * as nothing in it is async. Only for vnodes that are never changed after
 * they are built (`memo` uses it); returns `vnode`.
 * @template {object} T
 * @param {T} vnode
 * @returns {T}
 */
export declare const reuseCopy: <T extends object>(vnode: T) => T;
/**
 * Resolve every async part of `value` (promises, async iterables, functions)
 * into a plain copy. Async parts are `null` until they resolve, then the copy is
 * updated in place and the nearest `r` callback re-renders.
 * @template T
 * @param {T} value
 * @param {string | null} [key] internal: the key `value` is stored under
 * @param {Container | null} [parent] internal: the copy `value` is written into
 * @param {Rerenderable | null} [cbparent] internal: what re-renders on updates
 * @param {boolean} [root] internal: false for nested calls
 * @returns {import("../utilityTypes.js").Syncified<T>}
 */
export declare const syncify: <T>(value: T, key?: string | null, parent?: Container | null, cbparent?: Rerenderable | null, root?: boolean) => import("../utilityTypes.js").Syncified<T>;
