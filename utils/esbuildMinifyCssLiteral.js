import { readFile } from "node:fs/promises"
/** @import { Loader, PartialMessage, Plugin } from "esbuild-wasm" */
import esbuild from "./esbuildPeer.js"

/**
 * A tagged template found in the source: the text between its backticks
 * (`start` to `end`) and the ranges of its literal parts and `${…}`
 * expressions, as source offsets.
 * @typedef {{ start: number, end: number, quasis: [number, number][], exprs: [number, number][] }} Template
 */

const identStart = /[\p{ID_Start}$_]/u
const identPart = /[\p{ID_Continue}$‌‍]/u
/** After these words a `/` starts a regular expression, not a division. */
const keywordsBeforeExpression = new Set(
  "await case delete do else in instanceof new of return throw typeof void yield".split(
    " ",
  ),
)

/**
 * Find the `css` tagged templates in JS/TS source: `` css`…` `` (also as a
 * member, `` x.css`…` ``) and the comment tags `` /*css*\/`…` `` and
 * `` /* css *\/`…` ``. A small scanner skips comments, strings, regular
 * expressions and other templates, so text that only looks like a tag is
 * ignored. JSX text is scanned as code (see README "Scoped CSS"): a closing
 * tag's `/` (`</p>`) starts a regular expression and a quote (`Don't`) a
 * string, each to the end of the line, so a template later on that line is
 * missed; a lone backtick pairs with the next backtick in the file.
 * @param {string} src
 * @returns {Template[]}
 */
export const findCssTemplates = (src) => {
  /** @type {Template[]} */
  const found = []
  const i = src.startsWith("#!") ? src.indexOf("\n") : 0
  if (i < 0) return found
  // Whether the previous token ends an expression (then `/` divides)
  let afterValue = false
  // Position of a `css` tag that the next backtick (after whitespace) belongs to
  let tagEnd = -1

  /** @param {number} from */
  const skipSpace = (from) => {
    let j = from
    while (j < src.length && /\s/.test(src[j] ?? "")) j++
    return j
  }

  /**
   * Scan a template literal starting after its opening backtick.
   * @param {number} from
   * @returns {{ end: number, quasis: [number, number][], exprs: [number, number][] }}
   */
  const scanTemplate = (from) => {
    /** @type {[number, number][]} */
    const quasis = []
    /** @type {[number, number][]} */
    const exprs = []
    let partStart = from
    let j = from
    while (j < src.length) {
      const c = src[j]
      if (c === "\\") {
        j += 2
      } else if (c === "`") {
        quasis.push([partStart, j])
        return { end: j, quasis, exprs }
      } else if (c === "$" && src[j + 1] === "{") {
        quasis.push([partStart, j])
        const close = scanCode(j + 2, true)
        exprs.push([j + 2, close])
        j = close + 1
        partStart = j
      } else {
        j++
      }
    }
    quasis.push([partStart, src.length])
    return { end: src.length, quasis, exprs }
  }

  /**
   * Scan code from `from`; with `untilBrace`, stop at the `}` that closes a
   * `${` and return its position.
   * @param {number} from
   * @param {boolean} untilBrace
   * @returns {number}
   */
  const scanCode = (from, untilBrace) => {
    let depth = 0
    let j = from
    while (j < src.length) {
      const c = src[j] ?? ""
      const next = src[j + 1]
      if (/\s/.test(c)) {
        j++
      } else if (c === "/" && next === "/") {
        const nl = src.indexOf("\n", j)
        j = nl < 0 ? src.length : nl
      } else if (c === "/" && next === "*") {
        const close = src.indexOf("*/", j + 2)
        const end = close < 0 ? src.length : close + 2
        const comment = src.slice(j, end)
        j = end
        if (comment === "/*css*/" || comment === "/* css */") {
          tagEnd = j
        }
      } else if (c === "'" || c === '"') {
        j++
        while (j < src.length && src[j] !== c && src[j] !== "\n") {
          j += src[j] === "\\" ? 2 : 1
        }
        j++
        afterValue = true
        tagEnd = -1
      } else if (c === "`") {
        const tagged = tagEnd >= 0 && skipSpace(tagEnd) === j
        tagEnd = -1
        const t = scanTemplate(j + 1)
        if (tagged) {
          found.push({ start: j + 1, ...t })
        }
        j = t.end + 1
        afterValue = true
      } else if (c === "/" && !afterValue) {
        // Regular expression: ends at an unescaped / outside a [class]
        j++
        let inClass = false
        while (j < src.length && src[j] !== "\n") {
          const r = src[j]
          if (r === "\\") {
            j += 2
            continue
          }
          j++
          if (r === "[") inClass = true
          else if (r === "]") inClass = false
          else if (r === "/" && !inClass) break
        }
        while (j < src.length && identPart.test(src[j] ?? "")) j++ // flags
        afterValue = true
        tagEnd = -1
      } else if (identStart.test(c) || c === "\\") {
        const start = j
        j++
        while (j < src.length && identPart.test(src[j] ?? "")) j++
        const word = src.slice(start, j)
        tagEnd = word === "css" ? j : -1
        afterValue = !keywordsBeforeExpression.has(word)
      } else if (/[0-9]/.test(c) || (c === "." && /[0-9]/.test(next ?? ""))) {
        j++
        while (j < src.length && /[\w.]/.test(src[j] ?? "")) j++
        afterValue = true
        tagEnd = -1
      } else {
        if (c === "{") depth++
        if (c === "}") {
          if (untilBrace && depth === 0) return j
          depth--
        }
        // `)` and `]` end an expression; `}` usually ends a block
        afterValue = c === ")" || c === "]"
        if (c !== ".") tagEnd = -1 // `x.css` is still a css tag
        j++
      }
    }
    return src.length
  }

  scanCode(i, false)
  // A css template inside another one's ${…} is copied with its parent
  return found.filter(
    (t) => !found.some((o) => o !== t && o.start < t.start && t.end < o.end),
  )
}

