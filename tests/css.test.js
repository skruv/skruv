import assert from "node:assert"
import { test } from "node:test"
import { css, cssTextGenerator } from "../utils/css.js"

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test("wraps each stylesheet in @scope for its class", async () => {
  const className = css`:scope { color: red; }`
  assert.match(className, /^skruv-css-scope--?\d+$/)
  const first = await cssTextGenerator().next()
  assert.strictEqual(
    first.value,
    `@scope (.${className}) {:scope { color: red; }}`,
  )
})

test("a stylesheet added while the consumer is busy is not lost", async () => {
  const it = cssTextGenerator()
  await it.next()
  const pending = it.next()
  css`.one { color: red; }`
  await pending
  // Registered while the generator is suspended at its yield
  css`.two { color: blue; }`
  const next = await Promise.race([it.next(), sleep(50).then(() => null)])
  assert.ok(next?.value?.includes(".two"))
})

test("several consumers all receive every stylesheet", async () => {
  const latest = ["", ""]
  for (const i of [0, 1]) {
    ;(async () => {
      for await (const text of cssTextGenerator()) {
        latest[i] = text
      }
    })()
  }
  await sleep(0)
  css`.a { color: red; }`
  await sleep(0)
  css`.b { color: blue; }`
  await sleep(0)
  css`.c { color: green; }`
  await sleep(0)
  for (const text of latest) {
    assert.ok([".a", ".b", ".c"].every((s) => text.includes(s)))
  }
})
