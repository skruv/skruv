import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { css, cssTextGenerator } from "../utils/css.js"

test("scoped css", async () => {
  const style1 = css`:scope { color: pink; } .foo, div + div { color: black; }`
  const style11 = css`:scope { color: pink; } .foo, div + div { color: black; }`
  const style2 = css`.bar { color: ${"white"}; }`
  const cssGen = cssTextGenerator()

  // Same stylesheet, same class; class names are a hash of the text
  assert.strictEqual(style1, style11)
  assert.notStrictEqual(style1, style2)
  assert.match(style1, /^skruv-css-scope--?\d+$/)

  const scoped1 = `@scope (.${style1}) {:scope { color: pink; } .foo, div + div { color: black; }}`
  const scoped2 = `@scope (.${style2}) {.bar { color: white; }}`
  assert.strictEqual((await cssGen.next()).value, scoped1 + scoped2)

  // A new stylesheet wakes the generator; a duplicate adds nothing
  const style3 = css`@media (min-width: 1200px) { .test { color: red; } }`
  css`.bar { color: white; }`
  assert.strictEqual(
    (await cssGen.next()).value,
    `${scoped1}${scoped2}@scope (.${style3}) {@media (min-width: 1200px) { .test { color: red; } }}`,
  )
})
