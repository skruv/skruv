/* global FormData */
import "../utils/minidom.js"

import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

const {
  html,
  body,
  form,
  input,
  textarea,
  select,
  option,
  optgroup,
  button,
  fieldset,
} = elementFactory

/** @param {any} tree */
const renderForm = (tree) => {
  render(html(body(tree)))
  /** @type {any} */
  const el = document.documentElement.childNodes[0].childNodes[0]
  return el
}

test("FormData follows the browser's rules for which controls submit", () => {
  const f = renderForm(
    form(
      input({ type: "checkbox", name: "unchecked" }),
      input({ type: "checkbox", name: "checkedNoValue", checked: true }),
      input({ type: "radio", name: "radio", value: "r", checked: true }),
      input({ type: "text", name: "disabled", value: "x", disabled: true }),
      fieldset({ disabled: true }, input({ name: "inFieldset", value: "y" })),
      input({ type: "submit", name: "submit", value: "go" }),
      input({ type: "reset", name: "reset" }),
      button({ name: "button", value: "b" }, "B"),
      input({ type: "text", name: "", value: "noName" }),
      textarea({ name: "ta" }, "default text"),
      select(
        { name: "multi", multiple: true },
        option({ selected: true }, "a"),
        optgroup(option({ selected: true }, "b")),
        option({ selected: true, disabled: true }, "c"),
      ),
      select(
        { name: "single" },
        option({ value: "1" }),
        option({ value: "2" }),
      ),
    ),
  )
  assert.deepStrictEqual(
    [...new FormData(f).entries()],
    [
      ["checkedNoValue", "on"],
      ["radio", "r"],
      ["ta", "default text"],
      ["multi", "a"],
      ["multi", "b"],
      ["single", "1"],
    ],
  )
})

test("FormData reads the live checked/selected/value state", () => {
  const f = renderForm(
    form(
      input({ type: "checkbox", name: "cb" }),
      input({ type: "text", name: "tx" }),
      textarea({ name: "ta" }, "default"),
      select({ name: "sel" }, option("a"), option("b")),
    ),
  )
  const [cb, tx, ta, sel] = f.childNodes
  cb.checked = true
  tx.value = "typed"
  ta.value = "edited"
  sel.childNodes[1].selected = true
  assert.deepStrictEqual(
    [...new FormData(f).entries()],
    [
      ["cb", "on"],
      ["tx", "typed"],
      ["ta", "edited"],
      ["sel", "b"],
    ],
  )
})

test("reset() restores textarea text content and the select default", () => {
  const f = renderForm(
    form(
      textarea({ name: "ta" }, "default text"),
      select({ name: "sel" }, option("a"), option("b")),
      select({ name: "multi", multiple: true }, option("a"), option("b")),
    ),
  )
  const [ta, sel, multi] = f.childNodes
  ta.value = "typed"
  sel.childNodes[1].selected = true
  multi.childNodes[1].selected = true
  f.reset()
  assert.strictEqual(ta.value, "default text")
  assert.deepStrictEqual(
    sel.childNodes.map((/** @type {any} */ o) => o.selected),
    [true, false],
  )
  assert.deepStrictEqual(
    multi.childNodes.map((/** @type {any} */ o) => o.selected),
    [false, false],
  )
})
