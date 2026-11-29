import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"

const { html, body, section, div, p } = elementFactory
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

test("minidom: contains and isConnected follow the tree", () => {
  const outer = document.createElement("section")
  const inner = document.createElement("div")
  outer.appendChild(inner)
  assert.strictEqual(outer.contains(inner), true)
  assert.strictEqual(outer.contains(outer), true)
  assert.strictEqual(inner.contains(outer), false)
  assert.strictEqual(inner.isConnected, false)
  document.documentElement.appendChild(outer)
  assert.strictEqual(inner.isConnected, true)
  outer.remove()
  assert.strictEqual(inner.isConnected, false)
  outer.replaceChildren()
  assert.strictEqual(outer.contains(inner), false)
  assert.strictEqual(inner.parentNode, null)
})

test("minidom: a component stops when an ancestor (not its parent) is removed", async () => {
  const state = createState({ show: true, n: 0 })
  /** @type {string[]} */
  const log = []
  const counter = async function* () {
    try {
      for await (const s of state) {
        log.push(`render ${s.n}`)
        yield p(`n=${s.n}`)
      }
    } finally {
      log.push("cleanup")
    }
  }
  render(
    syncify(
      html(
        body(async function* () {
          for await (const s of state) {
            // the counter's direct parent (div) stays intact; its ancestor section is replaced
            yield s.show ? section(div(counter)) : p("gone")
          }
        }),
      ),
    ),
  )
  await hydrationPromise
  await tick()
  state.show = false
  await tick()
  state.n = 1
  await tick()
  state.n = 2
  await tick()
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>gone</p></body></html>",
  )
  assert.ok(log.includes("cleanup"), `never cleaned up: ${log.join(", ")}`)
  assert.ok(!log.includes("render 2"), `kept rendering: ${log.join(", ")}`)
})
