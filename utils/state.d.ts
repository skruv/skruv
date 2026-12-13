/** @import { State } from "./stateTypes.js" */
import type { State } from "./stateTypes.js";
export type Dict = Record<PropertyKey, unknown>;
/**
 * Typed assignment. Plain `state.key = value` only type-checks for
 * primitive-valued keys, because reads are typed `State<T[K]>` while writes
 * accept the raw `T[K]` and TypeScript cannot express that asymmetry on a
 * mapped type. This is the same assignment, typed for writing. It works on the
 * root, on any nested state object, and on array elements (`setState(list, 0, v)`).
 *
 * @template {object} T
 * @template {keyof T} K
 * @param {State<T>} state
 * @param {K} key
 * @param {T[K]} value
 * @returns {void}
 */
export declare const setState: <T extends object, K extends keyof T>(state: State<T>, key: K, value: T[K]) => void;
/**
 * Create a reactive state object. The returned proxy has the same shape as
 * `stateObj`, plus `getGenerator`, `[Symbol.asyncIterator]` and `toJSON` on
 * the root and on every nested plain object/array.
 *
 * @template {object} T
 * @param {T} stateObj
 * @returns {State<T>}
 */
export declare const createState: <T extends object>(stateObj: T) => State<T>;
/**
 * How many times `value` or anything inside it has changed, if it is a state
 * object or array; `undefined` for anything else. Two equal versions of the
 * same state object mean nothing in it changed in between (changes to its
 * parent or siblings do not count). `memo` uses it to tell an unchanged list
 * item apart from a changed one.
 *
 * @param {unknown} value
 * @returns {number | undefined}
 */
export declare const versionOf: (value: unknown) => number | undefined;
