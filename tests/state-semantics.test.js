import assert from "node:assert"
import test from "node:test"

import { createState } from "../utils/state.js"

const sleep = /** @param {number} ms */ (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms))

test("splice: array item identity follows the element — a held reference keeps its data", () => {
  const state = createState({ todos: [{ id: 1 }, { id: 2 }, { id: 3 }] })
  const held = state.todos[1]
  const third = state.todos[2]
  assert.strictEqual(held.id, 2)
  state.todos.splice(1, 1)
  assert.notStrictEqual(held, state.todos[1])
  assert.strictEqual(held.id, 2)
  assert.strictEqual(state.todos[1], third)
  assert.strictEqual(third.id, 3)
})

test("object reassignment merges (identity preserved); array reassignment updates in place", () => {
  /** @type {{ obj: { x: number, y?: number, w?: number }, arr: number[] }} */
  const state = createState({ obj: { x: 1, y: 2 }, arr: [1, 2] })
  const objBefore = state.obj
  state.obj = { x: 10, w: 30 }
  assert.strictEqual(state.obj, objBefore)
  assert.strictEqual(state.obj.x, 10)
  assert.strictEqual(state.obj.w, 30)
  assert.ok(!("y" in state.obj))
  const arrBefore = state.arr
  state.arr = [9]
  assert.strictEqual(state.arr, arrBefore)
  assert.deepStrictEqual([...state.arr], [9])
})

test("symbol keys are dropped from sub-objects", () => {
  const sym = Symbol("x")
  const state = createState({ o: { a: 1, [sym]: 99 } })
  assert.strictEqual(state.o.a, 1)
  assert.strictEqual(state.o[sym], undefined)
  assert.deepStrictEqual(Object.getOwnPropertySymbols(state.o), [])
})

test("waking: root wakes on every mutation, a sub-object only on its own subtree", async () => {
  const state = createState({ todos: [{ id: 1 }], other: { z: 0 } })
  let rootWakes = 0
  let todoWakes = 0
  const rootLoop = (async () => {
    for await (const _ of state) {
      rootWakes++
      if (rootWakes >= 3) {
        return
      }
    }
  })()
  const todoLoop = (async () => {
    for await (const _ of state.todos) {
      todoWakes++
      if (todoWakes >= 2) {
        return
      }
    }
  })()
  await sleep(30)
  assert.strictEqual(rootWakes, 1)
  assert.strictEqual(todoWakes, 1)
  state.other.z = 1 // deep mutation outside the todos subtree
  await sleep(30)
  assert.strictEqual(rootWakes, 2, "root subscription wakes on any mutation")
  assert.strictEqual(
    todoWakes,
    1,
    "sub-object subscription does not wake on sibling mutations",
  )
  state.todos.push({ id: 4 }) // mutation inside the todos subtree
  await sleep(30)
  assert.strictEqual(
    todoWakes,
    2,
    "sub-object subscription wakes on its own mutations",
  )
  assert.strictEqual(
    rootWakes,
    3,
    "root subscription also wakes (resolution propagates upward)",
  )
  await rootLoop
  await todoLoop
})
