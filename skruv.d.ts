/**
 * The current value may be a vnode, a string/number text node, or a boolean
 * (or null/undefined), which renders nothing.
 * @param {unknown} current
 * @param {ChildNode | null} [currentNode] The node to render into (replaced if it does not match)
 * @param {ParentNode | null} [parentNode]
 * @param {string} [ns]
 * @param {boolean} [forceFull]
 */
export declare const render: (current: unknown, currentNode?: ChildNode | null, parentNode?: ParentNode | null, ns?: string, forceFull?: boolean) => void;
export declare const elementFactory: import("./utilityTypes.js").ElementMap;
