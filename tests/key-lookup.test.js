import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const { div, ol, li, h2 } = elementFactory

test("rendering unkeyed children never calls WeakMap.get with undefined", () => {
  const origGet = WeakMap.prototype.get
  let undefGets = 0
  /**
   * @param {any} k
   */
  // eslint-disable-next-line no-extend-native
  WeakMap.prototype.get = function (k) {
    if (k === undefined) {
      undefGets++
    }
    return origGet.call(this, k)
  }
  try {
    const tree = div(h2("heading"), ol(li("a"), li("b")), "trailing text")
    render(tree)
    render(tree) // patch pass runs the child loop again
    assert.strictEqual(document.documentElement.childNodes.length, 3)
    assert.strictEqual(
      document.documentElement.childNodes[1].childNodes.length,
      2,
    )
  } finally {
    // eslint-disable-next-line no-extend-native
    WeakMap.prototype.get = origGet
  }
  assert.strictEqual(undefGets, 0)
})
