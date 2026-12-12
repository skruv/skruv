import "../utils/minidom.js"
import assert from "node:assert"
import { existsSync } from "node:fs"
import fs from "node:fs/promises"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated from "./isolated.js"

isolated("render", () => {
  const { html, body } = elementFactory

  test("simple render", async () => {
    render(html(body("test")))
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes[0].textContent,
      "test",
    )
  })
})

isolated("render_deep", () => {
  const { html, body, div } = elementFactory

  test("render deep elements", async () => {
    render(html(body(div(div(div("deep"))))))
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes[0].childNodes[0]
        .childNodes[0].childNodes[0].textContent,
      "deep",
    )
  })
})

isolated("render_wide", () => {
  const { html, body, div } = elementFactory

  test("render multiple elements", async () => {
    render(
      html(
        body(
          div(div("wide1")),
          div(div("wide2")),
          div(div("wide3")),
          div(div("wide4")),
          div(div("wide5")),
          div(div("wide6")),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes[5].childNodes[0]
        .childNodes[0].textContent,
      "wide6",
    )
  })
})

isolated("root-text", () => {
  const { skruvText } = elementFactory

  test("root-text", async () => {
    render(
      skruvText(`
User-agent: *
Allow: /
`),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      `
User-agent: *
Allow: /
`,
    )
  })
})

isolated("switch_type", () => {
  const { body, div, html, hr } = elementFactory

  test("switch type", async () => {
    const sub = createState({ elem: 0 })
    render(
      syncify(
        html(
          body(async function* () {
            for await (const state of sub) {
              if (state.elem === 0) {
                yield hr()
              }
              if (state.elem === 1) {
                yield [div({ "data-test": "hello" }), div()]
              }
              if (state.elem === 2) {
                yield [div({ "data-test": undefined })]
              }
              if (state.elem === 3) {
                yield []
              }
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><hr/></body></html>",
    )
    sub.elem = 1
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><div data-test="hello"></div><div></div></body></html>',
    )
    sub.elem = 2
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div></div></body></html>",
    )
    sub.elem = 3
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body></body></html>",
    )
  })
})

isolated("falsy-text", () => {
  const { html, body, p, span } = elementFactory

  test("0 and empty strings render as text; booleans, null and undefined render nothing", () => {
    render(
      html(
        body(
          p(0),
          p(""),
          p(false),
          p(null),
          p(undefined),
          p(true),
          span(0, "|", ""),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>0</p><p></p><p></p><p></p><p></p><p></p><span>0|</span></body></html>",
    )
    const spanNode = document.documentElement.childNodes[0].childNodes[6]
    assert.strictEqual(spanNode.childNodes.length, 3)
    // switching between 0 and other values updates the same text node
    render(html(body(p(1))))
    render(html(body(p(0))))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>0</p></body></html>",
    )
  })

  test("a state value of 0 renders through getGenerator", async () => {
    const state = createState({ count: 0 })
    render(syncify(html(body(p("Count: ", state.getGenerator("count"))))))
    await hydrationPromise
    await new Promise((resolve) => setTimeout(resolve, 1))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>Count: 0</p></body></html>",
    )
    state.count = 2
    await new Promise((resolve) => setTimeout(resolve, 1))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>Count: 2</p></body></html>",
    )
    state.count = 0
    await new Promise((resolve) => setTimeout(resolve, 1))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>Count: 0</p></body></html>",
    )
  })
})

isolated("escaping", () => {
  const { body, script, html, style, head, div } = elementFactory

  test("minidom escaping", async () => {
    render(
      html(
        head(
          style(`
        <script>script inside style</script>
        <style>style inside style</style>
        Ending style tag inside style: </style>
        `),
        ),
        body(
          script(
            {
              type: `
          newlines inside attribute
          special chars inside attribute: <>"&'
          <script>script inside attribute</script>
          <style>style inside attribute</style>
        `,
            },
            `
          <script>script inside script</script>
          <style>style inside script</style>
          special chars: <>"&'
          ending script tag inside script: </script>
        `,
          ),
          div(`
        <script>script inside div</script>
        <style>style inside div</style>
        special chars: <>"&'
        ending div tag inside div: </div>
      `),
        ),
      ),
    )

    assert.equal(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><head><style>\n        <script>script inside style</script>\n        <style>style inside style<\\/style>\n        Ending style tag inside style: <\\/style>\n        </style></head><body><script type="&#13;          newlines inside attribute&#13;          special chars inside attribute: &lt;&gt;&quot;&amp;&apos;&#13;          &lt;script&gt;script inside attribute&lt;/script&gt;&#13;          &lt;style&gt;style inside attribute&lt;/style&gt;&#13;        ">\n          <script>script inside script<\\/script>\n          <style>style inside script</style>\n          special chars: <>"&\'\n          ending script tag inside script: <\\/script>\n        </script><div>\n        &lt;script&gt;script inside div&lt;/script&gt;\n        &lt;style&gt;style inside div&lt;/style&gt;\n        special chars: &lt;&gt;"&amp;\'\n        ending div tag inside div: &lt;/div&gt;\n      </div></body></html>',
    )
  })

  // The fixture is kept in the repository but not published with the package
  const blnsFile = new URL("./blns.json", import.meta.url)
  test("naughty strings are escaped in attributes and text", {
    skip: !existsSync(blnsFile) && "tests/blns.json is not published",
  }, async () => {
    // Test against https://github.com/minimaxir/big-list-of-naughty-strings to check for injection attacks, both in attributes and text content
    const blns = JSON.parse((await fs.readFile(blnsFile)).toString())
    for (const str of blns) {
      render(div({ "data-str": str.orig }, str.orig))
      assert.equal(
        document.documentElement.innerHTML,
        `<div data-str="${str.attr}">${str.inline}</div>`,
      )
    }
  })
})

isolated("errors", () => {
  const { body, div, html } = elementFactory

  test("errors", async () => {
    const sub = createState({ elem: 0 })
    render(
      syncify(
        html(
          body(async function* () {
            try {
              yield* (async function* () {
                for await (const state of sub) {
                  if (state.elem === 0) {
                    yield div()
                  }
                  if (state.elem === 1) {
                    throw new Error("Oh no")
                  }
                }
              })()
            } catch (e) {
              if (e instanceof Error) {
                yield div({ class: "error" }, `${e?.message}!`)
              }
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div></div></body></html>",
    )
    sub.elem = 1
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><div class="error">Oh no!</div></body></html>',
    )
    assert.throws(() => {
      render(
        html(),
        document.createElementNS("http://www.w3.org/1999/xhtml", "div"),
      )
    })
  })
})

isolated("lifecycle", () => {
  const { html, body, div, p } = elementFactory
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

  test("a component replaced by another element with the same tag stops and cleans up", async () => {
    const state = createState({ show: true, n: 0 })
    /** @type {string[]} */
    const log = []
    const counter = async function* () {
      try {
        for await (const s of state) {
          yield p(`n=${s.n}`)
        }
      } finally {
        log.push("cleanup")
      }
    }
    render(
      syncify(
        html(
          body(async function* () {
            for await (const s of state) {
              // both branches are a div, so the same DOM element is reused
              yield s.show ? div(counter) : div("gone")
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    await tick()
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div><p>n=0</p></div></body></html>",
    )
    state.show = false
    await tick()
    state.n = 1 // the old counter wakes up: it must not overwrite "gone"
    await tick()
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div>gone</div></body></html>",
    )
    assert.deepStrictEqual(log, ["cleanup"])
  })
})

isolated("custom-element", () => {
  const {
    html,
    body,
    "test-elem": testElem,
    "test-elem2": testElem2,
    "test-elem3": testElem3,
  } = elementFactory

  test("render custom elements, without type errors", async () => {
    render(
      html(
        body(
          testElem(
            {
              "data-testattribute": "test",
            },
            testElem2("test"),
            testElem3(),
          ),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><test-elem data-testattribute="test"><test-elem2>test</test-elem2><test-elem3></test-elem3></test-elem></body></html>',
    )
  })

  test("a new object or array prop reaches the custom element", () => {
    /** @param {unknown} data @param {unknown} list */
    const tree = (data, list) => html(body(testElem({ data, list })))
    render(tree({ a: 1 }, [1]))
    const el = /** @type {any} */ (document.documentElement.childNodes[0])
      ?.childNodes[0]
    assert.deepStrictEqual(el.data, { a: 1 })
    assert.deepStrictEqual(el.list, [1])
    const next = { a: 2 }
    render(tree(next, [1, 2]))
    assert.strictEqual(el.data, next)
    assert.deepStrictEqual(el.list, [1, 2])
  })

  test("the same object prop is not set again", () => {
    const data = { a: 1 }
    render(html(body(testElem({ data }))))
    const el = /** @type {any} */ (document.documentElement.childNodes[0])
      ?.childNodes[0]
    let sets = 0
    let value = el.data
    Object.defineProperty(el, "data", {
      get: () => value,
      set: (v) => {
        sets++
        value = v
      },
    })
    render(html(body(testElem({ data }))))
    assert.strictEqual(sets, 0)
  })
})

isolated("custom-events", () => {
  const { html, body, div } = elementFactory

  // The "todo-added" event is declared for the type checker in tests/custom-events.types.ts
  test("handlers for custom events are attached and called", () => {
    /** @type {(EventTarget | null)[]} */
    const targets = []
    /** @type {unknown[]} */
    const details = []
    render(
      html(
        body(
          div({
            "ontodo-added": (e) => {
              targets.push(e.currentTarget)
              details.push([e.type, e.detail])
            },
          }),
        ),
      ),
    )
    const el = document.documentElement.childNodes[0].childNodes[0]
    el.dispatchEvent(new CustomEvent("todo-added", { detail: { id: 1 } }))
    assert.deepStrictEqual(targets, [el])
    // the handler gets the event itself, not a copy
    assert.deepStrictEqual(details, [["todo-added", { id: 1 }]])
  })
})

isolated("skruvAfterCreate", () => {
  const { html, body, div, p } = elementFactory

  test("runs once per element, not on every render with a new function", async () => {
    /** @type {unknown[]} */
    const calls = []
    const tree = /** @param {number} n */ (n) =>
      html(
        body(
          div(
            {
              skruvAfterCreate: (/** @type {Element} */ el) => {
                calls.push(el)
              },
            },
            `${n}`,
          ),
        ),
      )
    render(tree(1))
    render(tree(2))
    render(tree(3))
    await wait(0)
    assert.strictEqual(calls.length, 1)
    // A new element (different tag in that slot, then back) runs it again
    render(html(body(p("x"))))
    render(tree(4))
    await wait(0)
    assert.strictEqual(calls.length, 2)
    assert.notStrictEqual(calls[0], calls[1])
  })
})

isolated("browser mode", () => {
  const { html, body, div, p, skruvComment, skruvHeader, skruvText } =
    elementFactory

  /**
   * Runs the test as in a browser: minidom marks every render as SSR.
   * @param {import("node:test").TestContext} t
   */
  const asBrowser = (t) => {
    globalThis.isSkruvSSR = false
    t.after(() => {
      globalThis.isSkruvSSR = true
    })
  }

  test("SSR-only elements are skipped in the browser", (t) => {
    asBrowser(t)
    render(
      html(
        body(
          p("a"),
          skruvComment("comment"),
          skruvHeader({ name: "X-Test", value: "1" }),
          skruvText(div("raw")),
          p("b"),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>a</p><p>b</p></body></html>",
    )
  })

  test("a skruvText given to render itself renders its content, and can re-render", (t) => {
    asBrowser(t)
    const section = document.createElement("section")
    const container = document.createElement("div")
    section.appendChild(container)
    const vnode = skruvText(div("inside"))
    render(vnode, container)
    assert.strictEqual(container.textContent, "inside")
    // re-rendering is possible while it is in place, not once it is removed
    assert.strictEqual(vnode.r?.(), true)
    section.removeChild(container)
    assert.strictEqual(vnode.r?.(), false)
  })

  test("a vnode's re-render gives up once another vnode owns its element", () => {
    const section = document.createElement("section")
    const container = document.createElement("div")
    section.appendChild(container)
    const first = div("first")
    first.r = () => true // re-renderable, as syncify marks async parts
    render(first, container)
    assert.strictEqual(first.r(), true)
    render(div("second"), container)
    assert.strictEqual(first.r(), false)
    assert.strictEqual(container.textContent, "second")
  })
})

isolated("render_unsyncified", () => {
  const { html, head, body, style, div } = elementFactory

  test("async children without syncify throw an error that names the cause", () => {
    const cases = [
      [
        html(head(style(async function* cssText() {})), body()),
        "cannot render function cssText in style: syncify the tree first",
      ],
      [
        html(body(div(async () => "x"))),
        "cannot render function in div: syncify the tree first",
      ],
      [
        html(body(div(Promise.resolve("x")))),
        "cannot render [object Promise] in div: syncify the tree first",
      ],
      [
        html(body(div((async function* () {})()))),
        "cannot render [object AsyncGenerator] in div: syncify the tree first",
      ],
      [
        // @ts-expect-error: a child render cannot draw is the point of this test
        html(body(div(new Date(0)))),
        "cannot render [object Date] in div: syncify the tree first",
      ],
    ]
    for (const [tree, message] of /** @type {[unknown, string][]} */ (cases)) {
      assert.throws(() => render(tree), { name: "TypeError", message })
    }
    const root = async function App() {}
    assert.throws(() => render(root), {
      name: "TypeError",
      message:
        /^cannot render function App in (#?document): syncify the tree first$/,
    })
  })
})
