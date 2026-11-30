// In its own file: the example module runs once per process, and node --test
// runs each file in its own process, so this gets a fresh copy (tests/ssr.test.js
// renders it too). A second copy imported with a query string would also be
// fresh, but Node's coverage report merges both copies under one file.
import "../utils/minidom.js"
import assert from "node:assert"
import { test } from "node:test"
import { Location, toText } from "../utils/minidom.js"
import { findAll } from "./isolated.js"

/** @param {number} ms */
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

test("the ssr example submit path works under minidom (FormData + form reset)", async () => {
  globalThis.location = new Location("http://127.0.0.1:8000/")
  const frontend = await import("../examples/ssr/index.js")
  await frontend.default()

  const [formEl] = findAll(document.documentElement, "form")
  const [input] = findAll(document.documentElement, "input")
  assert.ok(formEl, "form rendered")
  assert.ok(input, "input rendered")

  input.value = "Test todo"
  formEl.dispatchEvent({ type: "submit" }) // must not throw
  await sleep(50) // let the state subscription re-render

  const [ol] = findAll(document.documentElement, "ol")
  assert.ok(toText(ol).includes("Test todo"), "new todo rendered")
  assert.strictEqual(input.value, "", "form reset cleared the input")
})
