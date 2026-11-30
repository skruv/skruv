import assert from "node:assert"
import { test } from "node:test"
import wait from "../utils/generators/waitPromise.js"
import * as react from "../utils/jsx-react-runtime.js"
import * as jsx from "../utils/jsx-runtime.js"
import { Location } from "../utils/minidom.js"
import isolated from "./isolated.js"

isolated("jsx", () => {
  test("jsx", async () => {
    globalThis.location = new Location("http://127.0.0.1:8000/")
    // Through a variable so tsc does not typecheck the minified bundle
    const bundle = "../examples/jsx/index.min.js"
    await import(bundle)
    await wait(1)
    assert.strictEqual(
      document.documentElement.innerHTML,
      '<!DOCTYPE html><html lang="en-US"><head><title>jsx</title><meta name="viewport" content="width=device-width, initial-scale=1"/><style>\n  :root {\n    color: white;\n    background: #0f0f0f;\n  }\n</style></head><body><div data-label="A component attribute"><p>A component child</p></div><div><p>Hello world</p></div></body></html>',
    )
  })
})

isolated("jsx-runtimes", () => {
  // Runtime tests for utils/jsx-runtime.ts and utils/jsx-react-runtime.ts (built by `npm run build-jsx-runtimes`).

  test("skruv/jsx-runtime: elements, fragments, components and prefixed names", () => {
    assert.deepStrictEqual(jsx.jsx("div", { class: "a", children: "x" }), {
      isSkruvDom: true,
      t: "div",
      c: [{ class: "a" }, "x"],
    })
    assert.deepStrictEqual(jsx.jsx("br", {}), {
      isSkruvDom: true,
      t: "br",
      c: [{}],
    })
    assert.deepStrictEqual(jsx.jsx(jsx.Fragment, { children: ["a", "b"] }), [
      "a",
      "b",
    ])
    assert.deepStrictEqual(jsx.jsx(jsx.Fragment, {}), [])
    const Component = (/** @type {Record<string, unknown>} */ props) =>
      jsx.jsx("p", { children: props.name })
    assert.deepStrictEqual(jsx.jsx(Component, { name: "n" }), {
      isSkruvDom: true,
      t: "p",
      c: [{}, "n"],
    })
    // Prefixed names stay as they are; render turns svgA into an SVG <a>
    assert.strictEqual(
      /** @type {{ t: string }} */ (jsx.jsx("svgA", {})).t,
      "svgA",
    )
    assert.strictEqual(jsx.jsxDEV, jsx.jsx)
  })

  test("skruv/react/jsx-runtime: React names are converted, camelCase SVG names and custom elements are kept", () => {
    const onClick = () => {}
    assert.deepStrictEqual(
      react.jsx("label", {
        className: "c",
        htmlFor: "f",
        onClick,
        onChange: onClick,
        children: "x",
      }),
      {
        isSkruvDom: true,
        t: "label",
        c: [{ class: "c", for: "f", onclick: onClick, oninput: onClick }, "x"],
      },
    )
    assert.deepStrictEqual(
      react.jsx("svg", { viewBox: "0 0 1 1", strokeWidth: 2 }),
      {
        isSkruvDom: true,
        t: "svg",
        c: [{ viewBox: "0 0 1 1", "stroke-width": 2 }],
      },
    )
    assert.deepStrictEqual(react.jsx("my-el", { className: "c", onClick }), {
      isSkruvDom: true,
      t: "my-el",
      c: [{ className: "c", onClick }],
    })
    // Components get their props unconverted, like React components
    const Component = (/** @type {Record<string, unknown>} */ props) => props
    assert.deepStrictEqual(react.jsx(Component, { className: "c" }), {
      className: "c",
    })
    assert.strictEqual(react.Fragment, jsx.Fragment)
    assert.strictEqual(react.jsxDEV, react.jsx)
  })
})
