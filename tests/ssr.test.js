/* global FormData */
import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import { css, cssTextGenerator } from "../utils/css.js"
import { Location } from "../utils/minidom.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated from "./isolated.js"

isolated("minidom", () => {
  test("minidom", async () => {
    globalThis.location = new Location("http://127.0.0.1:8000/")
    const frontend = await import("../examples/ssr/index.js")
    await frontend.default()
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html lang="en-US" class="skruv-css-scope-853650928"><head><title>Write todos</title><meta name="viewport" content="width=device-width, initial-scale=1"/><style>@scope (.skruv-css-scope-853650928) {\n  :scope {\n    color: #f1f1f1;\n    background: #0f0f0f;\n  }\n\n  body {\n    max-width: 40ch;\n    margin: 0 auto;\n  }\n\n  form {\n    display: flex;\n    align-items: end;\n  }\n  label { flex: 1; }\n  input { width: 100%; }\n  a { color: #9b9b9b; }\n}</style><link rel="icon" href="/icon.svg" type="image/svg+xml" sizes="any"/><meta name="description" content="Skruv todo-list"/></head><body><main><h1>Write todos</h1><form><label>What do you need to do?<input type="text" name="todo"/></label><button>New!</button></form><ol><li>Write todos <a href="#">x</a></li></ol></main>test<!--test--></body></html>',
    )
  })
})

isolated("minidom-detach", () => {
  const { html, body, section, div, p } = elementFactory
  const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

  test("minidom: contains and isConnected follow the tree", () => {
    const outer = document.createElement("section")
    const inner = document.createElement("div")
    outer.appendChild(inner)
    assert.strictEqual(outer.contains(inner), true)
    assert.strictEqual(outer.contains(outer), true)
    assert.strictEqual(inner.contains(outer), false)
    assert.strictEqual(inner.isConnected, false)
    document.documentElement.appendChild(outer)
    assert.strictEqual(inner.isConnected, true)
    outer.remove()
    assert.strictEqual(inner.isConnected, false)
    outer.replaceChildren()
    assert.strictEqual(outer.contains(inner), false)
    assert.strictEqual(inner.parentNode, null)
  })

  test("minidom: a component stops when an ancestor (not its parent) is removed", async () => {
    const state = createState({ show: true, n: 0 })
    /** @type {string[]} */
    const log = []
    const counter = async function* () {
      try {
        for await (const s of state) {
          log.push(`render ${s.n}`)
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
              // the counter's direct parent (div) stays intact; its ancestor section is replaced
              yield s.show ? section(div(counter)) : p("gone")
            }
          }),
        ),
      ),
    )
    await hydrationPromise
    await tick()
    state.show = false
    await tick()
    state.n = 1
    await tick()
    state.n = 2
    await tick()
    assert.strictEqual(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><p>gone</p></body></html>",
    )
    assert.ok(log.includes("cleanup"), `never cleaned up: ${log.join(", ")}`)
    assert.ok(!log.includes("render 2"), `kept rendering: ${log.join(", ")}`)
  })
})

