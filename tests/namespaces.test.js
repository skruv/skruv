/* global SVGElement HTMLElement MathMLElement */

import assert from "node:assert"
import { test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import { AtomElement, HTMLElement, SVGElement } from "../utils/minidom.js"
import isolated from "./isolated.js"

isolated("svg", () => {
  const { svg, polygon, foreignObject, div, line } = elementFactory

  test("svg", async () => {
    render(
      svg(
        polygon({ points: "5,5 195,10 185,185 10,195" }),
        foreignObject(div("Back in HTML!")),
        line({ x1: "0", y1: "80", x2: "100", y2: "20", stroke: "black" }),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<?xml version="1.0" encoding="UTF-8"?><svg xmlns="http://www.w3.org/2000/svg"><polygon points="5,5 195,10 185,185 10,195"></polygon><foreignObject><div>Back in HTML!</div></foreignObject><line x1="0" y1="80" x2="100" y2="20" stroke="black"></line></svg>',
    )
    assert(document.documentElement instanceof SVGElement)
    assert(document.documentElement.childNodes[0] instanceof SVGElement)
    assert(document.documentElement.childNodes[1] instanceof SVGElement)
    assert(
      document.documentElement.childNodes[1].childNodes[0] instanceof
        HTMLElement,
    )
    assert(document.documentElement.childNodes[2] instanceof SVGElement)
  })
})

isolated("svg-in-html", () => {
  const { body, svg, html, polygon, foreignObject, div, line } = elementFactory

  test("svg-in-html", async () => {
    render(
      html(
        body(
          svg(
            polygon({ points: "5,5 195,10 185,185 10,195" }),
            foreignObject(div("Back in HTML!")),
            line({ x1: "0", y1: "80", x2: "100", y2: "20", stroke: "black" }),
          ),
        ),
      ),
    )
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><svg xmlns="http://www.w3.org/2000/svg"><polygon points="5,5 195,10 185,185 10,195"></polygon><foreignObject><div>Back in HTML!</div></foreignObject><line x1="0" y1="80" x2="100" y2="20" stroke="black"></line></svg></body></html>',
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0] instanceof
        SVGElement,
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0]
        .childNodes[0] instanceof SVGElement,
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0]
        .childNodes[1] instanceof SVGElement,
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0].childNodes[1]
        .childNodes[0] instanceof HTMLElement,
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0]
        .childNodes[2] instanceof SVGElement,
    )
  })
})

isolated("mathml", () => {
  const { math, mfrac, msup, mi, mn } = elementFactory

  test("mathml", async () => {
    render(math(mfrac(msup(mi("π"), mn(2)), mn(6))))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<?xml version="1.0" encoding="UTF-8"?><math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><msup><mi>π</mi><mn>2</mn></msup><mn>6</mn></mfrac></math>',
    )
    assert(document.documentElement instanceof MathMLElement)
    assert(
      document.documentElement.childNodes[0].childNodes[0]
        .childNodes[0] instanceof MathMLElement,
    )
  })
})

isolated("mathml-in-html", () => {
  const { html, body, math, mfrac, msup, mi, mn } = elementFactory

  test("mathml-in-html", async () => {
    render(html(body(math(mfrac(msup(mi("π"), mn(2)), mn(6))))))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html><body><math xmlns="http://www.w3.org/1998/Math/MathML"><mfrac><msup><mi>π</mi><mn>2</mn></msup><mn>6</mn></mfrac></math></body></html>',
    )
    assert(document.documentElement.childNodes[0] instanceof HTMLElement)
    assert(
      document.documentElement.childNodes[0].childNodes[0] instanceof
        MathMLElement,
    )
    assert(
      document.documentElement.childNodes[0].childNodes[0]
        .childNodes[0] instanceof MathMLElement,
    )
  })
})

isolated("atom", () => {
  const { feed, atomTitle: title, entry } = elementFactory

  test("atom", async () => {
    render(feed(title("Test"), entry(title("Post"))))
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom"><title>Test</title><entry><title>Post</title></entry></feed>',
    )
  })
})

isolated("prefixed", () => {
  // Untyped: the nesting below is deliberately not what the types allow
  const { div, svg, feed, svgA, svgTitle, atomTitle, atomLink, atomSource } =
    /** @type {any} */ (elementFactory)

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
})

isolated("dom-cache-ns", () => {
  const { div, a, svg, script, svgScript, svgA } = elementFactory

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
          svgA({ id: "a2" }), // must be svg-namespace <a>, not a clone of the html prototype
          svgScript({ id: "sc1" }), // svg-namespace <script> created first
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
    assert.ok(
      a2 instanceof SVGElement,
      "a2 (inside svg) should be an SVGElement",
    )
    assert.ok(
      sc1 instanceof SVGElement,
      "sc1 (inside svg) should be an SVGElement",
    )
    assert.ok(
      sc2 instanceof HTMLElement,
      "sc2 (outside svg) should be an HTMLElement",
    )
  })
})
