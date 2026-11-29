import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const { html, body, div } = elementFactory

// The "todo-added" event is declared for the type checker in tests/custom-events.types.ts
test("handlers for custom events are attached and called", () => {
  /** @type {(EventTarget | null)[]} */
  const targets = []
  /** @type {unknown[]} */
  const details = []
  render(
    html(
      body(
        div({
          "ontodo-added": (e) => {
            targets.push(e.currentTarget)
            details.push([e.type, e.detail])
          },
        }),
      ),
    ),
  )
  const el = document.documentElement.childNodes[0].childNodes[0]
  el.dispatchEvent(new CustomEvent("todo-added", { detail: { id: 1 } }))
  assert.deepStrictEqual(targets, [el])
  // the handler gets the event itself, not a copy
  assert.deepStrictEqual(details, [["todo-added", { id: 1 }]])
})
