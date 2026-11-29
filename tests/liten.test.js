// Runtime tests for liten/ (r() needs a real DOM, which minidom does not provide).
import assert from "node:assert"
import test from "node:test"

import { e } from "../liten/index.js"

test("skruv/liten: e creates virtual elements", () => {
  assert.deepStrictEqual(e.div({ id: "a" }, "x", e.br()), {
    t: "div",
    c: ["x", { t: "br", c: [], a: false }],
    a: { id: "a" },
  })
})
