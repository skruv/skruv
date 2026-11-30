import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import wait from "../utils/generators/waitPromise.js"
import { getDocumentElement, toHTML } from "../utils/minidom.js"
import { createState } from "../utils/state.js"
import { hydrationPromise, syncify } from "../utils/syncify.js"
import isolated, { findAll, mini } from "./isolated.js"

isolated("key", () => {
  const { body, html, div } = elementFactory

  test("key", async () => {
    const testKeys = [
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
      { i: 0 },
    ]
    const arrayKey = [1]
    render(
      html(
        body(
          div({ skruvKey: testKeys[0] }, "Key0"),
          div({ skruvKey: testKeys[1] }, "Key1"),
          div({ skruvKey: testKeys[2] }, "Key2"),
          div({ skruvKey: testKeys[3] }, "Key3"),
          div({ skruvKey: testKeys[4] }, "Key4"),
          div({ skruvKey: testKeys[5] }, "Key5"),
          div({ skruvKey: testKeys[6] }, "Key6"),
          div({ skruvKey: testKeys[7] }, "Key7"),
          div({ skruvKey: testKeys[8] }, "Key8"),
          div({ skruvKey: testKeys[9] }, "Key9"),
        ),
        // Children added by another library are kept: skruvExternalChildren
        div(
          {
            skruvKey: arrayKey,
            skruvExternalChildren: true,
            skruvAfterCreate: /** @param {HTMLElement} e */ async (e) => {
              e.textContent = "arrayKey"
            },
          },
          "",
        ),
      ),
    )

    // Microsleep to allow the scheduled skruvAfterCreate to run
    await wait(0)
    const initialElements = [
      ...document.documentElement.childNodes[0].childNodes,
    ]
    const arrayKeyedElem = document.documentElement.childNodes[1]
    testKeys.forEach((k) => {
      k.i++
    })

    render(
      html(
        body(
          div({ skruvKey: testKeys[9] }, "Key9"),
          div({ skruvKey: testKeys[1] }, "Key1-update"),
          div({ skruvKey: testKeys[2] }, "Key2"),
          div({ skruvKey: testKeys[3] }, "Key3"),
          div({ skruvKey: testKeys[4] }, "Key4"),
          div({ skruvKey: testKeys[5] }, "Key5"),
          div({ skruvKey: testKeys[6] }, "Key6"),
          div({ skruvKey: testKeys[7] }, "Key7"),
          div({ skruvKey: testKeys[8] }, "Key8"),
          div({ skruvKey: testKeys[0] }, "Key0"),
        ),
      ),
    )

    assert(
      document.documentElement.childNodes[0].childNodes[1].textContent ===
        "Key1-update",
    )
    assert(
      initialElements[0] ===
        document.documentElement.childNodes[0].childNodes[9],
    )
    assert(
      initialElements[9] ===
        document.documentElement.childNodes[0].childNodes[0],
    )
    assert.strictEqual(document.documentElement.childNodes.length, 1)

    render(
      html(
        body(
          div(),
          div({ skruvKey: testKeys[2] }, "Key2"),
          div({ skruvKey: testKeys[3] }, "Key3"),
          div({ skruvKey: testKeys[4] }, "Key4"),
          div({ skruvKey: testKeys[5] }, "Key5"),
          div({ skruvKey: testKeys[6] }, "Key6"),
          div({ skruvKey: testKeys[7] }, "Key7"),
          div({ skruvKey: testKeys[8] }, "Key8"),
          div(),
        ),
        div({ skruvKey: testKeys[9] }, "Key9-noupdate"),
        div({ skruvKey: arrayKey, skruvExternalChildren: true }),
      ),
    )
    // the keyed node is reused, and its contents are diffed like any node's
    assert(initialElements[9] === document.documentElement.childNodes[1])
    assert.strictEqual(
      document.documentElement.childNodes[1].textContent,
      "Key9-noupdate",
    )
    assert(document.documentElement.childNodes[2].textContent === "arrayKey")
    assert(document.documentElement.childNodes[2] === arrayKeyedElem)
    assert(
      !initialElements.includes(
        document.documentElement.childNodes[0].childNodes[0],
      ),
    )

    // Without skruvExternalChildren, skruv manages the children again
    arrayKey.push(2)
    render(
      html(
        body(
          div(),
          div({ skruvKey: testKeys[2] }, "Key2"),
          div({ skruvKey: testKeys[3] }, "Key3"),
          div({ skruvKey: testKeys[4] }, "Key4"),
          div({ skruvKey: testKeys[5] }, "Key5"),
          div({ skruvKey: testKeys[6] }, "Key6"),
          div({ skruvKey: testKeys[7] }, "Key7"),
          div({ skruvKey: testKeys[8] }, "Key8"),
          div(),
        ),
        div({ skruvKey: testKeys[9] }, "Key9-noupdate"),
        div({ skruvKey: arrayKey }, "arrayKey-update"),
      ),
    )
    assert(document.documentElement.childNodes[2] === arrayKeyedElem)
    assert.strictEqual(
      document.documentElement.childNodes[2].textContent,
      "arrayKey-update",
    )

    // insertBefore test
    render(
      html(
        body(
          div(),
          div({ skruvKey: testKeys[2] }, "Key2"),
          div({ skruvKey: testKeys[4] }, "Key4"),
          div({ skruvKey: testKeys[5] }, "Key5"),
          div({ skruvKey: testKeys[6] }, "Key6"),
          div({ skruvKey: testKeys[7] }, "Key7"),
          div({ skruvKey: testKeys[8] }, "Key8"),
          div(),
        ),
        div({ skruvKey: testKeys[9] }, "Key9-noupdate"),
        div({ skruvKey: testKeys[3] }, "Key3"),
        div({ skruvKey: arrayKey }, "arrayKey-update"),
        elementFactory.skruvComment([
          "Testing a comment, with special chars!<>\"&'",
        ]),
        elementFactory.skruvText(
          div("text nodes are removed when rendering to html"),
        ),
        elementFactory.skruvHeader({ name: "X-My-Header", value: "1" }),
        elementFactory.skruvHeader({ name: "X-My-Other-Header", value: "2" }),
      ),
    )
    assert(document.documentElement.childNodes[2] === initialElements[3])
    assert(document.documentElement.childNodes[3] === arrayKeyedElem)
    assert.equal(
      document.documentElement.innerHTML,
      "<!DOCTYPE html><html><body><div></div><div>Key2</div><div>Key4</div><div>Key5</div><div>Key6</div><div>Key7</div><div>Key8</div><div></div></body><div>Key9-noupdate</div><div>Key3</div><div>arrayKey-update</div><!--Testing a comment, with special chars!&lt;&gt;\"&'--><div>text nodes are removed when rendering to html</div></html>",
    )
    const headers = {}
    toHTML(getDocumentElement(), "", headers)
    assert.deepEqual(headers, {
      "content-type": "text/html; charset=utf-8",
      "X-My-Header": "1",
      "X-My-Other-Header": "2",
    })
  })
})

