// minidom is the DOM for SSR as well as for tests: these check it behaves like
// a browser's where skruv, apps or the server rely on it

import assert from "node:assert/strict"
import { describe, test } from "node:test"
import { elementFactory, render } from "../skruv.js"
import { FormData, Location, toHTML } from "../utils/minidom.js"
import { mini } from "./isolated.js"

/** @param {string} name */
const el = (name) => mini(document.createElement(name))
/** @param {import("../utils/minidom.js").Element} parent */
const names = (parent) => parent.childNodes.map((n) => n.nodeName).join(",")

describe("minidom: moving nodes", () => {
  test("appendChild moves a node out of its old parent", () => {
    const from = el("div")
    const to = el("div")
    const a = el("a")
    const b = el("b")
    from.appendChild(a)
    from.appendChild(b)
    to.appendChild(a)
    assert.equal(names(from), "b")
    assert.equal(names(to), "a")
    assert.equal(a.parentNode, to)
  })

  test("appendChild of a child moves it to the end of the same parent", () => {
    const parent = el("div")
    const [a, b, c] = [el("a"), el("b"), el("i")]
    parent.appendChild(a)
    parent.appendChild(b)
    parent.appendChild(c)
    parent.appendChild(a)
    assert.equal(names(parent), "b,i,a")
  })

  test("insertBefore moves a node, within a parent or from another", () => {
    const parent = el("div")
    const other = el("div")
    const [a, b, c] = [el("a"), el("b"), el("i")]
    parent.appendChild(a)
    parent.appendChild(b)
    other.appendChild(c)
    parent.insertBefore(b, a)
    assert.equal(names(parent), "b,a")
    parent.insertBefore(c, a)
    assert.equal(names(parent), "b,i,a")
    assert.equal(names(other), "")
    assert.equal(c.parentNode, parent)
  })

  test("insertBefore with no reference node appends, like the DOM", () => {
    const parent = el("div")
    const [a, b, c] = [el("a"), el("b"), el("i")]
    parent.appendChild(a)
    parent.appendChild(b)
    parent.insertBefore(c, null)
    assert.equal(names(parent), "a,b,i")
  })

  test("appendChild, insertBefore, removeChild and replaceChild return a node, like the DOM", () => {
    const parent = el("div")
    const [a, b, c, d] = [el("a"), el("b"), el("i"), el("p")]
    // the inserted node
    assert.equal(parent.appendChild(a), a)
    assert.equal(parent.insertBefore(b, a), b)
    assert.equal(parent.insertBefore(c, null), c)
    // the node taken out
    assert.equal(parent.replaceChild(d, c), c)
    assert.equal(parent.removeChild(b), b)
    assert.equal(names(parent), "a,p")
  })

  test("a keyed reorder rendered into minidom keeps every node", () => {
    const { div, p } = elementFactory
    const keys = [{}, {}, {}, {}]
    const container = document.createElement("div")
    document.createElement("section").appendChild(container)
    /** @param {number[]} order */
    const draw = (order) =>
      render(
        div(...order.map((i) => p({ skruvKey: keys[i] }, `${i}`))),
        container,
      )
    draw([0, 1, 2, 3])
    const nodes = [...mini(container).childNodes]
    draw([3, 1, 0, 2])
    assert.deepEqual(
      mini(container).childNodes.map((n) => nodes.indexOf(n)),
      [3, 1, 0, 2],
    )
  })
})

describe("minidom: Location", () => {
  test("assign and replace navigate in place, resolving relative URLs", () => {
    const location = new Location("http://localhost/a/b?q=1")
    location.assign("c")
    assert.equal(location.href, "http://localhost/a/c")
    location.assign("/d#top")
    assert.equal(location.pathname, "/d")
    assert.equal(location.hash, "#top")
    location.replace("https://example.com/e")
    assert.equal(location.href, "https://example.com/e")
    location.reload() // a no-op, but callable
  })

  test("ancestorOrigins is an empty list", () => {
    const origins = new Location("http://localhost/").ancestorOrigins
    assert.equal(origins.length, 0)
    assert.equal(origins.item(0), null)
    assert.equal(origins.contains("http://localhost"), false)
    assert.deepEqual([...origins], [])
  })
})

