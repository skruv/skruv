import "../utils/minidom.js"
import assert from "node:assert"
import { test } from "node:test"
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"
import { elementFactory, render } from "../skruv.js"
import untilAborted from "../utils/generators/untilAborted.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

/** Let microtasks and one macrotask run. */
const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await wait(0)
  }
}

isolated("skruvOnRemove", () => {
  const { html, body, main, div, p, ul, li, span } = elementFactory
  /** @type {unknown[]} */
  let removed = []
  /** @param {string} name */
  const hook = (name) => ({
    skruvOnRemove: () => {
      removed.push(name)
    },
  })

  test("runs when skruv removes the element or an ancestor of it", async () => {
    removed = []
    render(html(body(main(div(hook("a"), span(hook("inner"))), p("x")))))
    // the div's slot renders nothing: the div and its span are removed
    render(html(body(main(false, p("x")))))
    await settle()
    assert.deepStrictEqual(removed.sort(), ["a", "inner"])
    // replaced by another tag in the same slot
    removed = []
    render(html(body(main(div(hook("b")), p("x")))))
    render(html(body(main(p("y"), p("x")))))
    await settle()
    assert.deepStrictEqual(removed, ["b"])
    // all children removed at once
    removed = []
    render(html(body(main(div(hook("c")), div(hook("d"))))))
    render(html(body(main())))
    await settle()
    assert.deepStrictEqual(removed.sort(), ["c", "d"])
  })

  test("does not run for an element that stays, or a keyed element that moves", async () => {
    removed = []
    const a = { id: "a" }
    const b = { id: "b" }
    render(
      html(
        body(
          ul(
            li({ skruvKey: a, ...hook("a") }),
            li({ skruvKey: b, ...hook("b") }),
          ),
        ),
      ),
    )
    render(
      html(
        body(
          ul(
            li({ skruvKey: b, ...hook("b") }),
            li({ skruvKey: a, ...hook("a") }),
          ),
        ),
      ),
    )
    render(
      html(
        body(
          ul(
            li({ skruvKey: b, ...hook("b") }),
            li({ skruvKey: a, ...hook("a") }),
          ),
        ),
      ),
    )
    await settle()
    assert.deepStrictEqual(removed, [])
    render(html(body(ul(li({ skruvKey: a, ...hook("a") })))))
    await settle()
    assert.deepStrictEqual(removed, ["b"])
  })

  test("an omitted skruvOnRemove is no longer called", async () => {
    render(html(body(main(div(hook("e"))))))
    await settle() // hooks of what the previous test left on the page
    removed = []
    render(html(body(main(div()))))
    render(html(body(main())))
    await settle()
    assert.deepStrictEqual(removed, [])
    // the element is passed to the hook
    /** @type {unknown} */
    let got
    render(
      html(
        body(
          main(
            div({
              skruvOnRemove: (/** @type {Element} */ el) => {
                got = el
              },
            }),
          ),
        ),
      ),
    )
    const [el] = findAll(document.documentElement, "div")
    render(html(body(main())))
    await settle()
    assert.strictEqual(got, el)
  })
})

isolated("teardown of async components", () => {
  const { html, head, body, main, div, p } = elementFactory

  test("a removed generator component is aborted at once, and untilAborted ends its loop", async () => {
    const state = createState({ show: true, n: 0 })
    /** @type {AbortSignal | undefined} */
    let signal
    let cleanedUp = false
    const Counter = async function* (/** @type {AbortSignal} */ s) {
      signal = s
      try {
        for await (const value of untilAborted(state.getGenerator("n"), s)) {
          yield p(`n=${value}`)
        }
      } finally {
        cleanedUp = true
      }
    }
    const view = async function* () {
      for await (const show of state.getGenerator("show")) {
        yield show ? div(Counter) : p("hidden")
      }
    }
    render(syncify(html(head(), body(main(view)))))
    await settle()
    assert.ok(signal instanceof AbortSignal)
    assert.strictEqual(signal.aborted, false)
    state.show = false // n never changes again: before, Counter waited forever
    await settle()
    assert.strictEqual(signal.aborted, true)
    assert.ok(signal.reason instanceof DOMException)
    assert.strictEqual(signal.reason.name, "AbortError")
    assert.strictEqual(cleanedUp, true)
  })
})

