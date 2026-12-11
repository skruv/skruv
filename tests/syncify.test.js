import assert from "node:assert"
import { test } from "node:test"
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"
import { elementFactory, render } from "../skruv.js"
import addLoader from "../utils/generators/addLoader.js"
import untilAborted from "../utils/generators/untilAborted.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, reset, syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

isolated("syncify", () => {
  const internalFunc1 = () => {}
  const internalFunc2 = () => {}

  const a = {
    a: new Promise((resolve) => resolve("a")),
    b: async function* () {
      await wait(10)
      yield "b"
    },
    ai: (async function* () {
      await wait(10)
      yield "ai"
    })(),
    d: [
      () => [
        async () => [
          async function* () {
            yield {
              c: [
                {
                  skruvFinished: false,
                },
              ],
            }
            await wait(10)
            yield {
              a: wait(10, "a"),
            }
          },
        ],
      ],
    ],
    func: async () => "func",
    _a: internalFunc1,
    onclick: internalFunc2,
    c: "c",
    1: 1,
    arr: ["arr"],
    f: false,
    n: null,
  }

  test("syncify", async () => {
    assert.strictEqual(syncify(a).a, undefined)
    assert.strictEqual(syncify(a).c, "c")
    assert.strictEqual(syncify(a).f, false)
    assert.strictEqual(syncify(a).n, null)
    assert.strictEqual(syncify(a).onclick, internalFunc2)
    await hydrationPromise
    assert.strictEqual(syncify(a).a, "a")
    assert.strictEqual(syncify(a).c, "c")
    assert.strictEqual(syncify(a).f, false)
    assert.strictEqual(syncify(a).n, null)
    assert.strictEqual(syncify(a).func, "func")
    assert.strictEqual(syncify(a).onclick, internalFunc2)
    assert.strictEqual(syncify(a).b, "b")
    assert.strictEqual(syncify(a).ai, "ai")
    assert.strictEqual(syncify(a).d[0][0]?.[0]?.a, "a")
    const newObj = {
      i: async function* () {
        let i = 0
        yield i
        while (true) {
          yield i++
        }
      },
    }
    // Attach a re-render callback to the synced copy
    Object.assign(syncify(newObj), { r: () => false })
    await wait(1)
    assert.strictEqual(syncify(newObj).i, 0)
  })
})

isolated("syncify-lifecycle", () => {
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
})

