// Real-browser tests for keyed moves and teardown: focus, connected elements
// and abort timing, which minidom cannot show. Loaded by index.html; each
// result goes to globalThis.skruvBrowserTests for scripts/browser-check.js.
// A test marked `known` documents an open issue: it is reported but does not
// fail the run (and the run says so when it starts passing).

import { elementFactory, render } from "../../skruv.js"
import untilAborted from "../../utils/generators/untilAborted.js"
import { createState } from "../../utils/state.js"
import { reset, syncify } from "../../utils/syncify.js"

/** @typedef {{ name: string, error?: string, known?: boolean }} Result */

const { div, ol, li, input, p, span } = elementFactory
const host = /** @type {HTMLElement} */ (document.getElementById("app"))

/** Let microtasks and a few macrotasks run. */
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await new Promise((r) => setTimeout(r, 0))
  }
}

/**
 * A fresh element to render into: render's second argument is the root
 * element itself, so the tree's root tag must match it.
 * @param {string} tag
 */
const mount = (tag) => {
  const wrapper = host.appendChild(document.createElement("div"))
  return {
    el: wrapper.appendChild(document.createElement(tag)),
    wrapper,
  }
}

/**
 * @param {unknown} condition
 * @param {string} message
 */
const assert = (condition, message) => {
  if (!condition) {
    throw new Error(message)
  }
}

/** @type {{ name: string, known?: boolean, fn: () => unknown }[]} */
const tests = []
/**
 * @param {string} name
 * @param {() => unknown} fn
 * @param {{ known?: boolean }} [options]
 */
const test = (name, fn, options = {}) => {
  tests.push({ name, fn, ...options })
}

// ---------------------------------------------------------------------------
// Keyed moves
// ---------------------------------------------------------------------------

/**
 * Renders a keyed list of inputs, focuses one, re-renders with a new order
 * and reports whether that input is the same element and still focused.
 * @param {string[]} before
 * @param {string[]} after
 * @param {string} focused
 */
const keyedFocus = (before, after, focused) => {
  /** @type {Record<string, { id: string }>} */
  const keys = {}
  /** @param {string} id */
  const key = (id) => {
    keys[id] ??= { id }
    return keys[id]
  }
  /** @param {string[]} ids */
  const view = (ids) =>
    ol(ids.map((id) => li({ skruvKey: key(id) }, input({ name: id }))))
  const { el, wrapper } = mount("ol")
  render(view(before), el, wrapper)
  const target = /** @type {HTMLInputElement} */ (
    wrapper.querySelector(`[name=${focused}]`)
  )
  target.focus()
  target.value = "typed"
  render(view(after), el, wrapper)
  const order = [...wrapper.querySelectorAll("input")].map((i) => i.name)
  const same = wrapper.querySelector(`[name=${focused}]`) === target
  const focusKept = document.activeElement === target
  wrapper.remove()
  assert(order.join() === after.join(), `order is ${order}, not ${after}`)
  assert(same, `the input for ${focused} was recreated`)
  assert(target.value === "typed", "the typed value was lost")
  assert(focusKept, `the input for ${focused} lost focus`)
}

test("a keyed swap moves the same nodes", () => {
  const a = { id: "a" }
  const b = { id: "b" }
  const { el, wrapper } = mount("ol")
  render(ol(li({ skruvKey: a }, "A"), li({ skruvKey: b }, "B")), el, wrapper)
  const [na, nb] = wrapper.querySelectorAll("li")
  render(ol(li({ skruvKey: b }, "B"), li({ skruvKey: a }, "A")), el, wrapper)
  const [m0, m1] = wrapper.querySelectorAll("li")
  wrapper.remove()
  assert(m0 === nb && m1 === na, "the keyed items were recreated")
})

test("skruvRenderOnce keyed items move with focus and typed text kept, and are not re-rendered", () => {
  const a = { id: "a" }
  const b = { id: "b" }
  /**
   * @param {{ id: string }[]} items
   * @param {string} suffix
   */
  const view = (items, suffix) =>
    ol(
      items.map((k) =>
        li(
          { skruvKey: k, skruvRenderOnce: true },
          input({ name: k.id }),
          span(k.id + suffix),
        ),
      ),
    )
  const { el, wrapper } = mount("ol")
  render(view([a, b], ""), el, wrapper)
  const field = /** @type {HTMLInputElement} */ (
    wrapper.querySelector("[name=b]")
  )
  // b stays in the page while a moves after it (moving the focused node
  // itself takes it out of the page, which loses focus)
  field.focus()
  field.value = "typed"
  render(view([a, b], "!"), el, wrapper)
  render(view([b, a], "!"), el, wrapper)
  const texts = [...wrapper.querySelectorAll("span")].map((s) => s.textContent)
  const focusKept = document.activeElement === field
  wrapper.remove()
  assert(texts.join() === "b,a", `the items show ${texts}, not b,a`)
  assert(field.value === "typed", "the typed value was lost")
  assert(focusKept, "the input lost focus")
})

