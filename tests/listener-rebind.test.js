import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const { div, button } = elementFactory

/**
 * @param {any} root
 * @param {string} name
 * @returns {any[]}
 */
const findAll = (root, name) => {
  const out = []
  for (const c of root.childNodes) {
    if (c.nodeName === name) {
      out.push(c)
    }
    out.push(...findAll(c, name))
  }
  return out
}
/** @param {string} n */
const $$ = (n) => findAll(document.documentElement, n)

test("listener rebind: same-source new capture, changed source, and removal", () => {
  let snap = 0
  let step = 1
  /** @type {any[]} */
  const fired = []
  const makeTree = () => {
    const aSnap = snap // snapshot at render time: same source, different capture
    return div(
      button({ id: "a", onclick: () => fired.push(`A:${aSnap}`) }, "A"),
      step === 1
        ? button({ id: "b", onclick: () => fired.push("B1") }, "B")
        : button({ id: "b", onclick: () => fired.push("B2") }, "B"),
      step === 1
        ? button({ id: "c", onclick: () => fired.push("C") }, "C")
        : button({ id: "c" }, "C"),
    )
  }
  render(makeTree())
  const [a1, b1, c1] = $$("button")
  snap = 1
  step = 2
  render(makeTree())
  const [a2, b2, c2] = $$("button")
  assert.strictEqual(a2, a1)
  assert.strictEqual(b2, b1)
  assert.strictEqual(c2, c1)
  // A: same source, different captured value → rebound to the new closure
  a2.dispatchEvent({ type: "click" })
  // B: different source → old listener swapped for the new one
  b2.dispatchEvent({ type: "click" })
  // C: handler removed → nothing attached
  c2.dispatchEvent({ type: "click" })
  assert.deepStrictEqual(fired, ["A:1", "B2"])
  assert.strictEqual(a2.eventListeners.click.length, 1)
  assert.strictEqual(b2.eventListeners.click.length, 1)
  assert.strictEqual(c2.eventListeners.click, undefined)
})

test("listener with unchanged identity is not duplicated", () => {
  const handler = () => {}
  const makeTree = () => div(button({ id: "a", onclick: handler }, "A"))
  render(makeTree())
  const before = $$("button")[0]
  render(makeTree())
  const after = $$("button")[0]
  assert.strictEqual(after, before)
  assert.strictEqual(after.eventListeners.click.length, 1)
})
