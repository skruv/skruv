// Compile-time checks for custom event typing (checked by `npm run typecheck`).
// Declares the custom events used by tests/custom-events.test.js, the same way an
// app would. Apps write `declare module "skruv/utilityTypes"`; inside this repo the
// relative path names the same module (and keeps it out of the emitted .d.ts files).
import { elementFactory } from "../skruv.js"

declare module "../utilityTypes.js" {
  interface SkruvCustomEventMap {
    "todo-added": CustomEvent<{ id: number }>
  }
}

const { div, svg, circle, "todo-list": todoList } = elementFactory

export const typed = [
  div({ "ontodo-added": (e) => e.detail.id.toFixed() }),
  svg(circle({ "ontodo-added": (e) => e.detail.id })),
  todoList({ "ontodo-added": (e) => e.currentTarget.tagName }),
  div({ onclick: (e) => e.currentTarget.tagName }),
]

export const rejected = [
  // @ts-expect-error: detail is { id: number }
  div({ "ontodo-added": (e) => e.detail.name }),
  // @ts-expect-error: undeclared event names (and typos) are rejected
  div({ "ontodo-removed": () => {} }),
  // @ts-expect-error: handlers must be functions
  div({ onclick: 5 }),
]
