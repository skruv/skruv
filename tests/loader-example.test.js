import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import wait from "../utils/generators/waitPromise.js"

const sectionHTML = () => {
  const main = document.documentElement.childNodes[1].childNodes[0]
  return /** @type {any} */ (main.childNodes[3]).innerHTML
}

test("examples/loader: the canvas shows while loading, then the content replaces it", async () => {
  await import("../examples/loader/index.js")
  await wait(400)
  assert.match(sectionHTML(), /^<section><canvas[^>]*><\/canvas><\/section>$/)
  await wait(2400)
  assert.strictEqual(
    sectionHTML(),
    "<section><p>Content loaded (load 1).</p></section>",
  )
  // "Load again" starts a new load, so the loader shows again
  const main = document.documentElement.childNodes[1].childNodes[0]
  main.childNodes[2].dispatchEvent(new Event("click"))
  await wait(400)
  assert.match(sectionHTML(), /^<section><canvas/)
})
