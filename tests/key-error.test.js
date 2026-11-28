import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const { div, ol, li } = elementFactory

test("primitive skruvKey on a child throws an explanatory error (child-loop get site)", () => {
  assert.throws(
    () =>
      render(
        div(
          ol(
            // @ts-expect-error: primitive skruvKey is the point of this test
            li({ skruvKey: 42 }, "x"),
            li("y"),
          ),
        ),
      ),
    /skruvKey must be an object or array/,
  )
})

test("primitive skruvKey on the root throws an explanatory error (trailing set site)", () => {
  assert.throws(
    () =>
      render(
        // @ts-expect-error: primitive skruvKey is the point of this test
        li({ skruvKey: "str-key" }, "x"),
      ),
    /skruvKey must be an object or array/,
  )
})

test("object and array skruvKeys still render fine", () => {
  render(
    div(ol(li({ skruvKey: { id: "a" } }, "A"), li({ skruvKey: [1, 2] }, "B"))),
  )
  assert.strictEqual(
    document.documentElement.childNodes[0].childNodes.length,
    2,
  )
})