describe("minidom: FormData", () => {
  test("append, set, delete and the iterators behave like the browser's", () => {
    const data = new FormData()
    data.append("tag", "a")
    data.append("tag", "b")
    data.append("name", "x")
    assert.deepEqual(data.getAll("tag"), ["a", "b"])
    data.set("name", "y")
    assert.deepEqual(data.getAll("name"), ["y"])
    assert.deepEqual(
      [...data],
      [
        ["tag", "a"],
        ["tag", "b"],
        ["name", "y"],
      ],
    )
    assert.deepEqual([...data.keys()], ["tag", "name"])
    assert.deepEqual([...data.values()], ["a", "b", "y"])
    /** @type {string[]} */
    const seen = []
    data.forEach(
      (
        /** @type {FormDataEntryValue} */ value,
        /** @type {string} */ name,
        /** @type {unknown} */ self,
      ) => {
        assert.equal(self, data)
        seen.push(`${name}=${value}`)
      },
    )
    assert.deepEqual(seen, ["tag=a", "tag=b", "name=y"])
    data.delete("tag")
    assert.equal(data.has("tag"), false)
    assert.deepEqual([...data], [["name", "y"]])
  })
})

describe("minidom: serializing", () => {
  const { svg, math, feed, urlset, sitemapindex, atomTitle, html, body } =
    elementFactory

  /**
   * Renders `tree` as the whole document and serializes it.
   * @param {unknown} tree
   */
  const serialize = (tree) => {
    render(tree)
    /** @type {Record<string, string>} */
    const headers = {}
    const output = toHTML(mini(document.documentElement), "", headers)
    return { output, contentType: headers["content-type"] }
  }

  for (const [name, tree, contentType] of /** @type {const} */ ([
    ["html", () => html(body()), "text/html; charset=utf-8"],
    ["svg", () => svg(), "image/svg+xml; charset=utf-8"],
    ["math", () => math(), "application/mathml+xml; charset=utf-8"],
    [
      "an Atom feed",
      () => feed(atomTitle("t")),
      "application/atom+xml; charset=utf-8",
    ],
    ["a sitemap", () => urlset(), "application/xml; charset=utf-8"],
    ["a sitemap index", () => sitemapindex(), "application/xml; charset=utf-8"],
  ])) {
    test(`a page that is ${name} gets its content type and preamble`, () => {
      const result = serialize(tree())
      assert.equal(result.contentType, contentType)
      assert.match(
        result.output,
        name === "html" ? /^<!DOCTYPE html>/ : /^<\?xml version="1\.0"/,
      )
    })
  }

  test("script and style text cannot close its element, in any case", () => {
    const { head, script, style } = elementFactory
    const data = JSON.stringify({
      text: "</SCRIPT><img src=x onerror=alert(1)></Script ></script/></script>",
    })
    const css = "a{} </STYLE><img src=x onerror=alert(2)></Style ></style>"
    const { output } = serialize(
      html(
        head(script({ type: "application/json" }, data), style(css)),
        body(),
      ),
    )
    const scriptText = output.slice(
      output.indexOf('json">') + 6,
      output.lastIndexOf("</script>"),
    )
    const styleText = output.slice(
      output.indexOf("<style>") + 7,
      output.lastIndexOf("</style>"),
    )
    assert.doesNotMatch(scriptText, /<\/script/i)
    assert.doesNotMatch(styleText, /<\/style/i)
    // The escape keeps the data: `<\/` parses back to `</` in JSON
    assert.deepEqual(JSON.parse(scriptText), JSON.parse(data))
    assert.equal(styleText, css.replace(/<\/(style)/gi, "<\\/$1"))
  })

  test("<!-- in script text cannot keep the script open", () => {
    const { head, script, p } = elementFactory
    // `<!--<script>` makes the parser skip the next `</script>`, so the
    // rest of the page would become script text
    const data = JSON.stringify({ text: "<!--<script>", other: "a <!-- b" })
    const { output } = serialize(
      html(head(script({ type: "application/json" }, data)), body(p("end"))),
    )
    const scriptText = output.slice(
      output.indexOf('json">') + 6,
      output.indexOf("</script>"),
    )
    assert.doesNotMatch(scriptText, /<!--/)
    // `\u003C` parses back to `<` in JSON (and in JS strings)
    assert.deepEqual(JSON.parse(scriptText), JSON.parse(data))
    assert.match(output, /<\/script><\/head><body><p>end<\/p>/)
  })
})

