/** @type {function} */
let resolveStyles = () => {}
let promiseStyles = new Promise((resolve) => {
  resolveStyles = resolve
})
/** @type {Map<string, string>} */
const styleMap = new Map()

/**
 * @param {string} str
 * @returns {string}
 */
const hash = (str) => {
  let hash = 0
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i)
    hash |= 0 // Convert to 32bit integer
  }
  return hash.toString()
}

/**
 * Scoped CSS helper: returns a class name, and wraps the stylesheet in a
 * native `@scope` rule for elements with that class. `:scope` is the element
 * itself; other selectors match inside it.
 * @param {TemplateStringsArray} strings
 * @param {(String | Number | Boolean | undefined)[]} keys
 * @returns {string}
 */
export const css = (strings, ...keys) => {
  const stylesheet = strings
    .map((s, i) => s + (keys[i]?.toString() || ""))
    .join("")
  const scope = hash(stylesheet)
  const className = `skruv-css-scope-${scope}`
  if (!styleMap.has(scope)) {
    styleMap.set(scope, `@scope (.${className}) {${stylesheet}}`)
    resolveStyles()
  }
  return className
}

/**
 * @returns {AsyncGenerator<string>}
 */
export async function* cssTextGenerator() {
  yield Array.from(styleMap.values()).join("")
  while (true) {
    await promiseStyles
    yield Array.from(styleMap.values()).join("")
    promiseStyles = new Promise((resolve) => {
      resolveStyles = resolve
    })
  }
}
