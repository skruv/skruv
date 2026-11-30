// In its own file: warnings are given once per process, and node --test runs
// each file in its own process. (A second module instance, imported with a
// query string, would also reset them, but Node's coverage report merges both
// instances under one file and shows the module as mostly unrun.)
import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { runInNewContext } from "node:vm"
import { createState } from "../utils/state.js"

test("foreign Maps, class instances and array subclasses are still not plain", () => {
  const calls = /** @type {string[]} */ ([])
  const spy = mock.method(console, "warn", (/** @type {string} */ m) => {
    calls.push(m)
  })
  try {
    const map = runInNewContext("new Map()")
    const instance = runInNewContext("new (class Point { x = 1 })()")
    class List extends Array {}
    const list = new List()
    const state = createState({ map, instance, list })
    assert.equal(state.map, map)
    assert.equal(state.instance, instance)
    assert.equal(state.list, list)
  } finally {
    spy.mock.restore()
  }
  assert.ok(calls.some((c) => c.includes("A Map")))
  assert.ok(calls.some((c) => c.includes("A Point")))
})

test("an instance of an anonymous class is reported as a class instance", () => {
  const calls = /** @type {string[]} */ ([])
  const spy = mock.method(console, "warn", (/** @type {string} */ m) => {
    calls.push(m)
  })
  try {
    const Anonymous = (() => class {})()
    const value = new Anonymous()
    const state = createState({ value })
    assert.equal(state.value, value)
  } finally {
    spy.mock.restore()
  }
  assert.equal(calls.length, 1)
  assert.match(calls[0], /A class instance was stored in state/)
})