test("focus is kept when the focused keyed item is re-rendered in place", () =>
  keyedFocus(["a", "b", "c"], ["a", "b", "c"], "b"))
test("focus is kept when a keyed item before the focused one is removed", () =>
  keyedFocus(["a", "b", "c"], ["b", "c"], "b"))
test("focus is kept when a keyed item after the focused one is removed", () =>
  keyedFocus(["a", "b", "c"], ["a", "b"], "b"))
test("focus is kept when a keyed item is added at the start", () =>
  keyedFocus(["a", "b"], ["z", "a", "b"], "b"))
test("focus is kept when a keyed item is added at the end", () =>
  keyedFocus(["a", "b"], ["a", "b", "z"], "b"))
test("focus is kept when the items around the focused one swap", () =>
  keyedFocus(["a", "b", "c", "d"], ["c", "b", "a", "d"], "b"))
test("focus is kept when a keyed list is reversed around the focused item", () =>
  keyedFocus(["a", "b", "c", "d", "e"], ["e", "d", "c", "b", "a"], "c"))
test("focus is kept when a keyed item is added right before the focused one", () =>
  keyedFocus(["a", "b", "c"], ["a", "z", "b", "c"], "b"))
test("focus is kept when two keyed items are added right before the focused one", () =>
  keyedFocus(["a", "b", "c"], ["a", "y", "z", "b", "c"], "b"))
test("focus is kept in the last item when an item before it is removed", () =>
  keyedFocus(["a", "b", "c"], ["a", "c"], "c"))
test("focus is kept in the last item when every item before it is removed", () =>
  keyedFocus(["a", "b", "c"], ["c"], "c"))
test("focus is kept when items before it are both added and removed", () =>
  keyedFocus(["a", "b", "c", "d"], ["a", "z", "d"], "d"))

test("a keyed item that is removed while others move is gone from the page", () => {
  /** @type {Record<string, string>} */
  const wrong = {}
  for (const [before, after] of [
    ["abc", "ca"],
    ["abcd", "da"],
    ["bca", "ab"],
  ]) {
    /** @type {Record<string, { id: string }>} */
    const keys = {}
    /** @param {string} ids */
    const view = (ids) =>
      ol(
        [...ids].map((id) => {
          keys[id] ??= { id }
          return li({ skruvKey: keys[id] }, id)
        }),
      )
    const { el, wrapper } = mount("ol")
    render(view(before), el, wrapper)
    render(view(after), el, wrapper)
    const shown = wrapper.textContent ?? ""
    wrapper.remove()
    if (shown !== after) {
      wrong[`${before} → ${after}`] = shown
    }
  }
  assert(
    !Object.keys(wrong).length,
    `wrong items shown: ${JSON.stringify(wrong)}`,
  )
})

test("a nested state change re-renders a keyed item in place, keeping focus", async () => {
  reset()
  const state = createState({
    todos: [
      { text: "a", tags: ["x"] },
      { text: "b", tags: [] },
    ],
  })
  const list = async function* () {
    for await (const s of state) {
      yield ol(
        s.todos.map((t) =>
          li({ skruvKey: t }, input({ name: t.text }), span(`${t.tags}`)),
        ),
      )
    }
  }
  const { el, wrapper } = mount("div")
  render(syncify(div(list)), el, wrapper)
  await settle()
  const item = wrapper.querySelector("li")
  const field = /** @type {HTMLInputElement} */ (wrapper.querySelector("input"))
  field.focus()
  state.todos[0]?.tags.push("y")
  await settle()
  const now = wrapper.querySelector("li")
  const text = now?.querySelector("span")?.textContent
  const focusKept = document.activeElement === field
  wrapper.remove()
  assert(text === "x,y", `the item shows "${text}", not "x,y"`)
  assert(now === item, "the keyed item was recreated")
  assert(focusKept, "the input lost focus")
})

// ---------------------------------------------------------------------------
// Controlled inputs
// ---------------------------------------------------------------------------

test("a number input bound to valueAsNumber keeps what the user types", () => {
  const { el, wrapper } = mount("div")
  let n = 0
  const draw = () =>
    render(
      div(
        input({
          type: "number",
          value: n,
          oninput: (/** @type {Event} */ e) => {
            n = /** @type {HTMLInputElement} */ (e.currentTarget).valueAsNumber
            draw()
          },
        }),
      ),
      el,
      wrapper,
    )
  draw()
  const field = /** @type {HTMLInputElement} */ (wrapper.querySelector("input"))
  const seen = []
  for (const typed of ["1", "1.0", "1.05", "1.050", ""]) {
    field.value = typed
    field.dispatchEvent(new Event("input", { bubbles: true }))
    seen.push(field.value)
  }
  wrapper.remove()
  assert(
    seen.join() === "1,1.0,1.05,1.050,",
    `the field was rewritten while typing: ${JSON.stringify(seen)}`,
  )
})

