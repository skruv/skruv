/**
 * Types for `createState`.
 *
 * These can live here or be moved into `utilityTypes.js`; just update the
 * import in `state.js` accordingly.
 */
export type StateLeaf = string | number | boolean | bigint | symbol | null | undefined | ((...args: never[]) => unknown) | Date | RegExp | Map<unknown, unknown> | Set<unknown> | WeakMap<WeakKey, unknown> | WeakSet<WeakKey> | Promise<unknown>;
export type StateGenerator<K, V> = AsyncIterable<V> & {
    readonly key: [K, unknown];
};
export type StateMethods<T> = {
    getGenerator: <K extends keyof T>(key: K) => StateGenerator<K, State<T[K]>>;
    [Symbol.asyncIterator]: () => AsyncIterator<State<T>>;
    toJSON: T;
};
export type StateArrayWriters<U> = {
    push(...items: U[]): number;
    unshift(...items: U[]): number;
    splice(start: number, deleteCount?: number, ...items: U[]): State<U>[];
    fill(value: U, start?: number, end?: number): State<U[]>;
};
export type State<T> = T extends StateLeaf ? T : {
    [K in keyof T]: State<T[K]>;
} & StateMethods<T> & (T extends readonly (infer U)[] ? StateArrayWriters<U> : unknown);
/**
 * Values the state handler does NOT wrap in a proxy. The runtime only proxies
 * plain `Object` and `Array` values (`value.constructor === Object | Array`),
 * so everything else is stored and returned as-is.
 *
 * @typedef {string | number | boolean | bigint | symbol | null | undefined
 *   | ((...args: never[]) => unknown) | Date | RegExp
 *   | Map<unknown, unknown> | Set<unknown> | WeakMap<WeakKey, unknown>
 *   | WeakSet<WeakKey> | Promise<unknown>} StateLeaf
 */
/**
 * What `getGenerator(key)` returns: an async iterable that yields the current
 * value of `key` immediately, then again after every change, and never
 * completes. `key` is the `[key, target]` tuple used by the renderer to
 * identify the subscription.
 *
 * @template K
 * @template V
 * @typedef {AsyncIterable<V> & { readonly key: [K, unknown] }} StateGenerator
 */
/**
 * Members the proxy adds on every wrapped object/array, at every depth.
 *
 * `toJSON` is typed as a value (not a method) because that is what the `get`
 * trap currently returns: an already computed plain copy of the target.
 *
 * @template T
 * @typedef {{
 *   getGenerator: <K extends keyof T>(key: K) => StateGenerator<K, State<T[K]>>,
 *   [Symbol.asyncIterator]: () => AsyncIterator<State<T>>,
 *   toJSON: T,
 * }} StateMethods
 */
/**
 * Array methods that write elements. The proxy wraps whatever you pass, so
 * they accept raw `U` values; without these overloads they would demand
 * elements that already carry the state methods (`State<U>`), which a plain
 * `{ id: 1 }` doesn't. They are added as extra overloads: passing an element
 * that already is a `State<U>` still works, since it is assignable to `U`.
 *
 * @template U
 * @typedef {{
 *   push(...items: U[]): number,
 *   unshift(...items: U[]): number,
 *   splice(start: number, deleteCount?: number, ...items: U[]): State<U>[],
 *   fill(value: U, start?: number, end?: number): State<U[]>,
 * }} StateArrayWriters
 */
/**
 * The type of the value returned by `createState(T)`: the shape of `T`
 * (recursively, including arrays and tuples), plus `StateMethods` on every
 * wrapped level, plus raw-accepting writers on arrays.
 *
 * Reads return `State<T[K]>`, but a mapped type cannot say that plain
 * assignment accepts the raw `T[K]`, so `state.o = { ... }` is a type error
 * for object/array-valued keys. Use `setState(state, "o", { ... })` for those
 * (primitive-valued keys can still be assigned directly).
 *
 * @template T
 * @typedef {T extends StateLeaf
 *   ? T
 *   : { [K in keyof T]: State<T[K]> }
 *     & StateMethods<T>
 *     & (T extends readonly (infer U)[] ? StateArrayWriters<U> : unknown)} State
 */
export {};
