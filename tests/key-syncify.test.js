import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"

const { html, head, body, ol, li } = elementFactory
/**
 * @param {any} root
 * @param {string} name
 * @returns {any[]}
 */
const findAll = (root, name) => {
  const out = []
  for (const c of root.childNodes) {
    if (c.nodeName === name) {
      out.push(c)
    }
    out.push(...findAll(c, name))
  }
  return out
}

test("syncify keeps stable skruvKey objects by reference so keyed nodes are reused across yields", async () => {
  const keys = [{ id: "a" }, { id: "b" }]
  const state = createState({ values: ["a", "b"] })
  const app = html(
    head(),
    body(
      ol(async function* () {
        for await (const s of state) {
          yield s.values.map((_v, i) => li({ skruvKey: keys[i] }, keys[i].id))
        }
      }),
    ),
  )
  const dom = syncify(app)
  await hydrationPromise
  await wait(10)
  render(dom)
  await wait(10)
  const lisBefore = findAll(document.documentElement, "li")
  assert.strictEqual(lisBefore.length, 2)

  // Change a rendered field (which is also a key field) and poke the state
  // so the generator yields again.
  keys[0].id = "A"
  state.values[0] = "A"
  await wait(20)

  const lisAfter = findAll(document.documentElement, "li")
  assert.strictEqual(lisAfter.length, 2)
  // The keyed items must be the same DOM nodes, patched in place (not recreated)
  assert.strictEqual(lisAfter[0], lisBefore[0])
  assert.strictEqual(lisAfter[0].textContent, "A")
  assert.strictEqual(lisAfter[1], lisBefore[1])
  assert.strictEqual(lisAfter[1].textContent, "b")
})
