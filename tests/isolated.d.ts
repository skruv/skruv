import type { Element } from "../utils/minidom.js";
export default _default;
/**
 * A group of tests that starts from a fresh minidom document and hydration
 * state, as if it ran in its own process.
 * @param {string} name
 * @param {() => void} fn
 */
declare function _default(name: string, fn: () => void): Promise<void>;
/**
 * A node as it is under test: lib.dom types `document` as a browser
 * document, but the tests run against minidom.
 * @param {unknown} node
 */
export declare const mini: (node: unknown) => Element;
/**
 * The descendants of `root` with the given node name, in document order.
 * @param {unknown} root
 * @param {string} name
 * @returns {Element[]}
 */
export declare const findAll: (root: unknown, name: string) => Element[];
