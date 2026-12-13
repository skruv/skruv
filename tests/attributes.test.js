import "../utils/minidom.js"
import assert from "node:assert"
import { readFile } from "node:fs/promises"
import { mock, test } from "node:test"
import { runInNewContext } from "node:vm"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

isolated("attr-omit", () => {
  const { div, input, select, option } = elementFactory

  /** @param {string} n */
  const $$ = (n) => findAll(document.documentElement, n)

  test("checked/selected/value: omit-then-re-add with the same value restores the attribute", () => {
    let step = 1
    const makeTree = () =>
      step === 2
        ? div(
            input({ id: "cb", type: "checkbox" }),
            input({ id: "tx", type: "text" }),
            select(
              { id: "sel" },
              option({ value: "1" }),
              option({ value: "2" }),
            ),
          )
        : div(
            input({ id: "cb", type: "checkbox", checked: true }),
            input({ id: "tx", type: "text", value: "x" }),
            select(
              { id: "sel" },
              option({ value: "1", selected: true }),
              option({ value: "2" }),
            ),
          )
    render(makeTree())
    const cb = $$("input")[0]
    const tx = $$("input")[1]
    const opt1 = $$("option")[0]
    assert.strictEqual(cb.getAttribute("checked"), "")
    assert.strictEqual(tx.getAttribute("value"), "x")
    assert.strictEqual(opt1.getAttribute("selected"), "")
    // omit all three (minidom's getAttribute returns undefined for missing attributes)
    step = 2
    render(makeTree())
    assert.strictEqual(cb.getAttribute("checked"), null)
    assert.strictEqual(tx.getAttribute("value"), null)
    assert.strictEqual(opt1.getAttribute("selected"), null)
    // re-add the same values
    step = 3
    render(makeTree())
    assert.strictEqual(cb, $$("input")[0])
    assert.strictEqual(cb.getAttribute("checked"), "")
    assert.strictEqual(tx.getAttribute("value"), "x")
    assert.strictEqual(opt1.getAttribute("selected"), "")
  })
})