isolated("key-error", () => {
  const { div, ol, li } = elementFactory

  test("primitive skruvKey on a child throws an explanatory error (child-loop get site)", () => {
    assert.throws(
      () =>
        render(
          div(
            ol(
              // @ts-expect-error: primitive skruvKey is the point of this test
              li({ skruvKey: 42 }, "x"),
              li("y"),
            ),
          ),
        ),
      /skruvKey must be an object or array/,
    )
  })

  test("primitive skruvKey on the root throws an explanatory error (trailing set site)", () => {
    assert.throws(
      () =>
        render(
          // @ts-expect-error: primitive skruvKey is the point of this test
          li({ skruvKey: "str-key" }, "x"),
        ),
      /skruvKey must be an object or array/,
    )
  })

  test("object and array skruvKeys still render fine", () => {
    render(
      div(
        ol(li({ skruvKey: { id: "a" } }, "A"), li({ skruvKey: [1, 2] }, "B")),
      ),
    )
    assert.strictEqual(
      document.documentElement.childNodes[0].childNodes.length,
      2,
    )
  })
})

isolated("key-force", () => {
  const { div, ol, li } = elementFactory

  test("content that is not part of the key still updates the keyed node", () => {
    const keys = [{ id: "a" }, { id: "b" }]
    let v = "A"
    const makeTree = () =>
      div(ol(li({ skruvKey: keys[0] }, v), li({ skruvKey: keys[1] }, "b")))
    render(makeTree())
    const olEl = document.documentElement.childNodes[0]
    const liBefore = olEl.childNodes[0]
    assert.strictEqual(liBefore.textContent, "A")
    v = "B" // not a field of the key
    render(makeTree())
    assert.strictEqual(olEl.childNodes[0].textContent, "B")
    assert.strictEqual(olEl.childNodes[0], liBefore) // patched in place
    assert.strictEqual(olEl.childNodes[1].textContent, "b")
  })

  test("skruvKeyForce is accepted and changes nothing", () => {
    const key = { id: "a" }
    let v = "A"
    // Never in the types: JavaScript code may still pass it
    const attrs = { skruvKey: key, skruvKeyForce: true }
    const makeTree = () => div(ol(li(attrs, v)))
    render(makeTree())
    const liBefore = document.documentElement.childNodes[0].childNodes[0]
    v = "B"
    render(makeTree())
    const liAfter = mini(document.documentElement.childNodes[0].childNodes[0])
    assert.strictEqual(liAfter, liBefore)
    assert.strictEqual(liAfter.textContent, "B")
    assert.strictEqual(liAfter.getAttribute("skruvKeyForce"), null)
  })
})

