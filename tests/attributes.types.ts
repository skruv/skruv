// Compile-time checks for attribute value types (checked by `npm run typecheck`).
import { elementFactory } from "../skruv.js"
import follow from "../utils/generators/follow.js"
import { createState } from "../utils/state.js"

const { img, input, svg, rect, textarea, td, li, span } = elementFactory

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

// An async child may start its results with attributes for its element
const todo = createState({ text: "a", done: false })
export const followed = [
  li({ skruvKey: todo }, follow(todo, (t) => [{ class: t.done ? "done" : "" }, span(t.text)])),
  li(follow(todo, (t) => [{ title: t.text }, t.text])),
  // @ts-expect-error: those attributes are checked like the element's own
  li(follow(todo, (t) => [{ dir: "sideways" }, t.text])),
  // @ts-expect-error: and so is the content after them
  li(follow(todo, (t) => [{ title: t.text }, input({ type: "text" }), td()])),
]

// Under syncify, an attribute value may come from a promise or an async
// iterable, such as a state generator
const app = createState({ filter: "all", label: "Todos", wide: false })
export const asyncValues = [
  li({ "data-filter": app.getGenerator("filter") }),
  li({ title: Promise.resolve("Later"), class: app.getGenerator("label") }),
  input({ size: (async function* () { yield 4 })() }),
  li({ "aria-hidden": app.getGenerator("wide") }),
  li({ title: async (signal: AbortSignal) => (signal.aborted ? null : "Loaded") }),
  // @ts-expect-error: the values they give are checked like plain values
  input({ dir: Promise.resolve("sideways") }),
  // @ts-expect-error: objects are still not attribute values
  img({ height: Promise.resolve({}) }),
  // @ts-expect-error: event handlers stay functions
  li({ onclick: Promise.resolve(() => {}) }),
]

// Globals skruv sets, readable without declaring them in the app
export const ssr: boolean = !!globalThis.isSkruvSSR
export const script: string | undefined = globalThis.skruvSSRScript