isolated("minidom-forms", () => {
  const {
    html,
    body,
    form,
    input,
    textarea,
    select,
    option,
    optgroup,
    button,
    fieldset,
  } = elementFactory

  /** @param {any} tree */
  const renderForm = (tree) => {
    render(html(body(tree)))
    /** @type {any} */
    const el = document.documentElement.childNodes[0].childNodes[0]
    return el
  }

  test("FormData follows the browser's rules for which controls submit", () => {
    const f = renderForm(
      form(
        input({ type: "checkbox", name: "unchecked" }),
        input({ type: "checkbox", name: "checkedNoValue", checked: true }),
        input({ type: "radio", name: "radio", value: "r", checked: true }),
        input({ type: "text", name: "disabled", value: "x", disabled: true }),
        fieldset({ disabled: true }, input({ name: "inFieldset", value: "y" })),
        input({ type: "submit", name: "submit", value: "go" }),
        input({ type: "reset", name: "reset" }),
        button({ name: "button", value: "b" }, "B"),
        input({ type: "text", name: "", value: "noName" }),
        textarea({ name: "ta" }, "default text"),
        select(
          { name: "multi", multiple: true },
          option({ selected: true }, "a"),
          optgroup(option({ selected: true }, "b")),
          option({ selected: true, disabled: true }, "c"),
        ),
        select(
          { name: "single" },
          option({ value: "1" }),
          option({ value: "2" }),
        ),
      ),
    )
    assert.deepStrictEqual(
      [...new FormData(f).entries()],
      [
        ["checkedNoValue", "on"],
        ["radio", "r"],
        ["ta", "default text"],
        ["multi", "a"],
        ["multi", "b"],
        ["single", "1"],
      ],
    )
  })

  test("FormData reads the live checked/selected/value state", () => {
    const f = renderForm(
      form(
        input({ type: "checkbox", name: "cb" }),
        input({ type: "text", name: "tx" }),
        textarea({ name: "ta" }, "default"),
        select({ name: "sel" }, option("a"), option("b")),
      ),
    )
    const [cb, tx, ta, sel] = f.childNodes
    cb.checked = true
    tx.value = "typed"
    ta.value = "edited"
    sel.childNodes[1].selected = true
    assert.deepStrictEqual(
      [...new FormData(f).entries()],
      [
        ["cb", "on"],
        ["tx", "typed"],
        ["ta", "edited"],
        ["sel", "b"],
      ],
    )
  })

  test("reset() restores textarea text content and the select default", () => {
    const f = renderForm(
      form(
        textarea({ name: "ta" }, "default text"),
        select({ name: "sel" }, option("a"), option("b")),
        select({ name: "multi", multiple: true }, option("a"), option("b")),
      ),
    )
    const [ta, sel, multi] = f.childNodes
    ta.value = "typed"
    sel.childNodes[1].selected = true
    multi.childNodes[1].selected = true
    f.reset()
    assert.strictEqual(ta.value, "default text")
    assert.deepStrictEqual(
      sel.childNodes.map((/** @type {any} */ o) => o.selected),
      [true, false],
    )
    assert.deepStrictEqual(
      multi.childNodes.map((/** @type {any} */ o) => o.selected),
      [false, false],
    )
  })
})

