import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { memo } from "../utils/memo.js"
import { createState, versionOf } from "../utils/state.js"
import { syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

const { body, html, li, ol, span } = elementFactory

isolated("memo", () => {
  test("versionOf counts changes at or below a state object only", () => {
    const state = createState({ todos: [{ done: false }, { done: false }] })
    const [first, second] = state.todos
    const before = [versionOf(first), versionOf(second), versionOf(state)]
    first.done = true
    assert.notStrictEqual(versionOf(first), before[0])
    assert.strictEqual(versionOf(second), before[1])
    assert.notStrictEqual(versionOf(state), before[2])
    assert.strictEqual(versionOf({}), undefined)
    assert.strictEqual(versionOf("text"), undefined)
  })

  test("a row is built again only when its item or its arguments change", () => {
    const state = createState({ todos: [{ text: "a" }, { text: "b" }] })
    /** @type {string[]} */
    const built = []
    const row = memo(
      /**
       * @param {{ text: string }} todo
       * @param {boolean} [editing]
       */
      (todo, editing = false) => {
        built.push(todo.text)
        return li({ skruvKey: todo }, editing ? "editing" : todo.text)
      },
    )
    const [a, b] = state.todos
    const first = row(a)
    assert.strictEqual(row(a), first)
    row(b)
    a.text = "A"
    assert.notStrictEqual(row(a), first)
    assert.strictEqual(row(b), row(b))
    row(b, true)
    row(b, true)
    row(b, false)
    assert.deepStrictEqual(built, ["a", "b", "A", "b", "b"])
    // Anything that is not state is built every time
    const plain = { text: "p" }
    assert.notStrictEqual(row(plain), row(plain))
  })

  test("as an array callback, the index and the array are not compared", () => {
    const state = createState({
      todos: [{ text: "a" }, { text: "b" }, { text: "c" }],
    })
    let builds = 0
    /** @type {unknown[][]} */
    const seen = []
    const row = memo(
      /**
       * @param {{ text: string }} todo
       * @param {unknown[]} args
       */
      (todo, ...args) => {
        builds++
        seen.push(args)
        return li({ skruvKey: todo }, todo.text)
      },
    )
    // a filter result is a new array each time, a state array is not
    state.todos.filter(() => true).map(row)
    state.todos.map(row)
    assert.strictEqual(builds, 3)
    state.todos[1].text = "B"
    const rows = state.todos.filter(() => true).map(row)
    assert.strictEqual(builds, 4)
    assert.strictEqual(rows.length, 3)
    // build gets the item only
    assert.ok(seen.every((args) => args.length === 0))
    // a number and an array that do not hold the item are real arguments
    const [first] = state.todos
    row(first, 1, ["x"])
    row(first, 1, ["x"])
    assert.strictEqual(builds, 6)
    assert.deepStrictEqual(seen.at(-1), [1, ["x"]])
  })

  test("toggling one row re-renders that row only, and moves keep the rows", async () => {
    const state = createState({
      todos: [
        { text: "a", done: false },
        { text: "b", done: false },
        { text: "c", done: false },
      ],
    })
    const row = memo(
      /** @param {{ text: string, done: boolean }} todo */
      (todo) =>
        li({ skruvKey: todo, class: todo.done ? "done" : "open" }, todo.text),
    )
    const list = async function* () {
      for await (const s of state) {
        yield s.todos.map((todo) => row(todo))
      }
    }
    render(syncify(html(body(ol(list)))))
    await wait(10)
    const rows = findAll(document.documentElement, "li")
    assert.deepStrictEqual(
      rows.map((r) => r.textContent),
      ["a", "b", "c"],
    )
    // Text changed behind skruv's back shows whether render diffed a row:
    // a diff would put the text from the tree back
    for (const r of rows) {
      mini(r.childNodes[0]).textContent += "!"
    }
    state.todos[1].done = true
    state.todos[1].text = "B"
    await wait(10)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => r.textContent),
      ["a!", "B", "c!"],
    )
    assert.strictEqual(rows[1].getAttribute("class"), "done")

    // A reorder moves the same elements and diffs none of them
    state.todos.reverse()
    await wait(10)
    const reversed = findAll(document.documentElement, "li")
    assert.deepStrictEqual(reversed, [...rows].reverse())
    assert.deepStrictEqual(
      reversed.map((r) => r.textContent),
      ["c!", "B", "a!"],
    )

    // Removing and adding rows still works
    state.todos.splice(1, 1)
    state.todos.push({ text: "d", done: false })
    await wait(10)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => r.textContent),
      ["c!", "a!", "d"],
    )
  })

  test("a memoized row with async parts still updates", async () => {
    const state = createState({ items: [{ n: 1 }, { n: 2 }] })
    const row = memo(
      /** @param {{ n: number }} item */
      (item) =>
        li(
          { skruvKey: item },
          span(async function* () {
            yield `${item.n}`
            await wait(5)
            yield `${item.n} later`
          }),
        ),
    )
    const list = async function* () {
      for await (const s of state) {
        yield s.items.map((item) => row(item))
      }
    }
    render(syncify(html(body(ol(list)))))
    await wait(20)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => r.textContent),
      ["1 later", "2 later"],
    )
    state.items[0].n = 10
    await wait(20)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => r.textContent),
      ["10 later", "2 later"],
    )
  })

  test("a row built from the same item by two memo calls keeps both forms", () => {
    const state = createState({ items: [{ n: 1 }] })
    const short = memo(
      /** @param {{ n: number }} item */ (item) => li(`${item.n}`),
    )
    const long = memo(
      /** @param {{ n: number }} item */ (item) => li(`number ${item.n}`),
    )
    const [item] = state.items
    assert.strictEqual(short(item).c[0], "1")
    assert.strictEqual(long(item).c[0], "number 1")
    assert.strictEqual(short(item).c[0], "1")
  })
})
