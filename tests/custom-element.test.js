import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const {
  html,
  body,
  "test-elem": testElem,
  "test-elem2": testElem2,
  "test-elem3": testElem3,
} = elementFactory

test("render custom elements, without type errors", async () => {
  render(
    html(
      body(
        testElem(
          {
            "data-testattribute": "test",
          },
          testElem2("test"),
          testElem3(),
        ),
      ),
    ),
  )
  assert.strictEqual(
    document.documentElement.innerHTML,
    '<!DOCTYPE html><html><body><test-elem data-testattribute="test"><test-elem2>test</test-elem2><test-elem3></test-elem3></test-elem></body></html>',
  )
})
