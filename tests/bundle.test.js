import assert from "node:assert"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, describe, test } from "node:test"
import * as esbuild from "esbuild-wasm"
import minifyCssLiteral from "../utils/esbuildMinifyCssLiteral.js"

describe("minify-css-literal", () => {
  /** @type {string} */
  let dir = ""
  before(async () => {
    dir = await mkdtemp(join(tmpdir(), "skruv-bundle-test-"))
  })
  after(async () => {
    await rm(dir, { recursive: true, force: true })
  })

  /**
   * Build `files` (name -> source) from `entry` with only the plugin, without
   * minifying the JS, so the template literals can be read back.
   * @param {Record<string, string>} files
   * @param {string} [entry]
   */
  const build = async (files, entry = Object.keys(files)[0] ?? "") => {
    for (const [name, source] of Object.entries(files)) {
      await writeFile(join(dir, name), source)
    }
    const result = await esbuild.build({
      entryPoints: [join(dir, entry)],
      bundle: true,
      write: false,
      format: "esm",
      logLevel: "silent",
      plugins: [minifyCssLiteral],
    })
    return {
      code: result.outputFiles[0]?.text ?? "",
      warnings: result.warnings.map((w) => w.text),
    }
  }

  test("minifies a css tagged template", async () => {
    const { code, warnings } = await build({
      "plain.js":
        "const css = (s) => s\nexport const a = css`  a  {  color :  blue ;  }  `\n",
    })
    assert.match(code, /css`a\{color:#00f\}`/)
    assert.deepStrictEqual(warnings, [])
  })

  test("text that only looks like a css template is left alone, and real ones are still minified", async () => {
    const { code, warnings } = await build({
      "lookalikes.js": [
        "const css = (s) => s",
        "// a comment about css`, then `x`",
        "/* block comment: css`  p  {  }  ` */",
        'export const s1 = "css`  q  {  }  `"',
        "export const s2 = 'css`'",
        "export const re = /css`  r  `/",
        "const mycss = (s) => s",
        "export const other = mycss`  keep  {  this  }  `",
        "export const a = css`  a  {  color :  blue ;  }  `",
        "",
      ].join("\n"),
    })
    assert.match(code, /css`a\{color:#00f\}`/)
    assert.ok(code.includes('"css`  q  {  }  `"'))
    assert.ok(code.includes("/css`  r  `/"))
    assert.ok(code.includes("mycss`  keep  {  this  }  `"))
    assert.deepStrictEqual(warnings, [])
  })

  test("interpolations in values and selectors are kept", async () => {
    const { code, warnings } = await build({
      "interp.js": [
        "const css = (s) => s",
        "const color = 'red'",
        "const cls = 'x'",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: JS source text for the fixture
        "export const a = css`  .${cls}  >  b  {  color :  ${color} ;  margin :  0px  }  `",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: JS source text for the fixture
        "export const b = css`  i  {  color :  ${color ? `red` : `blue`} ;  }  `",
        "",
      ].join("\n"),
    })
    assert.match(code, /css`\.\$\{cls\}>b\{color:\$\{color\};margin:0\}`/)
    assert.match(code, /css`i\{color:\$\{color \? `red` : `blue`\}\}`/)
    assert.deepStrictEqual(warnings, [])
  })

  test("a literal that is not valid CSS is left as written with a warning; the others are minified", async () => {
    const { code, warnings } = await build({
      "mixin.js": [
        "const css = (s) => s",
        "const mixin = 'color: red;'",
        // biome-ignore lint/suspicious/noTemplateCurlyInString: JS source text for the fixture
        "export const bad = css`  a  {  ${mixin}  }  `",
        "export const good = css`  b  {  color :  blue ;  }  `",
        "",
      ].join("\n"),
    })
    // biome-ignore lint/suspicious/noTemplateCurlyInString: JS source text for the fixture
    assert.ok(code.includes("css`  a  {  ${mixin}  }  `"))
    assert.match(code, /css`b\{color:#00f\}`/)
    assert.strictEqual(warnings.length, 1)
    assert.match(warnings[0] ?? "", /left as written/)
  })

  test("comment tags (/*css*/ and /* css */) are minified", async () => {
    const { code } = await build({
      "comment-tag.js": [
        "export const a = /*css*/ `  a  {  color :  blue ;  }  `",
        "export const b = /* css */`  b  {  color :  blue ;  }  `",
        "",
      ].join("\n"),
    })
    assert.ok(code.includes("`a{color:#00f}`"))
    assert.ok(code.includes("`b{color:#00f}`"))
  })

  test("JSX in .js files still works, JSON imports load as JSON", async () => {
    const { code, warnings } = await build({
      "jsx.js": [
        'import data from "./data.json"',
        "const h = (...a) => a",
        "const css = (s) => s",
        "/** @jsx h */",
        "export const el = <p>Don't {data.a}</p>",
        "export const a = css`  a  {  color :  blue ;  }  `",
        "",
      ].join("\n"),
      "data.json": '{ "a": 1 }',
    })
    assert.match(code, /h\("p"/)
    assert.match(code, /css`a\{color:#00f\}`/)
    assert.deepStrictEqual(warnings, [])
  })
})