isolated("key-lookup", () => {
  const { div, ol, li, h2 } = elementFactory

  test("rendering unkeyed children never calls WeakMap.get with undefined", () => {
    const origGet = WeakMap.prototype.get
    let undefGets = 0
    /**
     * @param {WeakKey} k
     */
    WeakMap.prototype.get = function (k) {
      if (k === undefined) {
        undefGets++
      }
      return origGet.call(this, k)
    }
    try {
      const tree = div(h2("heading"), ol(li("a"), li("b")), "trailing text")
      render(tree)
      render(tree) // patch pass runs the child loop again
      assert.strictEqual(document.documentElement.childNodes.length, 3)
      assert.strictEqual(
        document.documentElement.childNodes[1].childNodes.length,
        2,
      )
    } finally {
      WeakMap.prototype.get = origGet
    }
    assert.strictEqual(undefGets, 0)
  })
})

isolated("key-syncify", () => {
  const { html, head, body, ol, li } = elementFactory

  test("syncify keeps stable skruvKey objects by reference so keyed nodes are reused across yields", async () => {
    const keys = [{ id: "a" }, { id: "b" }]
    const state = createState({ values: ["a", "b"] })
    const app = html(
      head(),
      body(
        ol(async function* () {
          for await (const s of state) {
            yield s.values.map((_v, i) => li({ skruvKey: keys[i] }, keys[i].id))
          }
        }),
      ),
    )
    const dom = syncify(app)
    await hydrationPromise
    await wait(10)
    render(dom)
    await wait(10)
    const lisBefore = findAll(document.documentElement, "li")
    assert.strictEqual(lisBefore.length, 2)

    // Change a rendered field (which is also a key field) and poke the state
    // so the generator yields again.
    keys[0].id = "A"
    state.values[0] = "A"
    await wait(20)

    const lisAfter = findAll(document.documentElement, "li")
    assert.strictEqual(lisAfter.length, 2)
    // The keyed items must be the same DOM nodes, patched in place (not recreated)
    assert.strictEqual(lisAfter[0], lisBefore[0])
    assert.strictEqual(lisAfter[0].textContent, "A")
    assert.strictEqual(lisAfter[1], lisBefore[1])
    assert.strictEqual(lisAfter[1].textContent, "b")
  })
})