isolated("teardown of getGenerator children", () => {
  const { html, head, body, main, p } = elementFactory

  test("a removed getGenerator child stops following its key", async () => {
    const state = createState({ show: true, n: 0 })
    const view = async function* () {
      for await (const show of state.getGenerator("show")) {
        yield show ? p(state.getGenerator("n")) : null
      }
    }
    render(syncify(html(head(), body(main(view)))))
    await settle()
    const [shown] = findAll(document.documentElement, "p")
    assert.strictEqual(mini(shown).textContent, "0")
    state.n = 1
    await settle()
    assert.strictEqual(mini(shown).textContent, "1")
    state.show = false
    await settle()
    assert.strictEqual(findAll(document.documentElement, "p").length, 0)
    // The removed element is not written to any more
    state.n = 2
    await settle()
    assert.strictEqual(mini(shown).textContent, "1")
  })
})

isolated("teardown of re-yielded and inline components", () => {
  const { html, head, body, main, div, p } = elementFactory

  test("an inline component is aborted when its parent yields a new one; a stable one is kept", async () => {
    const state = createState({ n: 0 })
    /** @type {AbortSignal[]} */
    const inline = []
    /** @type {AbortSignal[]} */
    const stable = []
    const Stable = async function* (/** @type {AbortSignal} */ s) {
      stable.push(s)
      yield p("stable")
      await new Promise((resolve) => s.addEventListener("abort", resolve))
    }
    const view = async function* () {
      for await (const s of state) {
        yield div(
          p(`n=${s.n}`),
          async function* (/** @type {AbortSignal} */ signal) {
            inline.push(signal)
            yield p("inline")
            // keeps running (like a subscription) until it is stopped
            await new Promise((resolve) =>
              signal.addEventListener("abort", resolve),
            )
          },
          Stable,
        )
      }
    }
    render(syncify(html(head(), body(main(view)))))
    await settle()
    state.n = 1
    await settle()
    assert.strictEqual(inline.length, 2)
    assert.strictEqual(inline[0]?.aborted, true)
    assert.strictEqual(inline[1]?.aborted, false)
    assert.strictEqual(stable.length, 1)
    assert.strictEqual(stable[0]?.aborted, false)
    assert.deepStrictEqual(
      findAll(document.documentElement, "p").map((el) => el.textContent),
      ["n=1", "inline", "stable"],
    )
  })

  test("an async function gets a signal that aborts when it is removed before it resolves", async () => {
    const state = createState({ show: true })
    /** @type {AbortSignal | undefined} */
    let signal
    const Slow = async (/** @type {AbortSignal} */ s) => {
      signal = s
      await new Promise(() => {})
      return p("never")
    }
    const view = async function* () {
      for await (const show of state.getGenerator("show")) {
        yield show ? div(Slow) : p("hidden")
      }
    }
    // rendered at once, as in a browser: the slow part does not hold it up
    render(syncify(html(head(), body(main(view)))))
    await settle()
    assert.strictEqual(signal?.aborted, false)
    state.show = false
    await settle()
    assert.strictEqual(signal?.aborted, true)
  })

  test("an async iterable child is closed when its element is removed", async () => {
    const state = createState({ show: true })
    let closed = false
    /** @type {() => void} */
    let wake = () => {}
    let first = true
    // yields once, then waits like a subscription until it is closed
    const source = {
      [Symbol.asyncIterator]: () => ({
        next: async () => {
          if (first) {
            first = false
            return { done: false, value: p("live") }
          }
          await new Promise((resolve) => {
            wake = () => resolve(undefined)
          })
          return { done: true, value: undefined }
        },
        return: async () => {
          closed = true
          wake()
          return { done: true, value: undefined }
        },
      }),
    }
    const view = async function* () {
      for await (const show of state.getGenerator("show")) {
        yield show ? div(source) : p("hidden")
      }
    }
    render(syncify(html(head(), body(main(view)))))
    await settle()
    state.show = false
    await settle()
    assert.strictEqual(closed, true)
  })
})

isolated("teardown during hydration", () => {
  const { html, head, body, main, div, p } = elementFactory

  test("a component removed before its first result does not hold up hydration", async () => {
    const state = createState({ show: true })
    const Never = async function* () {
      await new Promise(() => {})
      yield p("never")
    }
    const view = async function* () {
      for await (const show of state.getGenerator("show")) {
        yield show ? div(Never) : p("hidden")
      }
    }
    render(syncify(html(head(), body(main(view)))))
    await settle()
    state.show = false
    await settle()
    const resolved = await Promise.race([
      hydrationPromise.then(() => true),
      wait(50).then(() => false),
    ])
    assert.strictEqual(resolved, true)
  })
})

