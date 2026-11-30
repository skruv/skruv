import type * as util from "../utilityTypes.js";
export declare namespace JSX {
    /**
     * What a JSX expression evaluates to: a vnode, or whatever a component
     * returns (text, a list, a generator, a promise, …). Promises are typed as
     * `PromiseLike<unknown>`: a recursive promise type would break `yield <p />`
     * in async generator components.
     */
    type Element = util.Vnode | util.StringChild | null | undefined | Element[] | AsyncIterable<unknown> | PromiseLike<unknown> | (() => unknown);
    /** What can be used as a tag: an element name, or a function component returning any skruv content (async generators included). */
    type ElementType = string | ((props: never) => unknown);
    /** The prop JSX children are passed in, so TypeScript checks them against its type. */
    interface ElementChildrenAttribute {
        children: unknown;
    }
    /** Every element's attributes, by name, plus custom elements (any tag name containing a dash). */
    interface IntrinsicElements extends util.ElementAttributeMap {
        [elemName: `${string}-${string}`]: util.SkruvCustomHTMLAttributes;
    }
}
export declare const Fragment = "#fragment";
/** The props object the JSX transform passes: attributes plus `children`. */
type Props = Record<string, unknown> & {
    children?: unknown;
};
/** A function component: called with its props and children, returns skruv content. */
type Component = (props: Props, children: unknown) => unknown;
export declare const jsxs: (nodeName: string | Component, attributes?: Props) => unknown;
export declare const jsx: typeof jsxs;
/** Used by the JSX transform in development mode (`jsx-dev-runtime`); the extra arguments are ignored. */
export declare const jsxDEV: typeof jsxs;
export {};
