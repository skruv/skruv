import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import follow from "../utils/generators/follow.js"
import untilAborted from "../utils/generators/untilAborted.js"
import wait from "../utils/generators/waitPromise.js"
import { memo } from "../utils/memo.js"
import { createState, shallow, versionOf } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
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

  test("rows that update themselves: a toggle renders that row only, and the list wakes only when items move", async () => {
    const state = createState({
      todos: [
        { text: "a", done: false },
        { text: "b", done: false },
        { text: "c", done: false },
      ],
    })
    let listRuns = 0
    let rowRuns = 0
    const row = memo(
      /** @param {import("../utils/stateTypes.js").State<{ text: string, done: boolean }>} todo */
      (todo) =>
        li(
          { skruvKey: todo },
          async function* (/** @type {AbortSignal} */ signal) {
            for await (const t of untilAborted(todo, signal)) {
              rowRuns++
              yield span(`${t.done ? "done" : "open"} ${t.text}`)
            }
          },
        ),
    )
    const list = async function* () {
      for await (const todos of shallow(state.todos)) {
        listRuns++
        yield todos.map(row)
      }
    }
    render(syncify(html(body(ol(list)))))
    await wait(10)
    const rows = findAll(document.documentElement, "li")
    /** @param {unknown[]} els */
    const texts = (els) => els.map((r) => mini(r).textContent)
    assert.deepStrictEqual(texts(rows), ["open a", "open b", "open c"])
    assert.strictEqual(listRuns, 1)
    // Text changed behind skruv's back shows which rows were rendered again
    for (const r of rows) {
      mini(r.childNodes[0]?.childNodes[0]).textContent += "!"
    }
    const runs = rowRuns
    state.todos[1].done = true
    await wait(10)
    assert.deepStrictEqual(texts(rows), ["open a!", "done b", "open c!"])
    assert.strictEqual(listRuns, 1)
    assert.strictEqual(rowRuns, runs + 1)

    // A move wakes the list; the rows keep their elements and are not
    // rendered again
    state.todos.reverse()
    await wait(10)
    assert.strictEqual(listRuns, 2)
    const reversed = findAll(document.documentElement, "li")
    assert.deepStrictEqual(reversed, [...rows].reverse())
    assert.deepStrictEqual(texts(reversed), ["open c!", "done b", "open a!"])

    // A row taken out and put back starts its component again
    const [removed] = state.todos.splice(1, 1)
    await wait(10)
    assert.strictEqual(findAll(document.documentElement, "li").length, 2)
    if (removed) state.todos.push(removed)
    await wait(10)
    if (removed) removed.done = false
    await wait(10)
    assert.deepStrictEqual(texts(findAll(document.documentElement, "li")), [
      "open c!",
      "open a!",
      "open b",
    ])
  })

  test("rows built with follow update themselves, stop when removed, and report build errors", async () => {
    const state = createState({
      todos: [
        { text: "a", bad: false },
        { text: "b", bad: false },
      ],
    })
    let builds = 0
    let closed = 0
    /**
     * A subscription to `todo` that counts how often it is closed.
     * @param {object} todo
     */
    const watched = (todo) => ({
      [Symbol.asyncIterator]: () => {
        const it = /** @type {AsyncIterable<unknown>} */ (todo)[
          Symbol.asyncIterator
        ]()
        return {
          next: () => it.next(),
          return: async () => {
            closed++
            return (await it.return?.()) ?? { done: true, value: undefined }
          },
        }
      },
    })
    const row = memo(
      /** @param {import("../utils/stateTypes.js").State<{ text: string, bad: boolean }>} todo */
      (todo) =>
        li(
          {
            skruvKey: todo,
            skruvOnError: (/** @type {unknown} */ error) =>
              span(`failed: ${error instanceof Error ? error.message : error}`),
          },
          follow(
            /** @type {AsyncIterable<typeof todo>} */ (watched(todo)),
            (t) => {
              builds++
              if (t.bad) {
                throw new Error(t.text)
              }
              return span(t.text)
            },
          ),
        ),
    )
    const list = async function* () {
      for await (const todos of shallow(state.todos)) yield todos.map(row)
    }
    render(syncify(html(body(ol(list)))))
    await wait(10)
    /** @param {unknown[]} els */
    const texts = (els) => els.map((r) => mini(r).textContent)
    const rows = findAll(document.documentElement, "li")
    assert.deepStrictEqual(texts(rows), ["a", "b"])
    assert.strictEqual(builds, 2)

    const first = state.todos[0]
    if (first) first.text = "a2"
    await wait(10)
    assert.deepStrictEqual(texts(rows), ["a2", "b"])
    assert.strictEqual(builds, 3)

    state.todos.splice(0, 1)
    await wait(10)
    assert.deepStrictEqual(texts(findAll(document.documentElement, "li")), [
      "b",
    ])
    assert.strictEqual(closed, 1)

    const second = state.todos[0]
    if (second) second.bad = true
    await wait(10)
    assert.deepStrictEqual(texts(findAll(document.documentElement, "li")), [
      "failed: b",
    ])
  })

  test("with follows, a changed item keeps its row; other arguments still build it again", () => {
    const state = createState({ todos: [{ text: "a" }] })
    let builds = 0
    const row = memo(
      (/** @type {{ text: string }} */ todo, /** @type {boolean} */ open) => {
        builds++
        return li({ skruvKey: todo }, open ? "open" : "closed")
      },
      { follows: true },
    )
    const todo = state.todos[0]
    if (!todo) throw new Error("no todo")
    const first = row(todo, false)
    todo.text = "b"
    assert.strictEqual(row(todo, false), first)
    assert.strictEqual(builds, 1)
    assert.notStrictEqual(row(todo, true), first)
    assert.strictEqual(builds, 2)
  })

  test("follow can give the row's own element attributes: they are merged after its static ones", async () => {
    const state = createState({
      todos: [
        { text: "a", done: false },
        { text: "b", done: false },
      ],
    })
    const row = memo(
      /** @param {import("../utils/stateTypes.js").State<{ text: string, done: boolean }>} todo */
      (todo) =>
        li(
          { skruvKey: todo, class: "row" },
          follow(todo, (t) => [
            { class: t.done ? "row done" : "row", title: t.text },
            span(t.text),
          ]),
        ),
      { follows: true },
    )
    const list = async function* () {
      for await (const todos of shallow(state.todos)) yield todos.map(row)
    }
    render(syncify(html(body(ol(list)))))
    await wait(10)
    const rows = findAll(document.documentElement, "li")
    /** @param {unknown[]} els */
    const classes = (els) => els.map((r) => mini(r).getAttribute("class"))
    assert.deepStrictEqual(classes(rows), ["row", "row"])
    assert.strictEqual(mini(rows[0]).getAttribute("title"), "a")
    const first = state.todos[0]
    if (first) first.done = true
    await wait(10)
    assert.deepStrictEqual(classes(findAll(document.documentElement, "li")), [
      "row done",
      "row",
    ])
    // Keys still come from the static attributes: moving keeps the elements
    state.todos.reverse()
    await wait(10)
    assert.deepStrictEqual(findAll(document.documentElement, "li"), [
      rows[1],
      rows[0],
    ])
    if (first) first.done = false
    await wait(10)
    assert.deepStrictEqual(classes(findAll(document.documentElement, "li")), [
      "row",
      "row",
    ])
  })

  test("a removed row's source is closed with the quiet close when it has one", async () => {
    const detach = Symbol.for("skruv.detach")
    const state = createState({ todos: [{ text: "a" }, { text: "b" }] })
    let detached = 0
    let returned = 0
    let builds = 0
    /**
     * A subscription to `todo` that has the quiet close.
     * @param {object} todo
     */
    const quiet = (todo) => ({
      [Symbol.asyncIterator]: () => {
        const it =
          /** @type {AsyncIterator<unknown> & { [detach]: () => void }} */ (
            /** @type {AsyncIterable<unknown>} */ (todo)[Symbol.asyncIterator]()
          )
        return {
          next: () => it.next(),
          return: async () => {
            returned++
            return (await it.return?.()) ?? { done: true, value: undefined }
          },
          [detach]: () => {
            detached++
            it[detach]()
          },
        }
      },
    })
    const row = memo(
      /** @param {import("../utils/stateTypes.js").State<{ text: string }>} todo */
      (todo) =>
        li(
          { skruvKey: todo },
          follow(
            /** @type {AsyncIterable<typeof todo>} */ (quiet(todo)),
            (t) => {
              builds++
              return t.text
            },
          ),
        ),
      { follows: true },
    )
    const list = async function* () {
      for await (const todos of shallow(state.todos)) yield todos.map(row)
    }
    render(syncify(html(body(ol(list)))))
    await wait(10)
    const removed = state.todos[0]
    state.todos.splice(0, 1)
    await wait(10)
    assert.strictEqual(detached, 1)
    assert.strictEqual(returned, 0)
    // Its state subscription is gone: a change to the removed todo builds nothing
    const before = builds
    if (removed) removed.text = "changed"
    await wait(10)
    assert.strictEqual(builds, before)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => mini(r).textContent),
      ["b"],
    )
  })
})