isolated("minidom-formdata", () => {
  const htmlNS = "http://www.w3.org/1999/xhtml"
  /** @param {number} ms */
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

  test("the ssr example submit path works under minidom (FormData + form reset)", async () => {
    globalThis.location = new Location("http://127.0.0.1:8000/")
    // A fresh copy of the example: the "minidom" suite above already ran the
    // cached one, whose hydration state was reset since
    const fresh = "../examples/ssr/index.js?formdata"
    const frontend = await import(fresh)
    await frontend.default()

    /**
     * @param {any} node
     * @param {(node: any) => void} fn
     */
    const walk = (node, fn) => {
      fn(node)
      for (const child of node.childNodes || []) {
        walk(child, fn)
      }
    }
    /** @type {{ form: any, input: any }} */
    const found = { form: null, input: null }
    walk(document.documentElement, (n) => {
      if (n.nodeName === "form") {
        found.form = n
      }
      if (n.nodeName === "input") {
        found.input = n
      }
    })
    assert.ok(found.form, "form rendered")
    assert.ok(found.input, "input rendered")

    found.input.value = "Test todo"
    found.form.dispatchEvent({ type: "submit" }) // must not throw
    await sleep(50) // let the state subscription re-render

    /** @param {any} node */
    const text = (node) => {
      if (node.nodeName === "#text") {
        return node.data
      }
      let out = ""
      for (const c of node.childNodes || []) {
        out += text(c)
      }
      return out
    }
    const ol = { n: null }
    walk(document.documentElement, (n) => {
      if (n.nodeName === "ol") {
        ol.n = n
      }
    })
    assert.ok(text(ol.n).includes("Test todo"), "new todo rendered")
    assert.strictEqual(found.input.value, "", "form reset cleared the input")
  })

  test("FormData reads named fields from a minidom form element", () => {
    /** @type {any} */
    const form = document.createElementNS(htmlNS, "form")
    /** @type {any} */
    const input = document.createElementNS(htmlNS, "input")
    input.setAttribute("type", "text")
    input.setAttribute("name", "todo")
    input.value = "from property" // value set as a property (what skruv does)
    form.appendChild(input)
    const input2 = document.createElementNS(htmlNS, "input")
    input2.setAttribute("type", "text")
    input2.setAttribute("name", "todo")
    input2.setAttribute("value", "from attribute") // no property: fall back to attribute
    form.appendChild(input2)

    const fd = new FormData(form)
    assert.strictEqual(fd.get("todo"), "from property")
    assert.deepStrictEqual(fd.getAll("todo"), [
      "from property",
      "from attribute",
    ])
    assert.ok(fd.has("todo"))
    assert.strictEqual(fd.get("missing"), null)
  })

  test("form reset() restores controls from their attributes", () => {
    /** @type {any} */
    const form = document.createElementNS(htmlNS, "form")
    /** @type {any} */
    const input = document.createElementNS(htmlNS, "input")
    input.setAttribute("type", "text")
    input.setAttribute("name", "todo")
    form.appendChild(input)
    /** @type {any} */
    const checkbox = document.createElementNS(htmlNS, "input")
    checkbox.setAttribute("type", "checkbox")
    checkbox.setAttribute("name", "flag")
    form.appendChild(checkbox)
    // checked is a boolean attribute: present means checked, even with the value "false"
    /** @type {any} */
    const defaultChecked = document.createElementNS(htmlNS, "input")
    defaultChecked.setAttribute("type", "checkbox")
    defaultChecked.setAttribute("name", "other")
    defaultChecked.setAttribute("checked", "false")
    form.appendChild(defaultChecked)

    input.value = "dirty"
    checkbox.checked = true
    defaultChecked.checked = false
    form.reset()
    assert.strictEqual(input.value, "")
    assert.strictEqual(checkbox.checked, false)
    assert.strictEqual(defaultChecked.checked, true)
  })

  test("FormData delegates to the native implementation for non-minidom arguments", () => {
    // no-arg form: empty, same as native
    const empty = new FormData()
    assert.deepStrictEqual([...empty.entries()], [])
    // node's native FormData rejects non-form-element arguments;
    // the shim must pass that through rather than mask it
    // @ts-expect-error: a string is not a valid FormData argument, which is what this asserts
    assert.throws(() => new FormData("garbage"))
  })
})

isolated("css", () => {
  test("scoped css", async () => {
    // Stylesheets registered earlier in this process (e.g. by examples) come first
    const earlier = (await cssTextGenerator().next()).value
    const style1 = css`:scope { color: pink; } .foo, div + div { color: black; }`
    const style11 = css`:scope { color: pink; } .foo, div + div { color: black; }`
    const style2 = css`.bar { color: ${"white"}; }`
    const cssGen = cssTextGenerator()

    // Same stylesheet, same class; class names are a hash of the text
    assert.strictEqual(style1, style11)
    assert.notStrictEqual(style1, style2)
    assert.match(style1, /^skruv-css-scope--?\d+$/)

    const scoped1 = `@scope (.${style1}) {:scope { color: pink; } .foo, div + div { color: black; }}`
    const scoped2 = `@scope (.${style2}) {.bar { color: white; }}`
    assert.strictEqual((await cssGen.next()).value, earlier + scoped1 + scoped2)

    // A new stylesheet wakes the generator; a duplicate adds nothing
    const style3 = css`@media (min-width: 1200px) { .test { color: red; } }`
    css`.bar { color: white; }`
    assert.strictEqual(
      (await cssGen.next()).value,
      `${earlier}${scoped1}${scoped2}@scope (.${style3}) {@media (min-width: 1200px) { .test { color: red; } }}`,
    )
  })
})
