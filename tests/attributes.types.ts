// Compile-time checks for attribute value types (checked by `npm run typecheck`).
import { elementFactory } from "../skruv.js"

const { img, input, svg, rect, textarea, td } = elementFactory

export const numbers = [
  // Free-text attributes take numbers, as skruv writes every value as text
  img({ src: "/a.png", width: 10, height: 10 }),
  svg({ width: 10, height: 10, viewBox: "0 0 10 10" }, rect({ height: 5 })),
  input({ size: 4, step: 0.5, maxlength: 8 }),
  textarea({ rows: 3, cols: 40 }),
  td({ colspan: 2 }),
]

export const rejected = [
  // @ts-expect-error: values with a fixed set of options keep their union
  input({ dir: "sideways" }),
  // @ts-expect-error: objects are not attribute values on HTML elements
  img({ height: {} }),
]

// Globals skruv sets, readable without declaring them in the app
export const ssr: boolean = !!globalThis.isSkruvSSR
export const script: string | undefined = globalThis.skruvSSRScript
