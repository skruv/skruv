/**
 * Attributes: `false` removes an attribute, `on*` keys set event handler properties.
 * @typedef {Record<string, any>} Attributes
 */
/**
 * A virtual element created by `e`: tag name, children and attributes.
 * @typedef {{ t: string, c: Child[], a: Attributes | false }} VirtualElement
 */
/** @typedef {string | VirtualElement} Child */
export type Attributes = Record<string, any>;
export type VirtualElement = {
    t: string;
    c: Child[];
    a: Attributes | false;
};
export type Child = string | VirtualElement;
export type Factory = (a?: Attributes | false, ...c: Child[]) => VirtualElement;
/** @typedef {(a?: Attributes | false, ...c: Child[]) => VirtualElement} Factory */
/**
 * Element constructors, one per tag name: `const { div } = e`, then
 * `div(attributes, ...children)`.
 * @type {Record<string, Factory>}
 */
export declare const e: Record<string, Factory>;
/**
 * Patch `current` (and its children) to match `object`.
 * @param {VirtualElement} object
 * @param {Element} [current] Defaults to the whole document
 * @returns {Element}
 */
export declare const r: (object: VirtualElement, current?: Element) => Element;
