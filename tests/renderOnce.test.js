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

  test("the first render renders; later renders from a parent leave the element as it is", () => {
    /** @param {string} label */
    const view = (label) =>
      html(body(main(p({ skruvRenderOnce: true, title: label }, label))))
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
    render(html(body(main(p({ skruvRenderOnce: true }, "p")))))
    render(html(body(main(span({ skruvRenderOnce: true }, "span")))))
    assert.strictEqual(
      text(findAll(document.documentElement, "span")[0]),
      "span",
    )
    assert.strictEqual(findAll(document.documentElement, "p").length, 0)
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
    reset()
    const state = createState({ n: 0, label: "first" })
    const counter = async function* () {
      for await (const s of state.getGenerator("n")) {
        yield span(`n=${s}`)
      }
    }
    const view = async function* () {
      for await (const s of state.getGenerator("label")) {
        yield main(p({ skruvRenderOnce: true }, s, counter))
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
    reset()
    const state = createState({ n: 0 })
    let running = 0
    const view = async function* () {
      for await (const s of state) {
        yield main(
          span(`${s.n}`),
          p(
            { skruvRenderOnce: true },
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
