import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const { div, ol, li } = elementFactory

test("skruvKeyForce re-renders a keyed node whose key is unchanged", () => {
  const keys = [{ id: "a" }, { id: "b" }]
  let v = "A"
  let force = false
  const makeTree = () =>
    div(
      ol(
        li({ skruvKey: keys[0], ...(force ? { skruvKeyForce: true } : {}) }, v),
        li({ skruvKey: keys[1] }, "b"),
      ),
    )
  render(makeTree())
  const olEl = document.documentElement.childNodes[0]
  assert.strictEqual(olEl.childNodes[0].textContent, "A")
  v = "B"
  render(makeTree()) // key unchanged, no force → skip: content stays stale
  assert.strictEqual(olEl.childNodes[0].textContent, "A")
  const liBefore = olEl.childNodes[0]
  force = true
  render(makeTree()) // skruvKeyForce → patched in place
  assert.strictEqual(olEl.childNodes[0].textContent, "B")
  assert.strictEqual(olEl.childNodes[0], liBefore)
  assert.strictEqual(olEl.childNodes[1].textContent, "b")
})
