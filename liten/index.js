/**
 * Attributes: `false` removes an attribute, `on*` keys set event handler properties.
 * @typedef {Record<string, any>} Attributes
 */
/**
 * A virtual element created by `e`: tag name, children and attributes.
 * @typedef {{ t: string, c: Child[], a: Attributes | false }} VirtualElement
 */
/** @typedef {string | VirtualElement} Child */

/** @typedef {(a?: Attributes | false, ...c: Child[]) => VirtualElement} Factory */

/**
 * Element constructors, one per tag name: `const { div } = e`, then
 * `div(attributes, ...children)`.
 * @type {Record<string, Factory>}
 */
export const e = new Proxy(
  {},
  {
    get: (_, t) =>
      /** @type {Factory} */ (
        (a = false, ...c) => ({ t: /** @type {string} */ (t), c, a })
      ),
  },
)
/**
 * Patch `current` (and its children) to match `object`.
 * @param {VirtualElement} object
 * @param {Element} [current] Defaults to the whole document
 * @returns {Element}
 */
export const r = (object, current = document.documentElement) => {
  // For assigning handler and form-state properties by name
  const el = /** @type {Record<string, unknown>} */ (
    /** @type {unknown} */ (current)
  )
  if (object.a) {
    for (const key in object.a) {
      if (
        (key[0] === "o" && key[1] === "n" && el[key] === object.a[key]) ||
        `${object.a[key]}` === `${current.getAttribute(key)}`
      )
        continue
      if (key[0] === "o" && key[1] === "n") {
        // Event listener
        el[key] = object.a[key]
        continue
      }
      if (object.a[key] !== false) {
        current.setAttribute(key, object.a[key])
        if (key === "checked" || key === "selected" || key === "value") {
          el[key] = object.a[key]
        }
      } else {
        current.removeAttribute(key)
      }
    }
  }
  if (current.hasChildNodes()) {
    if (!object.c.length) {
      // Old children, no new children
      current.textContent = ""
      return current
    }
    // Both old and new children, diff
    for (let i = 0; i < object.c.length; i++) {
      const c = object.c[i]
      // Element children are compared by localName (undefined for text nodes)
      const p = /** @type {Element | undefined} */ (current.childNodes[i])
      if (typeof c === "string") {
        if (!p) {
          current.append(c)
        } else if (p.nodeName !== "#text") {
          p.replaceWith(c)
        } else if (p.nodeValue !== c) {
          p.nodeValue = c
        }
        continue
      }
      if (!p) {
        current.append(r(c, document.createElement(c.t)))
      } else if (p.localName !== c.t) {
        p.replaceWith(r(c, document.createElement(c.t)))
      } else {
        r(c, p)
      }
    }
    if (current.childNodes.length > object.c.length) {
      const rg = document.createRange()
      // Known bug: this indexes `children` (elements only) with a `childNodes`
      // count, so trailing text nodes are not removed, and it throws when there
      // is no element at that index (e.g. div("a", "b") -> div("a")).
      rg.setStartBefore(
        /** @type {Element} */ (current.children[object.c.length]),
      )
      rg.setEndAfter(/** @type {Element} */ (current.lastElementChild))
      rg.deleteContents()
    }
  } else if (!object.c.length) {
    // No old children, no new children
  } else {
    // No old children, new children
    const newChildren = []
    for (let i = 0; i < object.c.length; i++) {
      const c = object.c[i]
      if (typeof c === "string") {
        newChildren.push(c)
        continue
      }
      newChildren.push(r(c, document.createElement(c.t)))
    }
    current.append(...newChildren)
  }
  return current
}
