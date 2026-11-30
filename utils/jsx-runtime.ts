// JSX runtime for skruv: `"jsxImportSource": "skruv"` resolves to this file.
import type * as util from "../utilityTypes.js"

export namespace JSX {
  /**
   * What a JSX expression evaluates to: a vnode, or whatever a component
   * returns (text, a list, a generator, a promise, …). Promises are typed as
   * `PromiseLike<unknown>`: a recursive promise type would break `yield <p />`
   * in async generator components.
   */
  export type Element =
    | util.Vnode
    | util.StringChild
    | null
    | undefined
    | Element[]
    | AsyncIterable<unknown>
    | PromiseLike<unknown>
    | (() => unknown)
  /** What can be used as a tag: an element name, or a function component returning any skruv content (async generators included). */
  export type ElementType = string | ((props: never) => unknown)
  /** The prop JSX children are passed in, so TypeScript checks them against its type. */
  export interface ElementChildrenAttribute {
    children: unknown
  }
  /** Every element's attributes, by name, plus custom elements (any tag name containing a dash). */
  export interface IntrinsicElements extends util.ElementAttributeMap {
    [elemName: `${string}-${string}`]: util.SkruvCustomHTMLAttributes
  }
}

export const Fragment = "#fragment"

/** The props object the JSX transform passes: attributes plus `children`. */
type Props = Record<string, unknown> & { children?: unknown }
/** A function component: called with its props and children, returns skruv content. */
type Component = (props: Props, children: unknown) => unknown

export const jsxs = (
  nodeName: string | Component,
  attributes: Props = { children: [] },
) => {
  if (nodeName === Fragment) {
    return attributes.children || []
  }
  if (typeof nodeName === "function")
    return nodeName(attributes, attributes.children)
  // Prefixed names (svgA, atomTitle, …) are kept: render resolves them, like with elementFactory
  const { children, ...attrs } = attributes
  if (children) {
    return { isSkruvDom: true, t: nodeName, c: [attrs, children] }
  }
  return { isSkruvDom: true, t: nodeName, c: [attrs] }
}

export const jsx = jsxs
/** Used by the JSX transform in development mode (`jsx-dev-runtime`); the extra arguments are ignored. */
export const jsxDEV = jsxs
