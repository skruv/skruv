/**
 * @param {import("./utilityTypes.js").Vnode} current
 * @param {import("./utilityTypes.js").AnyRealElement} currentNode
 * @param {ParentNode?} parentNode
 * @param {string} ns
 */
export declare const render: (current: import("./utilityTypes.js").Vnode, currentNode?: import("./utilityTypes.js").AnyRealElement, parentNode?: ParentNode | null, ns?: string, forceFull?: boolean) => void;
/** @type {import("./utilityTypes.js").ElementMap} */ export declare const elementFactory: import("./utilityTypes.js").ElementMap;
