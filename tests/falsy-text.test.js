import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"

const { html, body, p, span } = elementFactory

test("0 and empty strings render as text; booleans, null and undefined render nothing", () => {
  render(
    html(
      body(
        p(0),
        p(""),
        p(false),
        // @ts-expect-error: null is not a typed child, but renders nothing at runtime
        p(null),
        p(undefined),
        p(true),
        span(0, "|", ""),
      ),
    ),
  )
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>0</p><p></p><p></p><p></p><p></p><p></p><span>0|</span></body></html>",
  )
  const spanNode = document.documentElement.childNodes[0].childNodes[6]
  assert.strictEqual(spanNode.childNodes.length, 3)
  // switching between 0 and other values updates the same text node
  render(html(body(p(1))))
  render(html(body(p(0))))
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>0</p></body></html>",
  )
})

test("a state value of 0 renders through getGenerator", async () => {
  const state = createState({ count: 0 })
  render(syncify(html(body(p("Count: ", state.getGenerator("count"))))))
  await hydrationPromise
  await new Promise((resolve) => setTimeout(resolve, 1))
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>Count: 0</p></body></html>",
  )
  state.count = 2
  await new Promise((resolve) => setTimeout(resolve, 1))
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>Count: 2</p></body></html>",
  )
  state.count = 0
  await new Promise((resolve) => setTimeout(resolve, 1))
  assert.strictEqual(
    document.documentElement.innerHTML,
    "<!DOCTYPE html><html><body><p>Count: 0</p></body></html>",
  )
})
