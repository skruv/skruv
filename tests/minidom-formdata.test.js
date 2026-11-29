/* global FormData */

import assert from "node:assert"
import test from "node:test"
import { Location } from "../utils/minidom.js"

const htmlNS = "http://www.w3.org/1999/xhtml"
/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test("the ssr example submit path works under minidom (FormData + form reset)", async () => {
  globalThis.location = new Location("http://127.0.0.1:8000/")
  const frontend = await import("../examples/ssr/index.js")
  await frontend.default()

  /**
   * @param {any} node
   * @param {(node: any) => void} fn
   */
  const walk = (node, fn) => {
    fn(node)
    for (const child of node.childNodes || []) {
      walk(child, fn)
    }
  }
  /** @type {{ form: any, input: any }} */
  const found = { form: null, input: null }
  walk(document.documentElement, (n) => {
    if (n.nodeName === "form") {
      found.form = n
    }
    if (n.nodeName === "input") {
      found.input = n
    }
  })
  assert.ok(found.form, "form rendered")
  assert.ok(found.input, "input rendered")

  found.input.value = "Test todo"
  found.form.dispatchEvent({ type: "submit" }) // must not throw
  await sleep(50) // let the state subscription re-render

  /** @param {any} node */
  const text = (node) => {
    if (node.nodeName === "#text") {
      return node.data
    }
    let out = ""
    for (const c of node.childNodes || []) {
      out += text(c)
    }
    return out
  }
  const ol = { n: null }
  walk(document.documentElement, (n) => {
    if (n.nodeName === "ol") {
      ol.n = n
    }
  })
  assert.ok(text(ol.n).includes("Test todo"), "new todo rendered")
  assert.strictEqual(found.input.value, "", "form reset cleared the input")
})

test("FormData reads named fields from a minidom form element", () => {
  /** @type {any} */
  const form = document.createElementNS(htmlNS, "form")
  /** @type {any} */
  const input = document.createElementNS(htmlNS, "input")
  input.setAttribute("type", "text")
  input.setAttribute("name", "todo")
  input.value = "from property" // value set as a property (what skruv does)
  form.appendChild(input)
  const input2 = document.createElementNS(htmlNS, "input")
  input2.setAttribute("type", "text")
  input2.setAttribute("name", "todo")
  input2.setAttribute("value", "from attribute") // no property: fall back to attribute
  form.appendChild(input2)

  const fd = new FormData(form)
  assert.strictEqual(fd.get("todo"), "from property")
  assert.deepStrictEqual(fd.getAll("todo"), ["from property", "from attribute"])
  assert.ok(fd.has("todo"))
  assert.strictEqual(fd.get("missing"), null)
})

test("form reset() restores controls from their attributes", () => {
  /** @type {any} */
  const form = document.createElementNS(htmlNS, "form")
  /** @type {any} */
  const input = document.createElementNS(htmlNS, "input")
  input.setAttribute("type", "text")
  input.setAttribute("name", "todo")
  form.appendChild(input)
  /** @type {any} */
  const checkbox = document.createElementNS(htmlNS, "input")
  checkbox.setAttribute("type", "checkbox")
  checkbox.setAttribute("name", "flag")
  form.appendChild(checkbox)
  // checked is a boolean attribute: present means checked, even with the value "false"
  /** @type {any} */
  const defaultChecked = document.createElementNS(htmlNS, "input")
  defaultChecked.setAttribute("type", "checkbox")
  defaultChecked.setAttribute("name", "other")
  defaultChecked.setAttribute("checked", "false")
  form.appendChild(defaultChecked)

  input.value = "dirty"
  checkbox.checked = true
  defaultChecked.checked = false
  form.reset()
  assert.strictEqual(input.value, "")
  assert.strictEqual(checkbox.checked, false)
  assert.strictEqual(defaultChecked.checked, true)
})

test("FormData delegates to the native implementation for non-minidom arguments", () => {
  // no-arg form: empty, same as native
  const empty = new FormData()
  assert.deepStrictEqual([...empty.entries()], [])
  // node's native FormData rejects non-form-element arguments;
  // the shim must pass that through rather than mask it
  // @ts-expect-error: a string is not a valid FormData argument, which is what this asserts
  assert.throws(() => new FormData("garbage"))
})