isolated("teardown in re-rendered keyed items", () => {
  const { html, head, body, main, ul, li, p, span } = elementFactory

  test("an inline component in a keyed item is stopped when a new yield replaces it", async () => {
    const state = createState({ todos: [{ text: "a" }, { text: "b" }] })
    let running = 0
    const badge = () =>
      async function* (/** @type {AbortSignal} */ signal) {
        running++
        try {
          yield span("live")
          await new Promise((resolve) =>
            signal.addEventListener("abort", resolve),
          )
        } finally {
          running--
        }
      }
    const list = async function* () {
      for await (const s of state) {
        yield ul(s.todos.map((t) => li({ skruvKey: t }, t.text, badge())))
      }
    }
    render(syncify(html(head(), body(main(list)))))
    await settle()
    for (let i = 0; i < 10; i++) {
      state.todos.push({ text: `x${i}` })
      await settle()
    }
    // one live badge per item; before, every list yield started one per item
    assert.strictEqual(running, state.todos.length)
    assert.strictEqual(
      findAll(document.documentElement, "span").length,
      state.todos.length,
    )
  })

  test("a stable component in keyed items does not keep their old copies alive", async () => {
    setFlagsFromString("--expose-gc")
    const gc = /** @type {() => void} */ (runInNewContext("gc"))
    const state = createState({
      todos: [{ text: "a" }, { text: "b" }, { text: "c" }],
      n: 0,
    })
    const Badge = async function* (/** @type {AbortSignal} */ signal) {
      yield span("live")
      await new Promise((resolve) => signal.addEventListener("abort", resolve))
    }
    /** @type {WeakRef<() => void>[]} */
    const refs = []
    const list = async function* () {
      for await (const s of state) {
        yield [
          ul(
            s.todos.map((t) => {
              // a handler per yield, kept by reference in that yield's copy
              const onclick = () => {}
              refs.push(new WeakRef(onclick))
              return li({ skruvKey: t, onclick }, t.text, Badge)
            }),
          ),
          p(`n=${s.n}`),
        ]
      }
    }
    render(syncify(html(head(), body(main(list)))))
    await settle()
    for (let i = 1; i <= 30; i++) {
      state.n = i
      await settle()
    }
    gc()
    await settle()
    gc()
    const retained = refs.filter((ref) => ref.deref()).length
    // the rendered copies (3 items) plus at most one yield in flight
    assert.ok(
      retained <= 6,
      `${retained} of ${refs.length} item copies retained`,
    )
  })

  test("a keyed item re-rendered from a cached result keeps its component", async () => {
    const state = createState({ todos: [{ text: "a", done: false }] })
    /** @type {AbortSignal[]} */
    const signals = []
    const badge = () =>
      async function* (/** @type {AbortSignal} */ signal) {
        signals.push(signal)
        yield span("live")
        await new Promise((resolve) =>
          signal.addEventListener("abort", resolve),
        )
      }
    // the footer yields first and re-renders main from the list's cached result
    const footer = async function* () {
      for await (const s of state) {
        yield p(`${s.todos.filter((t) => !t.done).length} left`)
      }
    }
    const list = async function* () {
      for await (const s of state) {
        yield ul(
          s.todos.map((t) =>
            li(
              { skruvKey: t, class: t.done ? "done" : "open" },
              t.text,
              badge(),
            ),
          ),
        )
      }
    }
    render(syncify(html(head(), body(main(footer, list)))))
    await settle()
    const todo = state.todos[0]
    assert.ok(todo)
    todo.done = true
    await settle()
    const [item] = findAll(document.documentElement, "li")
    assert.strictEqual(item?.getAttribute("class"), "done")
    assert.strictEqual(findAll(document.documentElement, "span").length, 1)
    // the component of the item on screen is still running
    assert.strictEqual(signals.filter((s) => !s.aborted).length, 1)
  })
})

test("untilAborted: ends the loop when the signal aborts and closes the source", async () => {
  const state = createState({ n: 0 })
  const controller = new AbortController()
  /** @type {number[]} */
  const seen = []
  const loop = (async () => {
    for await (const value of untilAborted(
      state.getGenerator("n"),
      controller.signal,
    )) {
      seen.push(/** @type {number} */ (value))
    }
    return "ended"
  })()
  await settle()
  state.n = 1
  await settle()
  controller.abort()
  assert.strictEqual(await loop, "ended")
  assert.deepStrictEqual(seen, [0, 1])
  // an already aborted signal yields nothing
  for await (const _ of untilAborted(state, controller.signal)) {
    assert.fail("should not iterate")
  }
})
