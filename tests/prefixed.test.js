import assert from "node:assert"
import test from "node:test"

import { elementFactory, render } from "../skruv.js"
import { AtomElement, SVGElement } from "../utils/minidom.js"

const { div, svg, feed, svgA, svgTitle, atomTitle, atomLink, atomSource } =
  elementFactory

test("prefixed element names render as the local name in their namespace", () => {
  const tree = div(
    { id: "app" },
    svg({ id: "mySvg" }, svgA("svglink"), svgTitle("s-title")),
    feed(
      { id: "myFeed" },
      atomTitle("a-title"),
      atomLink({ href: "x" }),
      atomSource({ url: "y" }),
    ),
  )
  render(tree)
  const root = document.documentElement
  assert.strictEqual(root.nodeName, "div")
  const [svgEl, feedEl] = root.childNodes
  assert.strictEqual(svgEl.nodeName, "svg")
  assert.strictEqual(feedEl.nodeName, "feed")
  // svgA -> <a> in the SVG namespace, svgTitle -> <title> in the SVG namespace
  assert.ok(svgEl.childNodes[0] instanceof SVGElement)
  assert.strictEqual(svgEl.childNodes[0].nodeName, "a")
  assert.ok(svgEl.childNodes[1] instanceof SVGElement)
  assert.strictEqual(svgEl.childNodes[1].nodeName, "title")
  // atomTitle/atomLink/atomSource -> local names in the Atom namespace
  assert.ok(feedEl.childNodes[0] instanceof AtomElement)
  assert.strictEqual(feedEl.childNodes[0].nodeName, "title")
  assert.ok(feedEl.childNodes[1] instanceof AtomElement)
  assert.strictEqual(feedEl.childNodes[1].nodeName, "link")
  assert.strictEqual(feedEl.childNodes[1].attributes.href, "x")
  assert.ok(feedEl.childNodes[2] instanceof AtomElement)
  assert.strictEqual(feedEl.childNodes[2].nodeName, "source")

  // Re-rendering the same tree must patch prefixed nodes in place, not recreate them
  const feedTitleBefore = feedEl.childNodes[0]
  render(tree)
  assert.strictEqual(
    document.documentElement.childNodes[1].childNodes[0],
    feedTitleBefore,
  )
})