isolated("boolean-attributes", () => {
  const { html, body, button, input, video, div } = elementFactory

  test("boolean attributes: true sets an empty attribute, false removes it", () => {
    /** @param {boolean} on */
    const tree = (on) =>
      html(
        body(
          button({ disabled: on }, "b"),
          input({ type: "checkbox", checked: on, required: on }),
          video({ muted: on, autoplay: on, controls: on }),
        ),
      )
    render(tree(false))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><button>b</button><input type="checkbox"/><video></video></body></html>',
    )
    render(tree(true))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><button disabled="">b</button><input type="checkbox" checked="" required=""/><video muted="" autoplay="" controls=""></video></body></html>',
    )
    render(tree(false))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><button>b</button><input type="checkbox"/><video></video></body></html>',
    )
  })

  test("checked and muted also set the live property", () => {
    render(
      html(
        body(
          input({ type: "checkbox", checked: true }),
          video({ muted: true }),
        ),
      ),
    )
    const [cb, vid] = mini(document.documentElement).childNodes[0].childNodes
    assert.strictEqual(cb.checked, true)
    assert.strictEqual(vid.muted, true)
    render(
      html(
        body(
          input({ type: "checkbox", checked: false }),
          video({ muted: false }),
        ),
      ),
    )
    assert.strictEqual(cb.checked, false)
    assert.strictEqual(vid.muted, false)
  })

  test("an unchanged value, checked or muted resets what the user changed", () => {
    const tree = () =>
      html(
        body(
          input({ type: "text", value: "" }),
          input({ type: "checkbox", checked: false }),
          video({ muted: true }),
        ),
      )
    render(tree())
    const [tx, cb, vid] = mini(document.documentElement).childNodes[0]
      .childNodes
    // The user types, ticks and unmutes; the next render passes the same values
    tx.value = "typed"
    cb.checked = true
    vid.muted = false
    render(tree())
    assert.strictEqual(tx.value, "")
    assert.strictEqual(cb.checked, false)
    assert.strictEqual(vid.muted, true)
  })

  test("a live property that already matches is not written again", () => {
    render(html(body(input({ type: "text", value: 0 }))))
    const tx = mini(document.documentElement).childNodes[0].childNodes[0]
    let writes = 0
    let current = tx.value
    Object.defineProperty(tx, "value", {
      configurable: true,
      get: () => current,
      set: (v) => {
        writes++
        current = v
      },
    })
    current = "0" // a browser reads a number value back as text
    render(html(body(input({ type: "text", value: 0 }))))
    assert.strictEqual(writes, 0)
  })

  test("a number value is compared with the field by number, so typing is kept", () => {
    const tree = (/** @type {number} */ value) =>
      html(body(input({ type: "number", value })))
    render(tree(1))
    const tx = mini(document.documentElement).childNodes[0].childNodes[0]
    // The user types on; the app stores valueAsNumber, which loses the text
    tx.value = "1.0"
    render(tree(1))
    assert.strictEqual(tx.value, "1.0")
    tx.value = "1.50"
    render(tree(1.5)) // a changed value that the field already shows
    assert.strictEqual(tx.value, "1.50")
    // An empty or partial number field is NaN, as valueAsNumber gives
    tx.value = ""
    render(tree(Number.NaN))
    assert.strictEqual(tx.value, "")
    render(tree(Number.NaN))
    assert.strictEqual(tx.value, "")
    // Empty is not 0: the tree still wins over a different number
    render(tree(0))
    assert.strictEqual(`${tx.value}`, "0")
    tx.value = ""
    render(tree(0))
    assert.strictEqual(`${tx.value}`, "0")
    tx.value = "7"
    render(tree(0))
    assert.strictEqual(`${tx.value}`, "0")
  })

  test("value: undefined or null leaves what the user typed", () => {
    for (const value of [undefined, null]) {
      // A new element each time: a change from undefined to null is a change
      render(html(body(div(), input({ type: "text", value }))))
      render(html(body(input({ type: "text", value }))))
      const tx = mini(document.documentElement).childNodes[0].childNodes[0]
      tx.value = "typed"
      render(html(body(input({ type: "text", value }))))
      assert.strictEqual(tx.value, "typed", String(value))
    }
  })

  test("an invalid attribute name throws, like in a browser", () => {
    for (const name of ["x onmouseover=alert(1) y", "a/b", "a>b", "", "a\tb"]) {
      assert.throws(
        () => render(html(body(div({ [name]: "1" })))),
        { name: "InvalidCharacterError" },
        JSON.stringify(name),
      )
    }
    // Names the DOM accepts still work
    render(
      html(body(div(/** @type {any} */ ({ "a:b": "1", "1a": "2", é: "3" })))),
    )
  })

  test("an on* key with a text, number or true value throws a clear error", () => {
    for (const attrs of [{ only: "yes" }, { one: 1 }, { onclick: true }]) {
      assert.throws(
        () => render(html(body(div(/** @type {any} */ (attrs))))),
        {
          name: "TypeError",
          message: /keys starting with "on" are event listeners/,
        },
        JSON.stringify(attrs),
      )
    }
    // Functions, listener objects and values that remove the listener still work
    const listener = { handleEvent: () => {} }
    for (const value of [() => {}, listener, null, undefined, false]) {
      render(html(body(div(/** @type {any} */ ({ onclick: value })))))
    }
  })

  test('attributes where "false" is a value keep it', () => {
    render(
      html(
        body(
          div({
            "aria-expanded": false,
            spellcheck: false,
            "data-flag": false,
          }),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><div aria-expanded="false" spellcheck="false" data-flag="false"></div></body></html>',
    )
  })

  test("null and false remove other attributes, as they render nothing as children", () => {
    /** @param {boolean} on */
    const tree = (on) =>
      html(
        body(
          div({
            class: on && "active",
            title: on ? "t" : null,
            id: on ? "x" : undefined,
            contenteditable: on ? "true" : false,
            draggable: on ? "true" : false,
          }),
        ),
      )
    render(tree(false))
    const empty =
      '<!DOCTYPE html><html><body><div contenteditable="false" draggable="false"></div></body></html>'
    assert.strictEqual(document.documentElement.innerHTML, empty)
    render(tree(true))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><div contenteditable="true" draggable="true" class="active" title="t" id="x"></div></body></html>',
    )
    render(tree(false))
    assert.strictEqual(document.documentElement.innerHTML, empty)
  })

  test('the text "null" or "false" changing to null or false removes the attribute', () => {
    /** @param {string | null | false} v */
    const tree = (v) => html(body(div({ title: v })))
    render(tree("null"))
    render(tree(null))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div></div></body></html>",
    )
    render(tree("false"))
    render(tree(false))
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div></div></body></html>",
    )
  })

  test("the boolean attribute set in skruv.js matches the attributes typed as boolean", async () => {
    const types = await readFile(
      new URL("../utilityTypes.ts", import.meta.url),
      "utf8",
    )
    const core = await readFile(new URL("../skruv.js", import.meta.url), "utf8")
    // Typed as exactly boolean: these get on/off semantics at runtime. aria-* and
    // spellcheck are "true"/"false" keyword attributes, written as strings.
    const typed = new Set(
      [...types.matchAll(/^\s+'([\w-]+)'\?: boolean \| undefined$/gm)]
        .map((m) => m[1])
        .filter((name) => !name.startsWith("aria-") && name !== "spellcheck"),
    )
    const list = core.match(
      /const booleanAttributes = new Set\(\s*"([^"]+)"/,
    )?.[1]
    assert.ok(list, "booleanAttributes not found in skruv.js")
    assert.deepStrictEqual([...typed].sort(), list.split(" ").sort())
  })
})

