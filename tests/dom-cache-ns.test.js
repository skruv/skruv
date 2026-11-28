import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import { HTMLElement, SVGElement } from "../utils/minidom.js"

const { div, a, svg, script } = elementFactory

/**
 * @param {any} root
 * @param {string} name
 * @returns {any[]}
 */
const findAll = (root, name) => {
  const out = []
  for (const c of root.childNodes) {
    if (c.nodeName === name) {
      out.push(c)
    }
    out.push(...findAll(c, name))
  }
  return out
}

test("domCache is keyed per (namespace, tag) — the same local name does not collide across namespaces", () => {
  render(
    div(
      a({ id: "a1" }), // html-namespace <a> created first
      svg(
        { id: "s" },
        // @ts-expect-error: the html <a> is intentional — the test checks that it renders in the svg namespace
        a({ id: "a2" }), // must be svg-namespace <a>, not a clone of the html prototype
        script({ id: "sc1" }), // svg-namespace <script> created first
      ),
      script({ id: "sc2" }), // must be html-namespace <script>, not a clone of the svg prototype
    ),
  )
  const [a1, a2] = findAll(document.documentElement, "a")
  const [sc1, sc2] = findAll(document.documentElement, "script")
  assert.ok(
    a1 instanceof HTMLElement,
    "a1 (outside svg) should be an HTMLElement",
  )
  assert.ok(a2 instanceof SVGElement, "a2 (inside svg) should be an SVGElement")
  assert.ok(
    sc1 instanceof SVGElement,
    "sc1 (inside svg) should be an SVGElement",
  )
  assert.ok(
    sc2 instanceof HTMLElement,
    "sc2 (outside svg) should be an HTMLElement",
  )
})