// ---------------------------------------------------------------------------
// Teardown
// ---------------------------------------------------------------------------

test("skruvOnRemove runs for removed elements and their descendants, after they leave the page", async () => {
  /** @type {string[]} */
  const removed = []
  /** @param {string} name */
  const hook = (name) => ({
    skruvOnRemove: (/** @type {Element} */ el) => {
      removed.push(`${name}:${el.isConnected}`)
    },
  })
  const a = { id: "a" }
  const b = { id: "b" }
  /**
   * @param {{ id: string }[]} items
   * @param {boolean} extra
   */
  const view = (items, extra) =>
    div(
      ol(items.map((k) => li({ skruvKey: k, ...hook(k.id) }, k.id))),
      extra && div(hook("outer"), span(hook("inner"))),
    )
  const { el, wrapper } = mount("div")
  render(view([a, b], true), el, wrapper)
  render(view([b, a], true), el, wrapper)
  await settle()
  assert(removed.length === 0, `a keyed move ran skruvOnRemove: ${removed}`)
  render(view([a], false), el, wrapper)
  await settle()
  wrapper.remove()
  assert(
    removed.sort().join() === "b:false,inner:false,outer:false",
    `skruvOnRemove ran for ${removed.sort()}`,
  )
})

test("skruvAfterCreate runs once for a keyed element that moves", async () => {
  let created = 0
  const a = { id: "a" }
  const b = { id: "b" }
  const after = () => {
    created++
  }
  /** @param {{ id: string }[]} items */
  const view = (items) =>
    ol(
      items.map((k) =>
        li(
          { skruvKey: k, skruvAfterCreate: k === a ? after : undefined },
          k.id,
        ),
      ),
    )
  const { el, wrapper } = mount("ol")
  render(view([a, b]), el, wrapper)
  render(view([b, a]), el, wrapper)
  render(view([a, b]), el, wrapper)
  await settle()
  wrapper.remove()
  assert(created === 1, `skruvAfterCreate ran ${created} times`)
})

test("a removed async component is aborted at once, and restarts when shown again", async () => {
  reset()
  const state = createState({ show: true, n: 0 })
  let aborted = false
  let finished = false
  /** @param {AbortSignal} signal */
  const Counter = async function* (signal) {
    signal.addEventListener("abort", () => {
      aborted = true
    })
    try {
      for await (const s of untilAborted(state, signal)) {
        yield p(`n=${s.n}`)
      }
    } finally {
      finished = true
    }
  }
  const view = async function* () {
    for await (const s of state) {
      yield div(s.show ? Counter : p("hidden"))
    }
  }
  const { el, wrapper } = mount("div")
  render(syncify(div(view)), el, wrapper)
  await settle()
  const shown = wrapper.textContent
  state.show = false
  await settle()
  const hidden = wrapper.textContent
  const stopped = aborted && finished
  state.show = true
  state.n = 5
  await settle()
  const again = wrapper.textContent
  wrapper.remove()
  assert(shown === "n=0", `first render shows "${shown}"`)
  assert(hidden === "hidden", `after hiding it shows "${hidden}"`)
  assert(stopped, `aborted: ${aborted}, finally ran: ${finished}`)
  assert(again === "n=5", `shown again it shows "${again}"`)
})

test("inline components in removed keyed items are stopped", async () => {
  reset()
  const state = createState({ items: [{ t: "a" }, { t: "b" }, { t: "c" }] })
  let running = 0
  const view = async function* () {
    for await (const s of state) {
      yield ol(
        s.items.map((item) =>
          li(
            { skruvKey: item },
            async function* (/** @type {AbortSignal} */ signal) {
              running++
              try {
                yield span(item.t)
                await new Promise((r) =>
                  signal.addEventListener("abort", r, { once: true }),
                )
              } finally {
                running--
              }
            },
          ),
        ),
      )
    }
  }
  const { el, wrapper } = mount("div")
  render(syncify(div(view)), el, wrapper)
  await settle()
  state.items.splice(0, 2)
  await settle()
  const text = wrapper.textContent
  wrapper.remove()
  assert(text === "c", `the list shows "${text}"`)
  assert(running === 1, `${running} components still running, not 1`)
})

// ---------------------------------------------------------------------------

/** @type {Result[]} */
const results = []
for (const { name, fn, known } of tests) {
  try {
    await fn()
    results.push({ name, known })
  } catch (e) {
    results.push({
      name,
      known,
      error: e instanceof Error ? e.message : `${e}`,
    })
  }
}
Object.assign(globalThis, { skruvBrowserTests: results })
