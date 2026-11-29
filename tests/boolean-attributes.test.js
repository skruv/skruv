import "../utils/minidom.js"

import assert from "node:assert"
import { readFile } from "node:fs/promises"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"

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
      body(input({ type: "checkbox", checked: true }), video({ muted: true })),
    ),
  )
  /** @type {any} */
  const [cb, vid] = document.documentElement.childNodes[0].childNodes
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

test("the boolean attribute set in skruv.js matches the attributes typed as boolean", async () => {
  const types = await readFile(
    new URL("../utilityTypes.ts", import.meta.url),
    "utf8",
  )
  const core = await readFile(new URL("../skruv.js", import.meta.url), "utf8")
  // Typed as exactly boolean: these get on/off semantics at runtime. aria-* and
  // spellcheck are "true"/"false" keyword attributes, written as strings.
  const typed = new Set(
    [...types.matchAll(/^\s+'([\w-]+)'\?: boolean \| (?:undefined|false)$/gm)]
      .map((m) => m[1])
      .filter((name) => !name.startsWith("aria-") && name !== "spellcheck"),
  )
  const list = core.match(
    /const booleanAttributes = new Set\(\s*"([^"]+)"/,
  )?.[1]
  assert.ok(list, "booleanAttributes not found in skruv.js")
  assert.deepStrictEqual([...typed].sort(), list.split(" ").sort())
})