isolated("key mutated in place under syncify", () => {
  const { html, head, body, main, ol, li, p } = elementFactory

  test("a sibling generator rendering first does not make the key look unchanged", async () => {
    const state = createState({ todos: [{ text: "a", done: false }] })
    // footer comes first: its yield re-renders main, and with it the list's
    // previous (cached) vnode, before the list generator yields
    const footer = async function* () {
      for await (const s of state) {
        yield p(`${s.todos.filter((t) => !t.done).length} left`)
      }
    }
    const list = async function* () {
      for await (const s of state) {
        yield ol(
          s.todos.map((t) =>
            li({ skruvKey: t, class: t.done ? "done" : "open" }, t.text),
          ),
        )
      }
    }
    const dom = syncify(html(head(), body(main(footer, list))))
    await hydrationPromise
    render(dom)
    await wait(0)
    const [item] = findAll(document.documentElement, "li")
    const todo = state.todos[0]
    assert.ok(todo)
    todo.done = true
    await wait(0)
    await wait(0)
    const [after] = findAll(document.documentElement, "li")
    assert.strictEqual(after, item)
    assert.strictEqual(after?.getAttribute("class"), "done")
    assert.strictEqual(
      findAll(document.documentElement, "p")[0]?.textContent,
      "0 left",
    )
  })
})

isolated("key mutated in place after a skipped render", () => {
  const { html, head, body, main, ol, li, p } = elementFactory

  test("a key skipped on the list's last yield still re-renders when mutated", async () => {
    const state = createState({ todos: [{ text: "a", done: false }] })
    const footer = async function* () {
      for await (const s of state) {
        yield p(`${s.todos.filter((t) => !t.done).length} left`)
      }
    }
    const list = async function* () {
      for await (const s of state) {
        yield ol(
          s.todos.map((t) =>
            li({ skruvKey: t, class: t.done ? "done" : "open" }, t.text),
          ),
        )
      }
    }
    const dom = syncify(html(head(), body(main(footer, list))))
    await hydrationPromise
    render(dom)
    await wait(0)
    // The push re-renders the list; the existing item's key is unchanged, so
    // its vnode from this yield is skipped rather than rendered
    state.todos.push({ text: "b", done: false })
    await wait(0)
    await wait(0)
    const [item] = findAll(document.documentElement, "li")
    const todo = state.todos[0]
    assert.ok(todo)
    todo.done = true
    await wait(0)
    await wait(0)
    const [after, second] = findAll(document.documentElement, "li")
    assert.strictEqual(after, item)
    assert.strictEqual(after?.getAttribute("class"), "done")
    assert.strictEqual(second?.getAttribute("class"), "open")
    assert.strictEqual(
      findAll(document.documentElement, "p")[0]?.textContent,
      "1 left",
    )
  })
})

