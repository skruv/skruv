import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, reset, syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

/** Let microtasks and a few macrotasks run. */
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await wait(0)
  }
}

/** @param {unknown} node */
const text = (node) => mini(node).textContent

isolated("skruvRenderOnce", () => {
  const { html, body, main, ol, li, p, span } = elementFactory
  // Any object works as the key of an element outside a list. Each test
  // makes its own: keys map to elements at module level, so a key reused
  // across tests would bring back an earlier test's element

  test("the first render renders; later renders from a parent leave the element as it is", () => {
    const key = {}
    /** @param {string} label */
    const view = (label) =>
      html(
        body(
          main(
            p({ skruvKey: key, skruvRenderOnce: true, title: label }, label),
          ),
        ),
      )
    render(view("one"))
    const [el] = findAll(document.documentElement, "p")
    assert.strictEqual(text(el), "one")
    assert.strictEqual(el?.getAttribute("title"), "one")
    render(view("two"))
    const [again] = findAll(document.documentElement, "p")
    assert.strictEqual(again, el)
    assert.strictEqual(text(again), "one")
    assert.strictEqual(again?.getAttribute("title"), "one")
  })

  test("a new element in its place (another tag) is rendered", () => {
    const key = {}
    render(html(body(main(p({ skruvKey: key, skruvRenderOnce: true }, "p")))))
    render(
      html(body(main(span({ skruvKey: key, skruvRenderOnce: true }, "span")))),
    )
    assert.strictEqual(
      text(findAll(document.documentElement, "span")[0]),
      "span",
    )
    assert.strictEqual(findAll(document.documentElement, "p").length, 0)
  })

  test("it throws without a skruvKey", () => {
    assert.throws(
      () => render(html(body(main(p({ skruvRenderOnce: true }, "x"))))),
      {
        name: "TypeError",
        message: "skruvRenderOnce needs a skruvKey (an object or array) on <p>",
      },
    )
  })

  test("a render straight into the element with another key renders it", () => {
    const { div } = elementFactory
    const wrapper = document.createElement("div")
    const el = document.createElement("div")
    wrapper.appendChild(el)
    const first = {}
    const second = {}
    render(
      div({ skruvKey: first, skruvRenderOnce: true }, "first"),
      el,
      wrapper,
    )
    render(
      div({ skruvKey: first, skruvRenderOnce: true }, "again"),
      el,
      wrapper,
    )
    assert.strictEqual(text(el), "first")
    render(
      div({ skruvKey: second, skruvRenderOnce: true }, "second"),
      el,
      wrapper,
    )
    assert.strictEqual(text(el), "second")
  })

  test("keyed items move without being diffed, and new items render", () => {
    const a = { id: "a" }
    const b = { id: "b" }
    const c = { id: "c" }
    /**
     * @param {{ id: string }[]} items
     * @param {string} suffix
     */
    const view = (items, suffix) =>
      html(
        body(
          ol(
            items.map((k) =>
              li({ skruvKey: k, skruvRenderOnce: true }, k.id + suffix),
            ),
          ),
        ),
      )
    render(view([a, b], ""))
    const [na, nb] = findAll(document.documentElement, "li")
    render(view([b, a, c], "!"))
    const items = findAll(document.documentElement, "li")
    assert.strictEqual(items[0], nb)
    assert.strictEqual(items[1], na)
    // a and b keep their first content; c is new, so it is rendered
    assert.deepStrictEqual(items.map(text), ["b", "a", "c!"])
  })

  test("its own async children still update it", async () => {
    const key = {}
    reset()
    const state = createState({ n: 0, label: "first" })
    const counter = async function* () {
      for await (const s of state.getGenerator("n")) {
        yield span(`n=${s}`)
      }
    }
    const view = async function* () {
      for await (const s of state.getGenerator("label")) {
        yield main(p({ skruvKey: key, skruvRenderOnce: true }, s, counter))
      }
    }
    render(syncify(html(body(view))))
    await hydrationPromise
    await settle()
    const [el] = findAll(document.documentElement, "p")
    assert.strictEqual(text(el), "firstn=0")
    // the parent yields again: skipped
    state.label = "second"
    await settle()
    assert.strictEqual(text(el), "firstn=0")
    // the async child yields: rendered into the same element
    state.n = 3
    await settle()
    assert.strictEqual(findAll(document.documentElement, "p")[0], el)
    assert.strictEqual(text(el), "firstn=3")
  })

  test("components started for a skipped copy are stopped, not leaked", async () => {
    const key = {}
    reset()
    const state = createState({ n: 0 })
    let running = 0
    const view = async function* () {
      for await (const s of state) {
        yield main(
          span(`${s.n}`),
          p(
            { skruvKey: key, skruvRenderOnce: true },
            // inline: a new component on every yield of the parent
            async function* (/** @type {AbortSignal} */ signal) {
              running++
              try {
                yield "inline"
                await new Promise((r) =>
                  signal.addEventListener("abort", r, { once: true }),
                )
              } finally {
                running--
              }
            },
          ),
        )
      }
    }
    render(syncify(html(body(view))))
    await hydrationPromise
    await settle()
    for (let i = 1; i <= 20; i++) {
      state.n = i
      await settle()
    }
    assert.strictEqual(text(findAll(document.documentElement, "span")[0]), "20")
    assert.strictEqual(
      text(findAll(document.documentElement, "p")[0]),
      "inline",
    )
    // the one from the first render, which still owns the element
    assert.strictEqual(running, 1)
  })

  test("removing it runs skruvOnRemove and stops its async children", async () => {
    const key = {}
    reset()
    const state = createState({ show: true })
    let removed = 0
    let stopped = false
    const child = async function* (/** @type {AbortSignal} */ signal) {
      try {
        yield "child"
        await new Promise((r) =>
          signal.addEventListener("abort", r, { once: true }),
        )
      } finally {
        stopped = true
      }
    }
    const view = async function* () {
      for await (const s of state) {
        yield main(
          s.show &&
            p(
              {
                skruvKey: key,
                skruvRenderOnce: true,
                skruvOnRemove: () => {
                  removed++
                },
              },
              child,
            ),
        )
      }
    }
    render(syncify(html(body(view))))
    await hydrationPromise
    await settle()
    state.show = false
    await settle()
    assert.strictEqual(findAll(document.documentElement, "p").length, 0)
    assert.strictEqual(removed, 1)
    assert.strictEqual(stopped, true)
  })
})