isolated("first values at once", () => {
  test("rows built with follow are complete when they first render, and are built once", async () => {
    const state = createState({
      todos: [
        { text: "a", done: true },
        { text: "b", done: false },
      ],
    })
    let builds = 0
    const row = memo(
      /** @param {import("../utils/stateTypes.js").State<{ text: string, done: boolean }>} todo */
      (todo) =>
        li(
          { skruvKey: todo },
          follow(todo, (t) => {
            builds++
            return [{ class: t.done && "done" }, span(t.text)]
          }),
        ),
      { follows: true },
    )
    const ready = hydrationPromise
    // No await between syncify and the checks: the rows are whole at once
    render(syncify(html(body(ol(state.todos.map((t) => row(t)))))))
    const rows = findAll(document.documentElement, "li")
    assert.deepStrictEqual(
      rows.map((r) => [mini(r).getAttribute("class"), mini(r).textContent]),
      [
        ["done", "a"],
        [null, "b"],
      ],
    )
    assert.strictEqual(builds, 2)
    // Nothing else was waited for, so hydration is done
    assert.strictEqual(
      await Promise.race([ready, wait(50).then(() => "waiting")]),
      "",
    )
    // The value shown first is not given again: only a change builds a row
    await wait(10)
    assert.strictEqual(builds, 2)
    const second = state.todos[1]
    if (second) second.done = true
    await wait(10)
    assert.strictEqual(builds, 3)
    assert.strictEqual(mini(rows[1]).getAttribute("class"), "done")
    assert.deepStrictEqual(findAll(document.documentElement, "li"), rows)
  })

  test("a state generator child shows its value at once and follows it", async () => {
    const state = createState({ title: "Todos" })
    render(syncify(html(body(span(state.getGenerator("title"))))))
    const [el] = findAll(document.documentElement, "span")
    assert.strictEqual(mini(el).textContent, "Todos")
    state.title = "Done"
    await wait(10)
    assert.strictEqual(mini(el).textContent, "Done")
  })

  test("an error building the first value goes to skruvOnError, as a later one does", async () => {
    const state = createState({ todos: [{ text: "a" }] })
    const tree = html(
      body(
        ol(
          state.todos.map((todo) =>
            li(
              {
                skruvKey: todo,
                skruvOnError: (/** @type {unknown} */ error) =>
                  `failed: ${error instanceof Error ? error.message : error}`,
              },
              follow(todo, (t) => {
                throw new Error(t.text)
              }),
            ),
          ),
        ),
      ),
    )
    render(syncify(tree))
    await wait(10)
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((r) => mini(r).textContent),
      ["failed: a"],
    )
  })
})
