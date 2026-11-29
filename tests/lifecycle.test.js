import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"

const { html, body, div, p } = elementFactory
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

test("a component replaced by another element with the same tag stops and cleans up", async () => {
  const state = createState({ show: true, n: 0 })
  /** @type {string[]} */
  const log = []
  const counter = async function* () {
    try {
      for await (const s of state) {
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
            // both branches are a div, so the same DOM element is reused
            yield s.show ? div(counter) : div("gone")
          }
        }),
      ),
    ),
  )
  await hydrationPromise
  await tick()
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><div><p>n=0</p></div></body></html>",
  )
  state.show = false
  await tick()
  state.n = 1 // the old counter wakes up: it must not overwrite "gone"
  await tick()
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><div>gone</div></body></html>",
  )
  assert.deepStrictEqual(log, ["cleanup"])
})