isolated("key with changes nested inside it", () => {
  const { html, head, body, ul, li } = elementFactory

  test("a change nested inside a createState key re-renders its item in place", async () => {
    const state = createState({
      todos: [
        { text: "a", tags: ["x"], meta: { prio: 1 } },
        { text: "b", tags: [], meta: { prio: 1 } },
      ],
    })
    const list = async function* () {
      for await (const s of state) {
        yield ul(
          s.todos.map((t) =>
            li(
              { skruvKey: t },
              `${t.text} [${t.tags.join(",")}] p${t.meta.prio}`,
            ),
          ),
        )
      }
    }
    render(syncify(html(head(), body(list))))
    await hydrationPromise
    await wait(0)
    const items = () => findAll(document.documentElement, "li")
    const [first, second] = items()
    assert.ok(first && second)
    // changed outside skruv: a re-render restores it
    second.childNodes[0].textContent = "changed outside skruv"

    const todo = state.todos[0]
    assert.ok(todo)
    todo.tags.push("y") // nested array
    await wait(0)
    await wait(0)
    assert.strictEqual(items()[0]?.textContent, "a [x,y] p1")
    todo.meta.prio = 2 // nested object
    await wait(0)
    await wait(0)
    assert.strictEqual(items()[0]?.textContent, "a [x,y] p2")
    // updated in place; the other item is diffed too, so it is restored
    assert.strictEqual(items()[0], first)
    assert.strictEqual(items()[1], second)
    assert.strictEqual(items()[1]?.textContent, "b [] p1")
  })
})

isolated("external children", () => {
  const { div, p, span } = elementFactory

  /** Content added the way another library would: outside skruv */
  const mount = (/** @type {HTMLElement} */ el) => {
    el.appendChild(document.createTextNode("from the library"))
  }

  test("skruvExternalChildren keeps children skruv did not render, keyed or not", () => {
    /** @param {string} title */
    const tree = (title) =>
      div(
        p({ title, skruvExternalChildren: true }),
        p({ skruvKey: [], skruvExternalChildren: true }),
      )
    render(tree("a"))
    const [unkeyed, keyed] = mini(document.documentElement).childNodes
    mount(/** @type {HTMLElement} */ (/** @type {unknown} */ (unkeyed)))
    mount(/** @type {HTMLElement} */ (/** @type {unknown} */ (keyed)))
    render(tree("b"))
    assert.equal(unkeyed.textContent, "from the library")
    assert.equal(keyed.textContent, "from the library")
    assert.equal(unkeyed.getAttribute("title"), "b") // attributes still diffed
    assert.equal(unkeyed.getAttribute("skruvExternalChildren"), null)
  })

  test("children given in the vnode are ignored", () => {
    // a span, not a p: a new element, not the one the test above filled
    render(div(span({ skruvExternalChildren: true }, span("ignored"))))
    assert.equal(mini(document.documentElement).childNodes[0].textContent, "")
  })

  test("without the attribute, skruv manages the children again", () => {
    /** @param {boolean} external */
    const tree = (external) =>
      div(p({ skruvExternalChildren: external }, ...(external ? [] : ["mine"])))
    render(tree(true))
    const el = mini(document.documentElement).childNodes[0]
    mount(/** @type {HTMLElement} */ (/** @type {unknown} */ (el)))
    render(tree(false))
    assert.equal(el.textContent, "mine")
  })
})

isolated("keyed elements without children", () => {
  const { div, p } = elementFactory

  test("a key given to an element whose children are being removed is registered", () => {
    const a = { id: "a" }
    const b = { id: "b" }
    // e.g. server-rendered HTML: the elements already have children
    render(div(p("old a"), p("old b")))
    const [elA, elB] = mini(document.documentElement).childNodes
    render(div(p({ skruvKey: a }), p({ skruvKey: b })))
    assert.equal(elA.textContent, "")
    render(div(p({ skruvKey: b }), p({ skruvKey: a })))
    const [first, second] = mini(document.documentElement).childNodes
    assert.equal(first, elB)
    assert.equal(second, elA)
  })
})

