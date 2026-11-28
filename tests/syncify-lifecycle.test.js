import assert from "node:assert"
import test from "node:test"

import { reset, syncify } from "../utils/syncify.js"

const sleep = /** @param {number} ms */ (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms))

test("syncify deep-copies the tree; the original tree is not mutated", async () => {
  const calls = { n: 0 }
  const fn = async () => {
    calls.n++
    await sleep(10)
    return "done"
  }
  const tree = { isSkruvDom: true, t: "div", c: [{ id: "x" }, fn] }
  const copy = syncify(tree)
  assert.notStrictEqual(copy, tree)
  assert.notStrictEqual(copy.c, tree.c)
  assert.notStrictEqual(copy.c[0], tree.c[0])
  assert.strictEqual(tree.c[1], fn) // original keeps the raw async function
  await sleep(50)
  assert.strictEqual(copy.c[1], "done") // result lands in the copy
  assert.strictEqual(tree.c[1], fn) // …not in the original
})

test("async sources run once: a second syncify pass reuses the cached result", async () => {
  const calls = { n: 0 }
  const fn = async () => {
    calls.n++
    await sleep(10)
    return "done"
  }
  const tree = { isSkruvDom: true, t: "div", c: [{ id: "x" }, fn] }
  syncify(tree)
  await sleep(50)
  assert.strictEqual(calls.n, 1)
  const copy2 = syncify(tree)
  assert.strictEqual(calls.n, 1) // async work not re-run
  assert.strictEqual(copy2.c[1], "done") // cached result, available immediately
})

test("reset() restores the pre-hydration state and async work runs again", async () => {
  const calls = { n: 0 }
  const fn = async () => {
    calls.n++
    await sleep(10)
    return "done"
  }
  const tree = { isSkruvDom: true, t: "div", c: [{ id: "x" }, fn] }
  syncify(tree)
  await sleep(50)
  assert.strictEqual(calls.n, 1)
  reset()
  const copy3 = syncify(tree)
  await sleep(50)
  assert.strictEqual(calls.n, 2) // re-ran after reset (fresh result cache + lifecycle)
  assert.strictEqual(copy3.c[1], "done")
})