isolated("generator", () => {
  const { html, body, div } = elementFactory

  const state = createState({ str: "" })

  /** @type {Element | undefined} */
  let elem

  test("update on state update: Array", async () => {
    render(
      syncify(
        html(
          body(async function* () {
            for await (const currentState of state) {
              yield div(
                {
                  skruvAfterCreate: (e) => {
                    elem = e
                  },
                },
                currentState.str,
              )
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    state.str = "test"
    await wait(1)
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes[0].childNodes[0]
        .textContent,
      "test",
    )
    state.str = "test2"
    await wait(1)
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes[0].childNodes[0]
        .textContent,
      "test2",
    )
    assert.strictEqual(elem?.nodeName, "div")
  })
})

isolated("generator_attribute", () => {
  const { html, body } = elementFactory

  const state = createState({ str: "" })

  test("update on state update: Array", async () => {
    render(
      syncify(
        html(
          body(async function* () {
            for await (const currentState of state) {
              yield {
                class: currentState.str,
              }
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    state.str = "test"
    await wait(1)
    assert.strictEqual(
      document.documentElement.children[0].getAttribute("class"),
      "test",
    )
    state.str = "test2"
    await wait(1)
    assert.strictEqual(
      document.documentElement.children[0].getAttribute("class"),
      "test2",
    )
  })
})

/**
 * Moves mocked time forward in steps, letting promises settle after each one,
 * so timers that are set after earlier ones fire still run in order.
 * @param {import("node:test").TestContext} t
 * @param {number} ms
 */
const advance = async (t, ms) => {
  for (let step = 0; step < ms; step += 50) {
    t.mock.timers.tick(50)
    await new Promise(setImmediate)
  }
}

isolated("loader", () => {
  const { body, div, html } = elementFactory

  test("loader", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] })
    render(
      syncify(
        html(
          body(
            addLoader(
              async function* () {
                await wait(500)
                yield div("finished!")
              },
              div({ skruvFinished: false }, "Loading content"),
            ),
          ),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body></body></html>",
    )
    await advance(t, 400)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>Loading content</div></body></html>",
    )
    await advance(t, 100)
    await hydrationPromise
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>finished!</div></body></html>",
    )
  })

  test("addLoader gives the component a signal that aborts when it ends", async () => {
    reset()
    /** @type {AbortSignal[]} */
    const signals = []
    const loader = addLoader(
      async function* (/** @type {AbortSignal} */ signal) {
        signals.push(signal)
        yield div("loaded")
      },
      div({ skruvFinished: false }, "Loading"),
    )
    const first = await loader.next()
    assert.ok(signals[0] instanceof AbortSignal)
    assert.strictEqual(signals[0]?.aborted, false)
    assert.ok(first.value)
    await loader.return(undefined)
    assert.strictEqual(signals[0]?.aborted, true)
  })

  test("addLoader passes an outer signal on, so the component stops at once", async () => {
    reset()
    const state = createState({ n: 0 })
    const outer = new AbortController()
    let ended = false
    const loader = addLoader(
      async function* (/** @type {AbortSignal} */ signal) {
        try {
          for await (const s of untilAborted(state, signal)) {
            yield div(`n=${s.n}`)
          }
        } finally {
          ended = true
        }
      },
      div({ skruvFinished: false }, "Loading"),
      300,
      outer.signal,
    )
    await loader.next()
    outer.abort()
    await wait(0)
    assert.strictEqual(ended, true)
    await loader.return(undefined)
  })
})

isolated("loader-example", () => {
  const sectionHTML = () => {
    const main = document.documentElement.childNodes[1].childNodes[0]
    return mini(main).childNodes[3].innerHTML
  }

  test("examples/loader: the canvas shows while loading, then the content replaces it", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] })
    await import("../examples/loader/index.js")
    await advance(t, 400)
    assert.match(sectionHTML(), /^<section><canvas[^>]*><\/canvas><\/section>$/)
    await advance(t, 2400)
    assert.strictEqual(
      sectionHTML(),
      "<section><p>Content loaded (load 1).</p></section>",
    )
    // "Load again" starts a new load, so the loader shows again
    const main = document.documentElement.childNodes[1].childNodes[0]
    main.childNodes[2].dispatchEvent(new Event("click"))
    await advance(t, 400)
    assert.match(sectionHTML(), /^<section><canvas/)
  })
})

isolated("syncify-reused-components", () => {
  const { html, head, body, main, div, p, footer } = elementFactory
  const texts = () =>
    findAll(document.documentElement, "p").map((el) => el.textContent)
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await wait(0)
    }
  }

  test("a function component re-yielded by a parent generator is called again", async () => {
    const state = createState({ count: 0 })
    const Count = () => p(`count=${state.count}`)
    const dom = syncify(
      html(
        head(),
        body(
          main(async function* () {
            for await (const s of state) {
              yield div(p(`parent=${s.count}`), Count)
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    render(dom)
    await settle()
    state.count = 5
    await settle()
    assert.deepStrictEqual(texts(), ["parent=5", "count=5"])
  })

  test("an async component keeps updating after its parent re-yields it", async () => {
    reset()
    const state = createState({ a: 0, b: 0 })
    const B = async function* () {
      for await (const b of state.getGenerator("b")) {
        yield p(`b=${b}`)
      }
    }
    const dom = syncify(
      html(
        head(),
        body(
          main(async function* () {
            for await (const a of state.getGenerator("a")) {
              yield div(p(`a=${a}`), B)
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    render(dom)
    await settle()
    state.a = 1
    await settle()
    state.b = 7
    await settle()
    assert.deepStrictEqual(texts(), ["a=1", "b=7"])
  })

  test("an async component used in two places updates both", async () => {
    reset()
    const state = createState({ n: 0 })
    const N = async function* () {
      for await (const n of state.getGenerator("n")) {
        yield p(`n=${n}`)
      }
    }
    const dom = syncify(html(head(), body(main(N), footer(N))))
    await hydrationPromise
    render(dom)
    await settle()
    state.n = 3
    await settle()
    assert.deepStrictEqual(texts(), ["n=3", "n=3"])
  })
})

isolated("syncify-reused-components-retention", () => {
  const { html, head, body, main, div, p } = elementFactory
  setFlagsFromString("--expose-gc")
  const gc = /** @type {() => void} */ (runInNewContext("gc"))
  /**
   * Re-yield a parent (built by `parentOf`, around a reused component) many
   * times, each yield with a fresh handler (kept by reference in that yield's
   * copy), and count how many of those copies are still reachable afterwards.
   * @param {(onclick: () => void, n: number) => ReturnType<typeof div>} parentOf
   */
  const retainedCopies = async (parentOf) => {
    const state = createState({ n: 0 })
    /** @type {WeakRef<() => void>[]} */
    const refs = []
    const parent = async function* () {
      for await (const s of state) {
        const handler = () => {}
        refs.push(new WeakRef(handler))
        yield parentOf(handler, s.n)
      }
    }
    render(syncify(html(head(), body(main(parent)))))
    await wait(0)
    for (let i = 1; i <= 50; i++) {
      state.n = i
      await wait(0)
    }
    await wait(0)
    gc()
    await wait(0)
    gc()
    assert.strictEqual(
      findAll(document.documentElement, "p")[0]?.textContent,
      "n=50",
    )
    return refs.filter((ref) => ref.deref()).length
  }

  test("a resolved promise component does not keep old parent copies", async () => {
    const Child = Promise.resolve(p("loaded"))
    const retained = await retainedCopies((onclick, n) =>
      div({ onclick }, p(`n=${n}`), Child),
    )
    assert.ok(retained <= 2, `${retained} of 51 parent copies retained`)
    assert.ok(
      findAll(document.documentElement, "p").some(
        (el) => el.textContent === "loaded",
      ),
    )
  })

  test("an idle async generator component does not keep old parent copies", async () => {
    const Child = async function* () {
      yield p("ready")
      await new Promise(() => {})
    }
    const retained = await retainedCopies((onclick, n) =>
      div({ onclick }, p(`n=${n}`), Child),
    )
    assert.ok(retained <= 2, `${retained} of 51 parent copies retained`)
  })
})

isolated("syncify-async-function-components", () => {
  const { html, head, body, main, ul, li, p } = elementFactory

  test("an async function child renders its result", async () => {
    const Loaded = async () => p("loaded")
    const Items = async () => [li("a"), li("b")]
    render(syncify(html(head(), body(main(Loaded, ul(Items))))))
    await hydrationPromise
    await wait(0)
    assert.deepStrictEqual(
      findAll(document.documentElement, "p").map((el) => el.textContent),
      ["loaded"],
    )
    assert.deepStrictEqual(
      findAll(document.documentElement, "li").map((el) => el.textContent),
      ["a", "b"],
    )
  })

  test("what an async function resolves to is checked against the content model", () => {
    // @ts-expect-error an <li> is not flow content, so it cannot go in <main>
    assert.ok(main(async () => li("x")))
  })
})

isolated("syncify-ssr-skipped-sources", () => {
  const { html, head, body, main, div, p } = elementFactory

  test("a source that fails with skruvSSRSkipped stays empty and does not block hydration", async () => {
    const skipped = () =>
      Object.assign(new Error("dynamic import of ./lazy.js is not run"), {
        skruvSSRSkipped: true,
      })
    const Lazy = () => Promise.reject(skipped()).then(() => p("never"))
    const LazyGen = async function* () {
      yield p("first")
      throw skipped()
    }
    const dom = syncify(
      html(head(), body(main(p("before"), div(Lazy), div(LazyGen)))),
    )
    await hydrationPromise
    render(dom)
    await wait(0)
    assert.deepStrictEqual(
      findAll(document.documentElement, "div").map(
        (el) => el.childNodes.length,
      ),
      [0, 1],
    )
    assert.deepStrictEqual(
      findAll(document.documentElement, "p").map((el) => el.textContent),
      ["before", "first"],
    )
  })
})

isolated("syncify-sibling-rerender", () => {
  const { html, head, body, main, section, div, p, span } = elementFactory
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await wait(0)
    }
  }
  /**
   * Count the diffs of `el`: render reads an element's attribute names once
   * each time it diffs it.
   * @param {unknown} el
   */
  const countDiffs = (el) => {
    const node = /** @type {any} */ (el)
    const original = node.getAttributeNames.bind(node)
    const counter = { n: 0 }
    node.getAttributeNames = () => {
      counter.n++
      return original()
    }
    return counter
  }

  test("an async child that yields does not re-diff its unchanged siblings", async () => {
    const state = createState({ n: 0 })
    const Count = async function* () {
      for await (const s of state) {
        yield span(`n=${s.n}`)
      }
    }
    const dom = syncify(
      html(
        head(),
        body(main(p({ class: "a" }, span("static")), div("other"), Count)),
      ),
    )
    await hydrationPromise
    render(dom)
    await settle()
    const [sibling] = findAll(document.documentElement, "p")
    const [inner] = findAll(sibling, "span")
    const [other] = findAll(document.documentElement, "div")
    const diffs = [countDiffs(sibling), countDiffs(inner), countDiffs(other)]
    state.n = 1
    await settle()
    state.n = 2
    await settle()
    assert.deepStrictEqual(
      diffs.map((d) => d.n),
      [0, 0, 0],
    )
    assert.strictEqual(
      findAll(document.documentElement, "main")[0]?.textContent,
      "staticothern=2",
    )
  })

  test("a skipped sibling's own async children still update it", async () => {
    reset()
    const state = createState({ a: 0, b: 0 })
    const A = async function* () {
      for await (const a of state.getGenerator("a")) {
        yield span(`a=${a}`)
      }
    }
    const B = async function* () {
      for await (const b of state.getGenerator("b")) {
        yield span(`b=${b}`)
      }
    }
    const dom = syncify(html(head(), body(main(section(A), B))))
    await hydrationPromise
    render(dom)
    await settle()
    state.a = 1
    state.b = 1
    await settle()
    state.b = 2
    await settle()
    state.a = 3
    await settle()
    assert.strictEqual(
      findAll(document.documentElement, "main")[0]?.textContent,
      "a=3b=2",
    )
  })

  test("rendering the tree again from the top diffs every element", async () => {
    reset()
    const dom = syncify(html(head(), body(main(p({ class: "a" }, "text")))))
    await hydrationPromise
    render(dom)
    const [el] = findAll(document.documentElement, "p")
    el?.setAttribute("class", "changed by hand")
    el?.appendChild(mini(document.createTextNode("extra")))
    const diffs = countDiffs(el)
    render(dom)
    assert.strictEqual(diffs.n, 1)
    assert.strictEqual(el?.textContent, "text")
  })
})

isolated("syncify-errors", () => {
  const { html, head, body, main, section, div, p } = elementFactory
  const settle = async () => {
    for (let i = 0; i < 4; i++) {
      await wait(0)
    }
  }
  const text = () => findAll(document.documentElement, "main")[0]?.textContent
  /**
   * Run `fn` and collect the unhandled rejections it causes (the test
   * runner's own listener, which fails the test, is detached meanwhile).
   * @param {() => Promise<void>} fn
   */
  const unhandled = async (fn) => {
    const proc = globalThis.process
    /** @type {unknown[]} */
    const errors = []
    /** @param {unknown} error */
    const listener = (error) => errors.push(error)
    const runner = proc.listeners("unhandledRejection")
    proc.removeAllListeners("unhandledRejection")
    proc.on("unhandledRejection", listener)
    try {
      await fn()
      await settle()
    } finally {
      proc.off("unhandledRejection", listener)
      for (const l of runner) {
        proc.on("unhandledRejection", l)
      }
    }
    return errors.map((e) => /** @type {Error} */ (e).message)
  }

  test("a component that throws before its first result does not block hydration", async () => {
    const Bad = async function* () {
      yield* []
      throw new Error("boom")
    }
    const errors = await unhandled(async () => {
      const dom = syncify(html(head(), body(main(p("ok"), div(Bad)))))
      await Promise.race([
        hydrationPromise,
        wait(100).then(() => assert.fail("hydrationPromise did not resolve")),
      ])
      render(dom)
    })
    assert.deepStrictEqual(errors, ["boom"]) // still reported
    assert.strictEqual(text(), "ok")
  })

  test("skruvOnError on the element that holds it shows a fallback", async () => {
    reset()
    const state = createState({ n: 0 })
    const Flaky = async function* () {
      for await (const s of state) {
        if (s.n === 2) {
          throw new Error("bad n")
        }
        yield p(`n=${s.n}`)
      }
    }
    /** @type {unknown[]} */
    const seen = []
    const errors = await unhandled(async () => {
      const dom = syncify(
        html(
          head(),
          body(
            main(
              div(
                {
                  skruvOnError: (/** @type {unknown} */ error) => {
                    seen.push(error)
                    return p(`failed: ${/** @type {Error} */ (error).message}`)
                  },
                },
                Flaky,
              ),
            ),
          ),
        ),
      )
      await hydrationPromise
      render(dom)
      await settle()
      state.n = 1
      await settle()
      assert.strictEqual(text(), "n=1")
      state.n = 2
    })
    assert.deepStrictEqual(errors, [])
    assert.strictEqual(seen.length, 1)
    assert.strictEqual(text(), "failed: bad n")
    const [el] = findAll(document.documentElement, "div")
    assert.deepStrictEqual(el?.getAttributeNames(), [])
  })

  test("the nearest skruvOnError above it handles a nested component", async () => {
    reset()
    /** @type {string[]} */
    const handledBy = []
    /** @param {string} name */
    const handler = (name) => () => {
      handledBy.push(name)
      return p(`fallback from ${name}`)
    }
    const Bad = async () => {
      await wait(1)
      throw new Error("rejected")
    }
    const Outer = async function* () {
      yield section(p("outer"), div(Bad))
    }
    const errors = await unhandled(async () => {
      const dom = syncify(
        html(
          head(),
          body(
            { skruvOnError: handler("body") },
            main({ skruvOnError: handler("main") }, Outer),
          ),
        ),
      )
      await hydrationPromise
      render(dom)
      await wait(10)
    })
    assert.deepStrictEqual(errors, [])
    assert.deepStrictEqual(handledBy, ["main"])
    assert.strictEqual(text(), "outerfallback from main")
  })

  test("a skruvOnError handler that throws does not block hydration", async () => {
    reset()
    const Bad = async function* () {
      yield* []
      throw new Error("boom")
    }
    const errors = await unhandled(async () => {
      const dom = syncify(
        html(
          head(),
          body(
            main(
              p("ok"),
              div(
                {
                  skruvOnError: () => {
                    throw new Error("handler failed")
                  },
                },
                Bad,
              ),
            ),
          ),
        ),
      )
      await Promise.race([
        hydrationPromise,
        wait(100).then(() => assert.fail("hydrationPromise did not resolve")),
      ])
      render(dom)
    })
    assert.deepStrictEqual(errors, ["handler failed"]) // reported, not lost
    assert.strictEqual(text(), "ok")
  })

  /**
   * A source shown in two places, one under a skruvOnError and one not, in
   * either order.
   * @param {boolean} handledFirst
   */
  const twoPlaces = async (handledFirst) => {
    reset()
    const Bad = async function* () {
      await wait(1)
      yield* []
      throw new Error("boom")
    }
    const handled = section({ skruvOnError: () => p("fallback") }, Bad)
    const bare = div(Bad)
    const errors = await unhandled(async () => {
      const dom = syncify(
        html(
          head(),
          body(main(...(handledFirst ? [handled, bare] : [bare, handled]))),
        ),
      )
      render(dom)
      await Promise.race([
        hydrationPromise,
        wait(100).then(() => assert.fail("hydrationPromise did not resolve")),
      ])
      await wait(10)
    })
    assert.deepStrictEqual(errors, ["boom"]) // the place without a handler reports it
    assert.strictEqual(
      findAll(document.documentElement, "section")[0]?.textContent,
      "fallback",
    )
  }

  test("a source in several places: every place with a handler shows its fallback (handled place first)", () =>
    twoPlaces(true))

  test("a source in several places: every place with a handler shows its fallback (handled place last)", () =>
    twoPlaces(false))
})

isolated("syncify-custom-elements", () => {
  const { html, head, body, "test-picker": testPicker, div } = elementFactory

  test("a function prop on a custom element is passed on, not called as a component", async () => {
    reset()
    let calls = 0
    const onPick = () => {
      calls++
      return "called"
    }
    const asyncLoad = async () => {
      calls++
      return "called"
    }
    const dom = syncify(
      html(head(), body(testPicker({ pick: onPick, load: asyncLoad }))),
    )
    await hydrationPromise
    render(dom)
    const [el] = findAll(document.documentElement, "test-picker")
    const props = /** @type {any} */ (el)
    assert.strictEqual(calls, 0)
    assert.strictEqual(props.pick, onPick)
    assert.strictEqual(props.load, asyncLoad)
    // A function is a property only: no function source in the markup
    assert.deepStrictEqual(el?.getAttributeNames(), [])
  })

  test("a function attribute on a plain element is still a component", async () => {
    reset()
    const dom = syncify(
      html(head(), body(div(/** @type {any} */ ({ title: () => "from fn" })))),
    )
    await hydrationPromise
    render(dom)
    const [el] = findAll(document.documentElement, "div")
    assert.strictEqual(el?.getAttribute("title"), "from fn")
  })

  test("an async source as a custom element prop is still resolved", async () => {
    reset()
    const dom = syncify(
      html(head(), body(testPicker({ label: Promise.resolve("ready") }))),
    )
    await hydrationPromise
    render(dom)
    const [el] = findAll(document.documentElement, "test-picker")
    assert.strictEqual(/** @type {any} */ (el).label, "ready")
  })
})
