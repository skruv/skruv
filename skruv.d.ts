/**
 * The current value may be a vnode, a string/number text node, or a boolean.
 * It is handled dynamically (its `t`, `c`, `r` properties are read at
 * runtime), so it is typed as `any` rather than the `Vnode` union, which
 * would make the type of `current.c` too deep to instantiate.
 * @param {any} current
 * @param {ChildNode | null} [currentNode] The node to render into (replaced if it does not match)
 * @param {ParentNode | null} [parentNode]
 * @param {string} [ns]
 * @param {boolean} [forceFull]
 */
export declare const render: (current: any, currentNode?: ChildNode | null, parentNode?: ParentNode | null, ns?: string, forceFull?: boolean) => void;
export declare const elementFactory: import("./utilityTypes.js").ElementMap;
