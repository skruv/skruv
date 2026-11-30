/**
 * Wake-ups of the cssTextGenerator instances waiting for a new stylesheet, one
 * per waiting instance.
 * @type {Set<() => void>}
 */
const waiting = new Set()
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
    for (const wake of waiting) {
      wake()
    }
    waiting.clear()
  }
  return className
}

/**
 * Yields the CSS of every stylesheet registered with the css tag, then again
 * after each new one. Any number of instances can run at once.
 * @returns {AsyncGenerator<string>}
 */
export async function* cssTextGenerator() {
  while (true) {
    const count = styleMap.size
    yield Array.from(styleMap.values()).join("")
    // Stylesheets are only ever added, so a changed size means one arrived
    // while this instance was suspended at the yield
    if (styleMap.size === count) {
      await new Promise((resolve) => waiting.add(() => resolve(undefined)))
    }
  }
}