describe("minidom: errors and small accessors", () => {
  test("createElementNS rejects an unknown namespace", () => {
    assert.throws(
      () => document.createElementNS("urn:nope", "x"),
      /Unkown namespace: urn:nope/,
    )
  })

  test("lastElementChild skips text, and cloneNode copies text and comments", () => {
    const parent = el("div")
    const b = el("b")
    parent.appendChild(b)
    parent.appendChild(mini(document.createTextNode("t")))
    assert.equal(parent.lastElementChild, b)
    assert.equal(el("div").lastElementChild, null)
    const text = mini(document.createTextNode("copy"))
    const copy = mini(text.cloneNode())
    assert.notEqual(copy, text)
    assert.equal(copy.textContent, "copy")
  })

  test("reset() on an element that is not a form does nothing", () => {
    const input = el("input")
    input.value = "typed"
    const div = el("div")
    div.appendChild(input)
    div.reset()
    assert.equal(input.value, "typed")
  })
})

describe("minidom: escaping and raw text", () => {
  const { html, body, p, div, skruvText, skruvComment } = elementFactory
  /** @param {unknown} tree */
  const page = (tree) => {
    render(tree)
    return toHTML(mini(document.documentElement), "", {})
  }

  test("text escapes &, < and >, so entity-like text is shown as written", () => {
    assert.equal(
      page(html(body(p("a &lt; b & c <d>")))),
      "<!DOCTYPE html><html><body><p>a &amp;lt; b &amp; c &lt;d&gt;</p></body></html>",
    )
  })

  test("skruvText writes its text as it is", () => {
    assert.equal(
      page(html(body(div(skruvText('<b>raw</b> & {"a":"<x>"}'))))),
      '<!DOCTYPE html><html><body><div><b>raw</b> & {"a":"<x>"}</div></body></html>',
    )
  })

  test("element children of skruvText are still serialized as elements", () => {
    assert.equal(
      page(html(body(skruvText(p("a & b"))))),
      "<!DOCTYPE html><html><body><p>a &amp; b</p></body></html>",
    )
  })

  test("comments keep their escaping", () => {
    assert.equal(
      page(html(body(skruvComment("a & <b>")))),
      "<!DOCTYPE html><html><body><!--a & &lt;b&gt;--></body></html>",
    )
  })

  test("a skruvText at the document root is the whole output, unescaped", () => {
    const vnode = skruvText("User-agent: *\nDisallow: /a&b<c")
    render(vnode)
    /** @type {Record<string, string>} */
    const headers = {}
    assert.equal(
      toHTML(mini(document.documentElement), "", headers),
      "User-agent: *\nDisallow: /a&b<c",
    )
    assert.equal(headers["content-type"], undefined)
    // the document root is now that text, so rendering again updates it
    render(skruvText("User-agent: *"))
    assert.equal(
      toHTML(mini(document.documentElement), "", {}),
      "User-agent: *",
    )
  })
})

describe("minidom: attribute names", () => {
  test("HTML elements lowercase attribute names, like a browser; SVG keeps the case", () => {
    const div = el("div")
    div.setAttribute("tabIndex", "1")
    assert.deepEqual(div.getAttributeNames(), ["tabindex"])
    assert.equal(div.getAttribute("TABINDEX"), "1")
    div.removeAttribute("TabIndex")
    assert.deepEqual(div.getAttributeNames(), [])
    // Only ASCII letters, as in a browser
    div.setAttribute("data-Ä", "x")
    assert.deepEqual(div.getAttributeNames(), ["data-Ä"])

    const svg = mini(
      document.createElementNS("http://www.w3.org/2000/svg", "svg"),
    )
    svg.setAttribute("viewBox", "0 0 1 1")
    assert.deepEqual(svg.getAttributeNames(), ["viewBox"])
    assert.equal(svg.getAttribute("viewbox"), null)
  })
})
