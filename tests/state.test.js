import assert from "node:assert/strict"
import { mock, test } from "node:test"
import { runInNewContext } from "node:vm"
import { createState, setState, shallow } from "../utils/state.js"
import "../utils/minidom.js"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated from "./isolated.js"

isolated("state", () => {
  const tick = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms))

  /** Resolve with the iterator's next value, or "TIMEOUT" if it never wakes. */
  const nextOrTimeout = async (
    /** @type {AsyncIterator<unknown>} */ it,
    ms = 100,
  ) =>
    Promise.race([
      it.next().then((r) => r.value),
      tick(ms).then(() => "TIMEOUT"),
    ])

  test("getGenerator does not repeat an unchanged primitive when another key changes", async () => {
    const s = createState({ filter: "all", x: 0 })
    const it = s.getGenerator("filter")[Symbol.asyncIterator]()
    assert.equal((await it.next()).value, "all")
    s.x++
    assert.equal(await nextOrTimeout(it), "TIMEOUT")
    s.filter = "done"
    assert.equal(await nextOrTimeout(it), "done")
    await it.return?.()
  })

  test("getGenerator yields an object value again when it changes inside", async () => {
    const s = createState({ todos: [1], x: 0 })
    const it = s.getGenerator("todos")[Symbol.asyncIterator]()
    const first = (await it.next()).value
    s.todos.push(2)
    const next = await nextOrTimeout(it)
    assert.equal(next, first) // same proxy, new contents
    assert.deepEqual(/** @type {any} */ (next).toJSON, [1, 2])
    await it.return?.()
  })

  test("getGenerator: return() ends a next() that is skipping unchanged values", async () => {
    const s = createState({ a: 0, b: 0 })
    const it = s.getGenerator("a")[Symbol.asyncIterator]()
    await it.next()
    const pending = it.next()
    s.b++ // wakes the parent level, but a is unchanged
    await tick()
    await it.return?.()
    assert.deepEqual(await pending, { done: true, value: undefined })
  })

  test("no lost update when a change lands between two next() calls", async () => {
    const s = createState({ count: 0 })
    const it = s.getGenerator("count")[Symbol.asyncIterator]()
    assert.equal((await it.next()).value, 0)
    s.count = 5 // consumer is "busy" and not awaiting next() right now
    assert.equal(await nextOrTimeout(it), 5)
  })

  test("no lost update while the consumer awaits inside its loop body", async () => {
    const s = createState({ count: 0 })
    /** @type {number[]} */
    const seen = []
    const done = (async () => {
      for await (const v of s.getGenerator("count")) {
        seen.push(v)
        await tick(20) // async render
        if (v === 3) break
      }
    })()
    await tick(5)
    s.count = 1
    await tick(2)
    s.count = 2
    await tick(2)
    s.count = 3
    await Promise.race([done, tick(500)])
    assert.equal(seen.at(-1), 3) // ended on the latest value, never stuck on stale state
  })

  test("a waiting consumer is woken by a change", async () => {
    const s = createState({ count: 0 })
    const it = s.getGenerator("count")[Symbol.asyncIterator]()
    await it.next()
    const p = nextOrTimeout(it)
    s.count = 1
    assert.equal(await p, 1)
  })

  test("a synchronous burst of changes is delivered as one latest state", async () => {
    const s = createState({ count: 0 })
    const it = s.getGenerator("count")[Symbol.asyncIterator]()
    await it.next()
    const p = nextOrTimeout(it)
    s.count = 1
    s.count = 2
    s.count = 3
    assert.equal(await p, 3)
    assert.equal(await nextOrTimeout(it, 30), "TIMEOUT") // nothing pending afterwards
  })

  test("deep changes wake generators on every ancestor", async () => {
    const s = createState({ o: { a: { b: 1 } } })
    const root = s[Symbol.asyncIterator]()
    const mid = s.o[Symbol.asyncIterator]()
    await root.next()
    await mid.next()
    const pr = nextOrTimeout(root)
    const pm = nextOrTimeout(mid)
    s.o.a.b = 2
    assert.notEqual(await pr, "TIMEOUT")
    assert.notEqual(await pm, "TIMEOUT")
  })

  test("reverse keeps every element intact and preserves identity", () => {
    const s = createState({ list: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    const [a, b, c] = s.list
    s.list.reverse()
    assert.deepEqual(JSON.parse(JSON.stringify(s.list)), [
      { id: 3 },
      { id: 2 },
      { id: 1 },
    ])
    assert.ok(s.list[0] === c && s.list[1] === b && s.list[2] === a)
  })

  test("sort keeps every element intact and preserves identity", () => {
    const s = createState({ list: [{ id: 3 }, { id: 1 }, { id: 2 }] })
    const [three, one, two] = s.list
    s.list.sort((x, y) => x.id - y.id)
    assert.deepEqual(JSON.parse(JSON.stringify(s.list)), [
      { id: 1 },
      { id: 2 },
      { id: 3 },
    ])
    assert.ok(s.list[0] === one && s.list[1] === two && s.list[2] === three)
  })

  test("splice, shift, unshift and push still behave", () => {
    const s = createState({ list: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    const json = () => JSON.parse(JSON.stringify(s.list))
    s.list.splice(0, 1)
    assert.deepEqual(json(), [{ id: 2 }, { id: 3 }])
    s.list.unshift({ id: 0 })
    assert.deepEqual(json(), [{ id: 0 }, { id: 2 }, { id: 3 }])
    s.list.push({ id: 4 })
    assert.deepEqual(json(), [{ id: 0 }, { id: 2 }, { id: 3 }, { id: 4 }])
    s.list.shift()
    assert.deepEqual(json(), [{ id: 2 }, { id: 3 }, { id: 4 }])
    s.list.splice(1, 1, { id: 9 }, { id: 8 })
    assert.deepEqual(json(), [{ id: 2 }, { id: 9 }, { id: 8 }, { id: 4 }])
  })

  test("reordered array notifies and elements still bubble to the array", async () => {
    const s = createState({ list: [{ id: 2 }, { id: 1 }] })
    const it = s.list[Symbol.asyncIterator]()
    await it.next()
    const p1 = nextOrTimeout(it)
    s.list.sort((x, y) => x.id - y.id)
    assert.notEqual(await p1, "TIMEOUT")
    const p2 = nextOrTimeout(it)
    s.list[0].id = 42 // moved element must still notify its (same) container
    assert.notEqual(await p2, "TIMEOUT")
  })

  test("assigning a same-shaped object merges in place and keeps identity", () => {
    /** @type {{ o: { a: number, b?: number } }} */
    const initial = { o: { a: 1, b: 2 } }
    const s = createState(initial)
    const before = s.o
    setState(s, "o", { a: 10 })
    assert.ok(s.o === before)
    assert.deepEqual(JSON.parse(JSON.stringify(s.o)), { a: 10 })
  })

  test("assigning a proxy from another container copies, it does not alias", () => {
    const s = createState({ a: { x: 1 }, b: { x: 2 }, list: [{ x: 3 }] })
    s.a = s.b
    assert.ok(s.a !== s.b)
    s.a.x = 99
    assert.equal(s.b.x, 2)
    s.list.push(s.b)
    assert.ok(s.list[1] !== s.b)
    s.list[1].x = 7
    assert.equal(s.b.x, 2)
  })

  test("array elements have reference semantics, object keys have value semantics", () => {
    const s = createState({ list: [{ id: 1 }, { id: 2 }], o: { x: { n: 1 } } })
    // a raw object assigned to an array slot becomes a new element...
    const first = s.list[0]
    setState(s.list, 0, { id: 10 })
    assert.ok(s.list[0] !== first)
    assert.equal(first.id, 1) // ...and the displaced element is untouched
    // an element moved within its array is the same object
    s.list[1] = s.list[0]
    assert.ok(s.list[1] === s.list[0])
    // an object key keeps its object and merges new data into it
    const x = s.o.x
    setState(s.o, "x", { n: 2 })
    assert.ok(s.o.x === x)
    assert.equal(x.n, 2)
  })

  test("setState assigns like plain assignment and notifies", async () => {
    const s = createState({ o: { a: 1 }, list: [{ id: 1 }], n: 1 })
    const it = s[Symbol.asyncIterator]()
    await it.next()
    const p = nextOrTimeout(it)
    const o = s.o
    setState(s, "o", { a: 2 })
    assert.notEqual(await p, "TIMEOUT")
    assert.ok(s.o === o) // same merge-in-place semantics as `s.o = {...}`
    assert.equal(s.o.a, 2)
    setState(s.list, 0, { id: 7 })
    assert.equal(s.list[0].id, 7)
    setState(s, "n", 5)
    assert.equal(s.n, 5)
  })

  test("return() settles a parked next() and ends the iterator", async () => {
    const s = createState({ n: 0 })
    const it = s[Symbol.asyncIterator]()
    await it.next()
    const parked = it.next()
    assert.deepEqual(await it.return?.(), { done: true, value: undefined })
    assert.equal((await parked).done, true) // did not wait for a change
    assert.equal((await it.next()).done, true) // stays closed
    s.n = 1 // a change after close is harmless
    assert.equal((await it.next()).done, true)
  })

  test("return() works on getGenerator iterators and with several parked next() calls", async () => {
    const s = createState({ n: 0 })
    const it = s.getGenerator("n")[Symbol.asyncIterator]()
    await it.next()
    const a = it.next()
    const b = it.next()
    await it.return?.()
    assert.equal((await a).done, true)
    assert.equal((await b).done, true)
  })

  test("return() without a parked next() is fine, and does not affect other iterators", async () => {
    const s = createState({ n: 0 })
    const closed = s[Symbol.asyncIterator]()
    const open = s[Symbol.asyncIterator]()
    await closed.next()
    await open.next()
    await closed.return?.()
    const p = nextOrTimeout(open)
    s.n = 1
    assert.notEqual(await p, "TIMEOUT") // the other iterator still wakes
  })

  test("break in for await closes the iterator and later changes are harmless", async () => {
    const s = createState({ n: 0 })
    /** @type {number[]} */
    const seen = []
    const done = (async () => {
      for await (const v of s.getGenerator("n")) {
        seen.push(v)
        if (v === 1) break
      }
    })()
    await tick(5)
    s.n = 1
    await done
    s.n = 2
    s.n = 3
    assert.deepEqual(seen, [0, 1])
  })

  test("a parked iterator that is never closed still wakes on the next change", async () => {
    const s = createState({ n: 0 })
    const it = s[Symbol.asyncIterator]()
    await it.next()
    const abandoned = it.next()
    s.n = 1
    assert.equal((await abandoned).done, false) // released by the change, as before
  })

  test("known limitation: a generator parked in a plain for await ends only after the next change", async () => {
    const s = createState({ n: 0 })
    let cleaned = false
    async function* Component() {
      try {
        for await (const _ of s) yield 1
      } finally {
        cleaned = true
      }
    }
    const g = Component()
    await g.next()
    g.next()
    const ret = g.return() // "unmount": queued behind the loop's pending next()
    assert.equal(
      await Promise.race([
        ret.then(() => "settled"),
        tick(50).then(() => "pending"),
      ]),
      "pending",
    )
    s.n = 1
    await ret
    assert.equal(cleaned, true)
  })

  test("toJSON is a detached, fully plain snapshot (no proxies, Dates kept as Dates)", () => {
    const s = createState({
      o: { a: 1, deep: { b: [1, { c: 2 }] } },
      list: [{ id: 1 }],
      when: new Date(0),
    })
    const snap = s.toJSON
    // structuredClone throws on Proxy objects, so this proves nothing in the snapshot is one
    const cloned = structuredClone(snap)
    assert.deepEqual(
      JSON.parse(JSON.stringify(cloned)),
      JSON.parse(JSON.stringify(s)),
    )
    assert.ok(snap.when instanceof Date) // not Date.prototype.toJSON the function
    // detached: editing the snapshot does not touch the state
    snap.o.a = 99
    snap.list[0].id = 99
    assert.equal(s.o.a, 1)
    assert.equal(s.list[0].id, 1)
  })

  test("assigning an array to a key updates the existing array in place", () => {
    /** @type {{ list: (number | { id: number })[] }} */
    const initial = { list: [1, 2] }
    const s = createState(initial)
    const list = s.list
    setState(s, "list", [7, 8, 9])
    assert.ok(s.list === list)
    assert.deepEqual(JSON.parse(JSON.stringify(list)), [7, 8, 9])
    setState(s, "list", [5])
    assert.ok(s.list === list)
    assert.equal(list.length, 1)
    setState(s, "list", [])
    assert.ok(s.list === list)
    assert.equal(list.length, 0)
    setState(s, "list", [{ id: 1 }, { id: 2 }])
    assert.deepEqual(JSON.parse(JSON.stringify(list)), [{ id: 1 }, { id: 2 }])
  })

  test("a loop over state.list stays live after the array is replaced by assignment", async () => {
    const s = createState({ list: [1] })
    const it = s.list[Symbol.asyncIterator]()
    await it.next()
    const p1 = nextOrTimeout(it)
    setState(s, "list", [1, 2, 3]) // e.g. assigning fetched data
    assert.notEqual(await p1, "TIMEOUT")
    const p2 = nextOrTimeout(it)
    s.list.push(4) // and later mutations are still seen
    assert.notEqual(await p2, "TIMEOUT")
  })

  test("state.list = state.list.filter(...) keeps the array and the surviving elements", () => {
    const s = createState({ list: [{ id: 1 }, { id: 2 }, { id: 3 }] })
    const list = s.list
    const [a, , c] = s.list
    setState(
      s,
      "list",
      s.list.filter((x) => x.id !== 2),
    )
    assert.ok(s.list === list)
    assert.ok(s.list[0] === a && s.list[1] === c)
    assert.deepEqual(JSON.parse(JSON.stringify(s.list)), [{ id: 1 }, { id: 3 }])
  })

  test("assigning an array from another container copies its elements", () => {
    const s = createState({ a: [{ x: 1 }], b: [{ x: 2 }] })
    const b = s.b
    s.b = s.a
    assert.ok(s.b === b) // b updated in place...
    assert.ok(s.b !== s.a) // ...but not aliased to a
    assert.ok(s.b[0] !== s.a[0])
    s.b[0].x = 9
    assert.equal(s.a[0].x, 1)
  })

  test("known limitation: a type change (array -> null -> array) detaches loops on the old array", async () => {
    /** @type {{ list: number[] | null }} */
    const initial = { list: [1] }
    const s = createState(initial)
    const it = /** @type {NonNullable<typeof s.list>} */ (s.list)[
      Symbol.asyncIterator
    ]()
    await it.next()
    const calls = warningsFrom(() => {
      setState(s, "list", null)
      setState(s, "list", [1, 2])
    })
    assert.equal(await nextOrTimeout(it, 50), "TIMEOUT") // iterate the parent (or use getGenerator) when a value can change type
    // ...but it is reported, once
    assert.equal(calls.length, 1)
    assert.match(calls[0] ?? "", /state\.list changed from an array to null/)
  })

  test("the type-change warning is only given when the replaced value is iterated", async () => {
    /** @type {{ sel: { id: number } | null, merged: { a: number }, deep: { inner: { n: number } } | number, gen: number[] | string, done: number[] | null }} */
    const initial = {
      sel: { id: 1 },
      merged: { a: 1 },
      deep: { inner: { n: 1 } },
      gen: [1],
      done: [1],
    }
    const s = createState(initial)
    // Iterated: a value inside the replaced object
    const deep = /** @type {Exclude<typeof s.deep, number>} */ (s.deep)
    const inner = deep.inner[Symbol.asyncIterator]()
    await inner.next()
    // Iterated, then the loop ended
    const done = /** @type {NonNullable<typeof s.done>} */ (s.done)[
      Symbol.asyncIterator
    ]()
    await done.next()
    await done.return?.()
    // Subscribed through the parent: keeps working, no warning needed
    const gen = s.getGenerator("gen")[Symbol.asyncIterator]()
    await gen.next()
    // Iterated, but updated in place (same type)
    const merged = s.merged[Symbol.asyncIterator]()
    await merged.next()

    const calls = warningsFrom(() => {
      setState(s, "sel", null) // nobody iterates it
      setState(s, "merged", { a: 2 })
      setState(s, "done", null)
      setState(s, "gen", "text")
      setState(s, "deep", 0)
    })
    assert.equal(calls.length, 1)
    assert.match(
      calls[0] ?? "",
      /state\.deep changed from an object to a number/,
    )
    assert.deepEqual(await gen.next(), { done: false, value: "text" })
    assert.deepEqual((await merged.next()).value?.toJSON, { a: 2 })
  })

  /** Run `fn` and return the console.warn messages it produced. */
  const warningsFrom = (/** @type {() => void} */ fn) => {
    const calls = /** @type {string[]} */ ([])
    const spy = mock.method(
      console,
      "warn",
      (/** @type {string[]} */ ...args) => {
        calls.push(args.join(" "))
      },
    )
    try {
      fn()
    } finally {
      spy.mock.restore()
    }
    return calls
  }

  test("warns once when a Map or Set is stored, and still stores it", () => {
    const map = new Map()
    const calls = warningsFrom(() => {
      const s = createState({ m: map, deep: { s: new Set() } })
      s.m = map // same value again
      s.deep.s = new Set() // another Set
      assert.ok(s.m === map)
    })
    assert.equal(calls.filter((c) => c.includes("A Map")).length, 1)
    assert.equal(calls.filter((c) => c.includes("A Set")).length, 1)
    assert.match(calls[0], /\[skruv\/state\]/)
  })

  test("warns for user-defined classes and null-prototype objects, not for native values", () => {
    class Counter {
      n = 0
    }
    const dict = Object.create(null)
    const calls = warningsFrom(() => {
      createState({ c: new Counter(), dict })
    })
    assert.ok(calls.some((c) => c.includes("A Counter")))
    assert.ok(calls.some((c) => c.includes("null-prototype object")))

    const quiet = warningsFrom(() => {
      createState({
        d: new Date(),
        r: /x/,
        n: null,
        u: undefined,
        f: () => 1,
        p: Promise.resolve(),
        t: "x",
        k: 1,
        o: { a: [1, { b: 2 }] },
      })
    })
    assert.deepEqual(quiet, [])
  })

  test("stored raw values are not modified", () => {
    class Box {
      v = 1
    }
    const box = new Box()
    const when = new Date(0)
    warningsFrom(() => createState({ box, when }))
    assert.deepEqual(Object.getOwnPropertyNames(box), ["v"])
    assert.deepEqual(Object.getOwnPropertyNames(when), [])
  })

  test("warns once per reserved key, at any depth and on later assignment", () => {
    const calls = warningsFrom(() => {
      /** @type {{ toJSON: number, o: { getGenerator: number, fine?: number } }} */
      const initial = { toJSON: 1, o: { getGenerator: 2 } }
      const s = createState(initial)
      // @ts-expect-error: a reserved key reads as the built-in member; writing it is what this tests
      s.toJSON = 3
      // @ts-expect-error: as above
      s.o.getGenerator = 4
      s.o.fine = 5
    })
    assert.equal(calls.filter((c) => c.includes('"toJSON"')).length, 1)
    assert.equal(calls.filter((c) => c.includes('"getGenerator"')).length, 1)
    assert.equal(calls.length, 2)
  })

  test("a user value under _skruv_parent is ordinary data, not a re-parenting", () => {
    /** @type {{ o: { a: number, _skruv_parent?: string } }} */
    const initial = { o: { a: 1 } }
    const s = createState(initial)
    s.o._skruv_parent = "mine"
    assert.equal(s.o._skruv_parent, "mine")
  })

  test("toJSON snapshots and JSON.stringify work for objects and arrays", () => {
    const s = createState({ o: { a: [1, { b: 2 }] } })
    assert.deepEqual(JSON.parse(JSON.stringify(s)), { o: { a: [1, { b: 2 }] } })
    assert.ok(Array.isArray(s.o.a.toJSON))
  })
})

isolated("state-semantics", () => {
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
})

isolated("state_array", () => {
  const { body, div, html } = elementFactory

  test("an array as the root state is reactive and keeps item identity", async () => {
    const state = createState(
      /** @type {({ n: number } | number)[]} */ ([{ n: 1 }, 2]),
    )
    assert.ok(Array.isArray(state))
    assert.deepEqual(state.toJSON, [{ n: 1 }, 2])
    assert.equal(JSON.stringify(state), '[{"n":1},2]')
    const it = state[Symbol.asyncIterator]()
    assert.equal((await it.next()).value.length, 2)
    const first = state[0]
    state.push({ n: 3 })
    state.reverse()
    assert.equal((await it.next()).value.length, 3)
    const moved = /** @type {{ n: number }} */ (state[2])
    assert.equal(moved, first) // moved, not copied
    moved.n = 9 // a nested change wakes the root
    assert.deepEqual((await it.next()).value.toJSON, [{ n: 3 }, 2, { n: 9 }])
    await it.return?.()
  })

  test("update on array push", async () => {
    /** @type {{ arr?: string[], newValue?: URL }} */
    const initial = { arr: ["test", "test2"] }
    const sub = createState(initial)
    render(
      syncify(
        html(
          body(async function* () {
            for await (const state of sub) {
              yield state.arr?.map((a) => div(a))
            }
          }),
        ),
      ),
    )
    // First render should not wait for async stuff
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body></body></html>",
    )
    // Wait for async stuff
    await hydrationPromise
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>test</div><div>test2</div></body></html>",
    )
    sub.arr?.push("test3")
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>test</div><div>test2</div><div>test3</div></body></html>",
    )
    setState(sub, "arr", ["test4"])
    await wait(1)
    let i = 0
    ;(async () => {
      for await (const value of /** @type {NonNullable<typeof sub.arr>} */ (
        sub.arr
      ).getGenerator(0)) {
        if (i === 0) {
          assert.strictEqual(value, "test4")
        }
        setState(sub, "arr", ["test5"])
        if (i === 1) {
          assert.strictEqual(value, "test5")
          break
        }
        i++
      }
    })()
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>test4</div></body></html>",
    )
    assert.deepEqual(sub.toJSON, { arr: ["test4"] })
    delete sub.arr
    assert.deepEqual(sub.toJSON, {})
    setState(sub, "newValue", new URL("https://skruv.io"))
    i = 0
    ;(async () => {
      for await (const value of sub.getGenerator("newValue")) {
        if (i === 0) {
          assert.strictEqual(value?.href, "https://skruv.io/")
        }
        if (value) {
          value.pathname = "/test"
        }
        if (i === 1) {
          assert.strictEqual(value?.href, "https://skruv.io/test")
          break
        }
        i++
      }
    })()
  })
})

