// Tests for liten/ (`skruv/liten`), rendered into minidom.
import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { e, r } from "../liten/index.js"

const { div, b, input } = e

test("skruv/liten: e creates virtual elements", () => {
  assert.deepStrictEqual(e.div({ id: "a" }, "x", e.br()), {
    t: "div",
    c: ["x", { t: "br", c: [], a: false }],
    a: { id: "a" },
  })
})

test("skruv/liten: r renders, updates and removes children", () => {
  const root = document.createElement("div")
  r(div({ id: "x" }, "a", b(false, "bold")), root)
  assert.strictEqual(root.innerHTML, '<div id="x">a<b>bold</b></div>')
  r(div({ id: "y" }, "changed", b(false, "bold")), root)
  assert.strictEqual(root.innerHTML, '<div id="y">changed<b>bold</b></div>')
  // (liten keeps attributes that are left out, so the id stays the same here)
  // fewer children, with a text node last: used to throw
  r(div({ id: "y" }, "a", "b"), root)
  r(div({ id: "y" }, "a"), root)
  assert.strictEqual(root.innerHTML, '<div id="y">a</div>')
  // an element followed by text: the trailing text node is removed too
  r(div({ id: "y" }, b(false, "x"), "t"), root)
  r(div({ id: "y" }, b(false, "x")), root)
  assert.strictEqual(root.innerHTML, '<div id="y"><b>x</b></div>')
  r(div({ id: "y" }), root)
  assert.strictEqual(root.innerHTML, '<div id="y"></div>')
})

test("skruv/liten: checked: false also resets the checked property", () => {
  const root = document.createElement("div")
  r(div(false, input({ type: "checkbox", checked: true })), root)
  const box = /** @type {HTMLInputElement} */ (root.childNodes[0])
  assert.strictEqual(box.checked, true)
  r(div(false, input({ type: "checkbox", checked: false })), root)
  assert.strictEqual(box.checked, false)
  assert.strictEqual(box.getAttribute("checked"), undefined)
})