isolated("listener-rebind", () => {
  const { div, button } = elementFactory

  /** @param {string} n */
  const $$ = (n) => findAll(document.documentElement, n)

  test("listener rebind: same-source new capture, changed source, and removal", () => {
    let snap = 0
    let step = 1
    /** @type {string[]} */
    const fired = []
    const makeTree = () => {
      const aSnap = snap // snapshot at render time: same source, different capture
      return div(
        button({ id: "a", onclick: () => fired.push(`A:${aSnap}`) }, "A"),
        step === 1
          ? button({ id: "b", onclick: () => fired.push("B1") }, "B")
          : button({ id: "b", onclick: () => fired.push("B2") }, "B"),
        step === 1
          ? button({ id: "c", onclick: () => fired.push("C") }, "C")
          : button({ id: "c" }, "C"),
      )
    }
    render(makeTree())
    const [a1, b1, c1] = $$("button")
    snap = 1
    step = 2
    render(makeTree())
    const [a2, b2, c2] = $$("button")
    assert.strictEqual(a2, a1)
    assert.strictEqual(b2, b1)
    assert.strictEqual(c2, c1)
    // A: same source, different captured value → rebound to the new closure
    a2.dispatchEvent({ type: "click" })
    // B: different source → old listener swapped for the new one
    b2.dispatchEvent({ type: "click" })
    // C: handler removed → nothing attached
    c2.dispatchEvent({ type: "click" })
    assert.deepStrictEqual(fired, ["A:1", "B2"])
    assert.strictEqual(a2.eventListeners.click.length, 1)
    assert.strictEqual(b2.eventListeners.click.length, 1)
    assert.strictEqual(c2.eventListeners.click, undefined)
  })

  test("listener with unchanged identity is not duplicated", () => {
    const handler = () => {}
    const makeTree = () => div(button({ id: "a", onclick: handler }, "A"))
    render(makeTree())
    const before = $$("button")[0]
    render(makeTree())
    const after = $$("button")[0]
    assert.strictEqual(after, before)
    assert.strictEqual(after.eventListeners.click.length, 1)
  })
})

isolated("attributes-other-realms", () => {
  const { html, body, div, ul } = elementFactory

  test("an attributes object made in another realm is used as attributes", () => {
    // e.g. JSON fetched during SSR (the server's realm) or from an iframe
    const attrs = runInNewContext('({ id: "x", class: "y", "data-n": 1 })')
    assert.notStrictEqual(attrs.constructor, Object) // really from another realm
    render(html(body(div(attrs, "text"))))
    const [el] = findAll(document.documentElement, "div")
    assert.strictEqual(el?.getAttribute("id"), "x")
    assert.strictEqual(el?.getAttribute("class"), "y")
    assert.strictEqual(el?.getAttribute("data-n"), "1")
    assert.strictEqual(el?.textContent, "text")
  })

  test("an array of children is still flattened, not taken as attributes", () => {
    // an array of children is flattened, not taken as attributes
    render(html(body(ul([elementFactory.li("a"), elementFactory.li("b")]))))
    assert.strictEqual(findAll(document.documentElement, "li").length, 2)
  })

  test("a style object warns once that style needs CSS text", () => {
    const { html, body } = elementFactory
    const warn = mock.method(console, "warn", () => {})
    try {
      render(html(body(div({ id: "s", style: "color: red" }, "x"))))
      assert.strictEqual(warn.mock.callCount(), 0)
      // @ts-expect-error: the types accept only CSS text
      render(html(body(div({ id: "s", style: { color: "red" } }, "x"))))
      // @ts-expect-error: the types accept only CSS text
      render(html(body(div({ id: "s", style: { color: "blue" } }, "x"))))
      assert.strictEqual(warn.mock.callCount(), 1)
      assert.match(
        String(warn.mock.calls[0]?.arguments[0]),
        /^style needs CSS text, not an object/,
      )
      const [el] = findAll(document.documentElement, "div")
      assert.strictEqual(el.getAttribute("style"), "[object Object]")
    } finally {
      warn.mock.restore()
    }
  })

  test("camelCase names on HTML elements are dropped on the server too, as in a browser", () => {
    const { html, body, svg } = elementFactory
    const tree = () =>
      html(
        body(
          // @ts-expect-error: the types accept only lowercase names
          div({ id: "d", tabIndex: 0, "data-fooBar": 1, tabindex: 2 }, "x"),
          svg({ viewBox: "0 0 1 1" }),
        ),
      )
    render(tree())
    render(tree())
    const [el] = findAll(document.documentElement, "div")
    assert.deepStrictEqual(el.getAttributeNames(), ["id", "tabindex"])
    assert.strictEqual(el.getAttribute("tabindex"), "2")
    // SVG keeps the case
    const [image] = findAll(document.documentElement, "svg")
    assert.deepStrictEqual(image.getAttributeNames(), ["viewBox"])
  })
})