isolated("state_object", () => {
  const { body, div, html } = elementFactory

  test("update on object modify", async () => {
    /** @type {{obj: Record<string, string>, obj2?: Record<string, string>}} */
    const state = { obj: {} }
    const sub = createState(state)
    render(
      syncify(
        html(
          body(async function* () {
            for await (const state of sub) {
              yield Object.keys(state.obj).map((key) => div(state.obj[key]))
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    sub.obj.test = "testvalue"
    sub.obj.test2 = "testvalue2"
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>testvalue</div><div>testvalue2</div></body></html>",
    )
    setState(sub, "obj", { test3: "testvalue3" })
    setState(sub, "obj2", { test3: "testvalue3" })
    assert.deepEqual(sub.toJSON, {
      obj: { test3: "testvalue3" },
      obj2: { test3: "testvalue3" },
    })

    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>testvalue3</div></body></html>",
    )
  })
})

// Values made in another realm (an iframe, a worker's structured clone, or the
// SSR utilities' vm context, where fetch() results come from the server's
// realm) have that realm's Object/Array prototypes.
isolated("state-other-realms", () => {
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0))
  /**
   * Wakes of a `for await` loop over `state` while `change` runs.
   * @param {object} state
   * @param {() => void} change
   */
  const wakesDuring = async (state, change) => {
    let wakes = 0
    ;(async () => {
      for await (const _ of /** @type {AsyncIterable<unknown>} */ (state)) {
        wakes++
      }
    })()
    await tick()
    change()
    await tick()
    return wakes
  }

  test("plain objects and arrays from another realm are reactive", async () => {
    const foreign = /** @type {{ items: { name: string }[] }} */ (
      runInNewContext('({ items: [{ name: "a" }] })')
    )
    assert.notEqual(foreign.constructor, Object) // really from another realm
    const state = createState({ data: foreign })
    assert.equal(
      await wakesDuring(state, () => state.data.items.push({ name: "b" })),
      2,
    )
    assert.equal(
      await wakesDuring(state, () => {
        const first = state.data.items[0]
        assert.ok(first)
        first.name = "c"
      }),
      2,
    )
    assert.deepEqual(state.toJSON, {
      data: { items: [{ name: "c" }, { name: "b" }] },
    })
  })

  test("a foreign array assigned to an array key merges in place", async () => {
    const state = createState({ list: [1, 2, 3] })
    const list = state.list
    setState(state, "list", runInNewContext("[4, 5]"))
    assert.equal(state.list, list)
    assert.deepEqual(state.toJSON, { list: [4, 5] })
  })

  test("state holds copies, not references, of other state objects", () => {
    const state = createState({
      todos: [{ id: 1, text: "a" }],
      editing: /** @type {{ id: number, text: string } | null} */ (null),
      draft: { id: 0, text: "" },
      done: /** @type {{ id: number, text: string }[]} */ ([]),
    })
    const [todo] = state.todos
    // to a key: a new copy
    setState(state, "editing", todo)
    assert.notEqual(state.editing, todo)
    assert.deepEqual(state.editing?.toJSON, { id: 1, text: "a" })
    // to a key that holds an object: its fields are copied into it
    const draft = state.draft
    setState(state, "draft", todo)
    assert.equal(state.draft, draft)
    state.draft.text = "edited"
    assert.equal(todo.text, "a")
    Object.assign(todo, state.draft.toJSON)
    assert.equal(todo.text, "edited")
    // into another array: a copy
    state.done.push(todo)
    assert.notEqual(state.done[0], todo)
  })

  test("shallow wakes only for a level's own keys", async () => {
    const state = createState({
      todos: [
        { text: "a", done: false },
        { text: "b", done: false },
      ],
      o: /** @type {{ x: number, y?: { z: number } }} */ ({ x: 1 }),
    })
    /**
     * Whether the subscription yields within 50 ms. One next() stays pending
     * across checks, as in a for await loop.
     * @param {AsyncIterable<unknown>} iterable
     */
    const watch = (iterable) => {
      const it = iterable[Symbol.asyncIterator]()
      /** @type {Promise<unknown> | null} */
      let pending = null
      const woke = async () => {
        pending ??= it.next()
        const timeout = new Promise((r) => setTimeout(() => r("TIMEOUT"), 50))
        if ((await Promise.race([pending, timeout])) === "TIMEOUT") return false
        pending = null
        return true
      }
      return Object.assign(woke, { close: () => it.return?.() })
    }
    const iterator = watch(shallow(state.todos))
    const objects = watch(shallow(state.o))
    // the current value first
    assert.equal(await iterator(), true)
    assert.equal(await objects(), true)
    /** @param {ReturnType<typeof watch>} w */
    const woke = (w) => w()

    // inside an item: not the array's own change
    state.todos[0].done = true
    assert.equal(await woke(iterator), false)
    // added, moved, removed: own changes; synchronous ones arrive as one
    state.todos.push({ text: "c", done: false })
    state.todos.push({ text: "d", done: false })
    assert.equal(await woke(iterator), true)
    assert.equal(await woke(iterator), false)
    state.todos.reverse()
    assert.equal(await woke(iterator), true)
    state.todos.splice(0, 1)
    assert.equal(await woke(iterator), true)
    setState(
      state,
      "todos",
      state.todos.filter((t) => t.text !== "a"),
    )
    assert.equal(await woke(iterator), true)

    // objects: a key added, removed or given another value
    state.o.x = 1
    assert.equal(await woke(objects), false)
    state.o.x = 2
    assert.equal(await woke(objects), true)
    setState(state.o, "y", { z: 1 })
    assert.equal(await woke(objects), true)
    // inside the object at a key, or an object merged into it
    if (state.o.y) state.o.y.z = 2
    setState(state.o, "y", { z: 3 })
    assert.equal(await woke(objects), false)
    delete state.o.y
    assert.equal(await woke(objects), true)

    await iterator.close()
    await objects.close()
    assert.throws(() => shallow({}), /shallow needs a createState object/)
  })
})

isolated("state-take-current", () => {
  const takeCurrent = Symbol.for("skruv.takeCurrent")
  /**
   * @param {AsyncIterable<unknown>} iterable
   * @returns {AsyncIterator<unknown> & { [takeCurrent]: () => { value: unknown } | undefined }}
   */
  const open = (iterable) =>
    /** @type {any} */ (iterable[Symbol.asyncIterator]())

  test("takeCurrent gives the value next() would give at once, once, and nothing once closed", async () => {
    const state = createState({ n: 1 })
    const iterator = open(state)
    assert.equal(/** @type {any} */ (iterator[takeCurrent]())?.value.n, 1)
    // Taken: the value counts as given, so there is nothing new to take
    assert.equal(iterator[takeCurrent](), undefined)
    // and next() waits for a change
    const next = iterator.next()
    state.n = 2
    assert.equal(/** @type {any} */ (await next).value.n, 2)
    state.n = 3
    await wait(0)
    assert.equal(/** @type {any} */ (iterator[takeCurrent]())?.value.n, 3)
    await iterator.return?.()
    state.n = 4
    assert.equal(iterator[takeCurrent](), undefined)
  })

  test("getGenerator: takeCurrent gives the first value, and repeats of a primitive are not taken", async () => {
    const state = createState({ title: "a", other: 0 })
    const iterator = open(state.getGenerator("title"))
    assert.deepEqual(iterator[takeCurrent](), { value: "a" })
    // Another key changed: the parent level woke, but the title is the same
    state.other = 1
    assert.equal(iterator[takeCurrent](), undefined)
    state.title = "b"
    assert.deepEqual(iterator[takeCurrent](), { value: "b" })
    // shallow subscriptions have it too
    const shallowIterator = open(shallow(state))
    assert.ok(shallowIterator[takeCurrent]())
    await iterator.return?.()
    await shallowIterator.return?.()
  })
})