/**
 * Minify one template's CSS. `${…}` expressions are swapped for placeholder
 * identifiers (valid as values, selectors and property names) and back.
 * @param {string} src
 * @param {Template} t
 * @returns {Promise<{ code: string } | { problem: string }>}
 */
const minifyTemplate = async (src, t) => {
  const parts = t.quasis.map(([s, e]) => src.slice(s, e))
  // Escapes mean something different to JS and CSS; leave such literals as written
  if (parts.some((p) => p.includes("\\"))) {
    return { problem: "it contains a backslash escape" }
  }
  const placeholder = (/** @type {number} */ n) => `--skruv-css-literal-${n}`
  let css = parts[0] ?? ""
  for (let n = 1; n < parts.length; n++) {
    css += placeholder(n - 1) + parts[n]
  }
  const result = await esbuild
    .transform(css, { loader: "css", minify: true })
    .catch((/** @type {{ errors?: { text: string }[] }} */ e) => ({
      code: "",
      warnings: e.errors ?? [{ text: String(e) }],
    }))
  if (result.warnings.length) {
    return { problem: result.warnings.map((w) => w.text).join("; ") }
  }
  let code = result.code.trim()
  // Checked before the expressions go back in: only the CSS must be plain text
  if (/`|\\|\$\{/.test(code)) {
    return { problem: "the minified CSS cannot be written back as a template" }
  }
  for (let n = 0; n < t.exprs.length; n++) {
    const pieces = code.split(placeholder(n))
    const expr = t.exprs[n]
    // Each expression must survive exactly once (a dropped duplicate
    // declaration, for example, would lose one)
    if (pieces.length !== 2 || !expr) {
      return { problem: "minifying would drop or repeat an interpolation" }
    }
    code = pieces.join(`\${${src.slice(expr[0], expr[1])}}`)
  }
  return { code }
}

/**
 * The esbuild loader for a JS/TS file. JS files get `jsx` so that JSX keeps
 * working in `.js` files.
 * @param {string} path
 * @returns {Loader}
 */
const loaderFor = (path) => {
  if (/\.tsx$/.test(path)) return "tsx"
  if (/\.[cm]?ts$/.test(path)) return "ts"
  return "jsx"
}

/** @type {Plugin} */
const minifyCssLiteral = {
  name: "minify-css-literal",
  setup(build) {
    build.onLoad({ filter: /\.[cm]?[jt]sx?$/ }, async (args) => {
      const src = await readFile(args.path, "utf8")
      /** @type {PartialMessage[]} */
      const warnings = []
      let contents = src
      // Splice from the end so earlier offsets stay valid
      for (const t of findCssTemplates(src).reverse()) {
        const result = await minifyTemplate(src, t)
        if ("code" in result) {
          contents =
            contents.slice(0, t.start) + result.code + contents.slice(t.end)
        } else {
          const before = src.slice(0, t.start)
          const line = before.split("\n").length
          const column = t.start - before.lastIndexOf("\n") - 1
          warnings.push({
            text: `This css literal was left as written: ${result.problem}`,
            location: {
              file: args.path,
              line,
              column,
              lineText: src.split("\n")[line - 1] ?? "",
            },
          })
        }
      }
      return { contents, loader: loaderFor(args.path), warnings }
    })
  },
}

export default minifyCssLiteral