isolated("attributes from several objects", () => {
  const { div, p } = elementFactory

  test("plain objects at the start of the children are merged, later ones winning", () => {
    render(
      div(
        { id: "a", class: "one", title: "kept" },
        // @ts-expect-error: the types allow later attributes only from an async child
        { class: "two", lang: "en" },
        p("text"),
      ),
      document.documentElement,
    )
    const el = mini(document.documentElement)
    assert.strictEqual(el.getAttribute("id"), "a")
    assert.strictEqual(el.getAttribute("class"), "two")
    assert.strictEqual(el.getAttribute("title"), "kept")
    assert.strictEqual(el.getAttribute("lang"), "en")
    assert.strictEqual(el.textContent, "text")
    // A later render without the second object drops what only it set
    render(div({ id: "a", class: "one" }, p("text")), document.documentElement)
    assert.strictEqual(el.getAttribute("class"), "one")
    assert.strictEqual(el.getAttribute("lang"), null)
    assert.strictEqual(el.getAttribute("title"), null)
  })

  test("a plain object after content is still not renderable", () => {
    assert.throws(
      () =>
        render(
          // @ts-expect-error: attributes come before content
          div({ id: "a" }, p("text"), { class: "late" }),
          document.documentElement,
        ),
      /cannot render \[object Object\] in div/,
    )
  })
})

isolated("async attribute values", () => {
  const { html, head, body, div } = elementFactory
  const settle = async () => {
    for (let i = 0; i < 3; i++) {
      await wait(0)
    }
  }

  test("a state generator, a promise and an async function set attributes under syncify", async () => {
    const state = createState({ filter: "all", hidden: false })
    render(
      syncify(
        html(
          head(),
          body(
            div({
              "data-filter": state.getGenerator("filter"),
              "aria-hidden": state.getGenerator("hidden"),
              title: Promise.resolve("Later"),
              lang: async () => "en",
            }),
          ),
        ),
      ),
    )
    await hydrationPromise
    await settle()
    const [el] = findAll(document.documentElement, "div")
    assert.strictEqual(el.getAttribute("data-filter"), "all")
    assert.strictEqual(el.getAttribute("aria-hidden"), "false")
    assert.strictEqual(el.getAttribute("title"), "Later")
    assert.strictEqual(el.getAttribute("lang"), "en")
    state.filter = "open"
    await settle()
    assert.strictEqual(el.getAttribute("data-filter"), "open")
    assert.strictEqual(findAll(document.documentElement, "div")[0], el)
  })

  test("an attribute is left out until its first value, and null removes it", async () => {
    /** @type {(value: string | null) => void} */
    let push = () => {}
    const values = (async function* () {
      for (;;) {
        yield await new Promise((resolve) => {
          push = resolve
        })
      }
    })()
    render(syncify(html(head(), body(div({ id: "a", title: values })))))
    await settle()
    const [el] = findAll(document.documentElement, "div")
    assert.strictEqual(el.getAttribute("id"), "a")
    assert.strictEqual(el.getAttribute("title"), null)
    push("first")
    await settle()
    assert.strictEqual(el.getAttribute("title"), "first")
    push(null)
    await settle()
    assert.strictEqual(el.getAttribute("title"), null)
  })
})