isolated("keyed nodes that stay are not taken out of the page", () => {
  const { div, ol, li } = elementFactory

  /**
   * Renders a keyed list, then a new one, and lists the keyed nodes that left
   * the list during the second render (taking a node out of the page loses
   * focus and restarts iframes, so nodes that only shift must stay in it).
   * @param {string} before
   * @param {string} after "*" is an unkeyed text child
   */
  const moved = (before, after) => {
    /** @type {Record<string, { id: string }>} */
    const keys = {}
    /** @param {string} ids */
    const view = (ids) =>
      div(
        ol(
          // text in an <ol> is not valid HTML, but skruv must still render it
          /** @type {any} */ (
            [...ids].map((id) => {
              keys[id] ??= { id }
              return id === "*" ? "text" : li({ skruvKey: keys[id] }, id)
            })
          ),
        ),
      )
    render(view(before))
    const list = /** @type {any} */ (
      mini(document.documentElement).childNodes[0]
    )
    /** @type {string[]} */
    const left = []
    /** @param {any} node */
    const note = (node) => {
      if (node?.parentNode === list && node.nodeName === "li") {
        left.push(node.textContent)
      }
    }
    for (const name of ["appendChild", "insertBefore", "removeChild"]) {
      const original = list[name].bind(list)
      list[name] = (/** @type {any} */ node, /** @type {any} */ ref) => {
        note(node)
        return original(node, ref)
      }
    }
    const replace = list.replaceChild.bind(list)
    list.replaceChild = (/** @type {any} */ node, /** @type {any} */ old) => {
      note(node)
      note(old)
      return replace(node, old)
    }
    render(view(after))
    const order = list.childNodes
      .map((/** @type {any} */ n) =>
        n.nodeName === "li" ? n.textContent : "*",
      )
      .join("")
    assert.equal(order, after)
    // a and the others that are not in `after` are removed: only what stays counts
    return left.filter((id) => after.includes(id)).join("")
  }

  for (const [before, after] of [
    ["abc", "azbc"],
    ["abc", "ayzbc"],
    ["abc", "zbc"],
    ["abc", "c"],
    ["abc", "ac"],
    ["abc", "bc"],
    ["abcd", "azd"],
    ["abc", "a*bc"],
    ["ab", "zab"],
    ["ab", "abz"],
  ]) {
    test(`${before} → ${after} moves nothing that stays`, () => {
      assert.equal(moved(before, after), "")
    })
  }

  test("a swap moves only what has to move", () => {
    // b and c keep their place relative to each other; only a moves
    assert.equal(moved("abc", "bca"), "a")
  })
})

isolated("keyed lists, random changes", () => {
  const { div, ol, li } = elementFactory

  test("order and node identity hold over 500 random changes", () => {
    let seed = 42
    const random = () => {
      seed = (seed * 16807) % 2147483647
      return seed / 2147483647
    }
    /** @type {{ id: number }[]} */
    const pool = Array.from({ length: 12 }, (_, id) => ({ id }))
    /** @param {(({ id: number }) | string)[]} items */
    const view = (items) =>
      div(
        ol(
          // text in an <ol> is not valid HTML, but skruv must still render it
          /** @type {any} */ (
            items.map((k) =>
              typeof k === "string" ? k : li({ skruvKey: k }, `${k.id}`),
            )
          ),
        ),
      )
    /** @type {(({ id: number }) | string)[]} */
    let items = []
    render(view(items))
    const list = mini(document.documentElement).childNodes[0]
    /** @type {Map<object, unknown>} */
    const nodes = new Map()
    for (let round = 0; round < 500; round++) {
      // a random subset of the pool in random order, sometimes with text
      const next = pool
        .filter(() => random() < 0.6)
        .sort(() => random() - 0.5)
        .flatMap((k) => (random() < 0.1 ? ["t", k] : [k]))
      render(view(next))
      const shown = list.childNodes.map((n) => n.textContent).join(",")
      const expected = next
        .map((k) => (typeof k === "string" ? k : `${k.id}`))
        .join(",")
      assert.equal(shown, expected, `round ${round}`)
      next.forEach((k, i) => {
        if (typeof k === "string") {
          return
        }
        const node = list.childNodes[i]
        // an item that was shown last round is still the same node
        if (items.includes(k)) {
          assert.equal(node, nodes.get(k), `round ${round}: item ${k.id}`)
        }
        nodes.set(k, node)
      })
      items = next
    }
  })
})
