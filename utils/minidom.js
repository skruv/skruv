import cssom from "./cssom.js"

const htmlNS = "http://www.w3.org/1999/xhtml"
const svgNS = "http://www.w3.org/2000/svg"
const mathmlNS = "http://www.w3.org/1998/Math/MathML"
const atomNS = "http://www.w3.org/2005/Atom"
const sitemapNS = "https://www.sitemaps.org/schemas/sitemap/0.9"

// CSSOM polyfill
globalThis.CSSOM = cssom
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.CSSMediaRule = cssom.CSSMediaRule
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.CSSStyleRule = cssom.CSSStyleRule

// Minimal, naive DOM implementation. Enough for skruv
const document = {
  /** @type {HTMLElement?} */
  documentElement: null,
  /**
   * @param {string} data
   * @returns {HTMLElement}
   */
  createComment: (data) => new Comment(data),
  /**
   * @param {string} data
   * @returns {Text}
   */
  createTextNode: (data) => new Text(data),
  /**
   * @param {typeof htmlNS|typeof svgNS|typeof mathmlNS} ns
   * @param {string} nodeName
   * @returns {Element}
   */
  createElementNS: (ns, nodeName) => {
    if (ns === htmlNS) {
      return new HTMLElement(nodeName)
    }
    if (ns === svgNS) {
      return new SVGElement(nodeName)
    }
    if (ns === mathmlNS) {
      return new MathMLElement(nodeName)
    }
    if (ns === atomNS) {
      return new AtomElement(nodeName)
    }
    if (ns === sitemapNS) {
      return new SitemapElement(nodeName)
    }
    throw new Error(`Unkown namespace: ${ns}`)
  },
  querySelector: () => null,
  querySelectorAll: () => [],
}

export class Element {
  /** @param {string} nodeName */
  constructor(nodeName = "") {
    /** @type {Element[]} */
    this.childNodes = []
    /** @type {{ [key: string]: string; }} */
    this.attributes = {}
    /** @type {Element?} */
    this.parentNode = null
    /** @type {{ [key: string]: function[]; }} */
    this.eventListeners = {}
    this.ownerDocument = document
    this.nodeName = nodeName
    this.data = ""
    this.isSvg = false
  }

  /**
   * @param {Element} newNode
   * @param {Element} oldNode
   */
  replaceChild(newNode, oldNode) {
    if (newNode.parentNode) {
      newNode.parentNode.childNodes.splice(
        newNode.parentNode.childNodes.indexOf(newNode),
        1,
      )
    }
    this.childNodes[this.childNodes.indexOf(oldNode)] = newNode
    newNode.parentNode = this
    oldNode.parentNode = null
    if (oldNode === document.documentElement) {
      document.documentElement = newNode
    }
  }

  /** @param {Element} node */
  appendChild(node) {
    if (node.parentNode) {
      node.parentNode.childNodes.splice(
        node.parentNode.childNodes.indexOf(node),
        1,
      )
    }
    this.childNodes.push(node)
    node.parentNode = this
  }

  /** @param {Element} node */
  removeChild(node) {
    node.parentNode = null
    this.childNodes.splice(this.childNodes.indexOf(node), 1)
  }

  /**
   * @param {Element} newNode
   * @param {Element} oldNode
   */
  insertBefore(newNode, oldNode) {
    if (newNode.parentNode) {
      newNode.parentNode.childNodes.splice(
        newNode.parentNode.childNodes.indexOf(newNode),
        1,
      )
    }
    this.childNodes.splice(this.childNodes.indexOf(oldNode), 0, newNode)
    newNode.parentNode = this
  }

  replaceChildren() {
    this.childNodes = []
  }

  /**
   * Reset form controls. Minidom has no separate "default value" state, so
   * the attributes are the source of truth (like the value/defaultValue split
   * in a real browser, collapsed to attributes only).
   */
  reset() {
    if (this.nodeName !== "form") {
      return
    }
    /** @param {any} node */
    const visit = (node) => {
      if (node.nodeName === "input" || node.nodeName === "textarea") {
        if (
          node.attributes.type === "checkbox" ||
          node.attributes.type === "radio"
        ) {
          node.checked =
            node.attributes.checked !== undefined &&
            node.attributes.checked !== "false"
        } else {
          node.value = node.attributes.value ?? ""
        }
      } else if (node.nodeName === "select") {
        for (const option of node.children || []) {
          if (option.nodeName === "option") {
            option.selected =
              option.attributes.selected !== undefined &&
              option.attributes.selected !== "false"
          }
        }
      }
      node.childNodes?.forEach(visit)
    }
    this.childNodes?.forEach(visit)
  }

  /** @param {string | number} name */
  getAttribute(name) {
    return this.attributes[name]
  }

  /** @param {string | number} name */
  removeAttribute(name) {
    delete this.attributes[name]
  }

  getAttributeNames() {
    return Object.keys(this.attributes)
  }

  /**
   * @param {string | number} name
   * @param {any} value
   */
  setAttribute(name, value) {
    this.attributes[name] = value
  }

  /**
   * @param {string | number} name
   * @param {Function} _value
   */
  removeEventListener(name, _value) {
    delete this.eventListeners[name]
  }

  /**
   * @param {string | number} name
   * @param {function} value
   */
  addEventListener(name, value) {
    if (!this.eventListeners[name]) {
      this.eventListeners[name] = []
    }
    this.eventListeners[name].push(value)
  }

  /** @param {Event} event */
  dispatchEvent(event) {
    if (this.eventListeners[event.type]) {
      this.eventListeners[event.type].forEach((listener) => {
        listener({
          ...event,
          currentTarget: this,
          preventDefault: () => {},
        })
      })
    }
    if (this.parentNode) {
      this.parentNode.dispatchEvent(event)
    }
  }

  /** @param {Element} _node */
  contains(_node) {
    return true
  }

  /** @returns {Element} */
  cloneNode() {
    if (this.nodeName === "skruvComment") {
      return new Comment(this.data)
    }
    if (this.nodeName === "#text") {
      return new Text(this.data)
    }
    // We need to clone this element
    return new /** @type {typeof Element} */ (this.constructor)(this.nodeName)
  }

  get children() {
    return this.childNodes.filter(
      (e) => e.nodeName !== "#text" && e.nodeName !== "skruvComment",
    )
  }

  get innerHTML() {
    return toHTML(this, "", {})
  }

  get textContent() {
    return toText(this)
  }

  set textContent(data) {
    if (!(this instanceof Text || this instanceof Comment)) {
      const text = new Text(data)
      this.childNodes = [text]
      text.parentNode = this
    } else {
      this.data = data
    }
  }
}

export class HTMLElement extends Element {}
export class SVGElement extends Element {}
export class AtomElement extends Element {}
export class SitemapElement extends Element {}
export class MathMLElement extends Element {}
export class HTMLOptionElement extends HTMLElement {}
export class HTMLInputElement extends HTMLElement {}

export class Text extends Element {
  constructor(data = "") {
    super("#text")
    /** @type {string} */
    this.data = data
  }
}

export class Comment extends Element {
  constructor(data = "") {
    super("skruvComment")
    /** @type {string} */
    this.data = data
  }
}

export class Location extends URL {
  get ancestorOrigins() {
    return {
      length: 0,
      item: () => null,
      contains: () => false,
      [Symbol.iterator]: function* () {},
    }
  }

  /** @param {string|URL} url */
  assign(url) {
    this.constructor(url)
  }

  reload() {}
  /** @param {string|URL} url */
  replace(url) {
    this.constructor(url)
  }
}

// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.Location = Location

// Global MiniDOM classes for use in instanceof
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.Element = Element
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.HTMLOptionElement = HTMLOptionElement
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.HTMLInputElement = HTMLInputElement
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.SVGElement = SVGElement
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.HTMLElement = HTMLElement
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.MathMLElement = MathMLElement
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.Text = Text
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.Comment = Comment

// Minimal FormData that understands minidom form elements: it collects the
// values of named input/textarea/select descendants from their properties
// (falling back to attributes). For non-minidom arguments it delegates to the
// native FormData (e.g. `new FormData()` or an iterable of pairs), so
// overwriting the global does not change behaviour for other use-cases.
const NativeFormData = globalThis.FormData
/**
 * @param {Element} form
 * @param {Map<string, any[]>} entries
 */
const collectFormFields = (form, entries) => {
  /** @param {any} node */
  const visit = (node) => {
    const tag = node.nodeName
    if (tag === "input" || tag === "textarea" || tag === "select") {
      const name = node.getAttribute("name")
      if (name !== undefined) {
        if (tag === "select") {
          const options = (node.children || []).filter(
            /** @param {Element} o */ (o) => o.nodeName === "option",
          )
          const chosen =
            options.find(
              /** @param {Element} o */ (o) =>
                o.attributes.selected !== undefined &&
                o.attributes.selected !== "false",
            ) || options[0]
          if (chosen) {
            const values = entries.get(name) || []
            values.push(chosen.attributes.value ?? toText(chosen))
            entries.set(name, values)
          }
        } else {
          const values = entries.get(name) || []
          values.push(node.value ?? node.attributes.value ?? "")
          entries.set(name, values)
        }
      }
    }
    node.childNodes?.forEach(visit)
  }
  form.childNodes?.forEach(visit)
}
const MiniFormData = class FormData {
  /** @param {any} form */
  constructor(form) {
    /** @type {Map<string, any[]>} */
    this._entries = new Map()
    if (form instanceof Element) {
      collectFormFields(form, this._entries)
    } else if (NativeFormData) {
      for (const [key, value] of new NativeFormData(/** @type {any} */ form)) {
        const values = this._entries.get(key) || []
        values.push(value)
        this._entries.set(key, values)
      }
    }
  }

  /** @param {string} name */
  get(name) {
    return this._entries.get(name)?.[0] ?? null
  }

  /** @param {string} name */
  getAll(name) {
    return this._entries.get(name) || []
  }

  /** @param {string} name */
  has(name) {
    return this._entries.has(name)
  }

  /**
   * @param {string} name
   * @param {any} value
   */
  append(name, value) {
    const values = this._entries.get(name) || []
    values.push(value)
    this._entries.set(name, values)
  }

  /**
   * @param {string} name
   * @param {any} value
   */
  set(name, value) {
    this._entries.set(name, [value])
  }

  /** @param {string} name */
  delete(name) {
    this._entries.delete(name)
  }

  *entries() {
    for (const [name, values] of this._entries) {
      for (const value of values) {
        yield [name, value]
      }
    }
  }

  *keys() {
    for (const name of this._entries.keys()) {
      yield name
    }
  }

  *values() {
    for (const values of this._entries.values()) {
      for (const value of values) {
        yield value
      }
    }
  }

  /** @param {Function} fn */
  forEach(fn) {
    for (const [name, value] of this) {
      fn(value, name, this)
    }
  }

  [Symbol.iterator]() {
    return this.entries()
  }
}
// @ts-expect-error: Type confusion between polyfilled and real FormData
globalThis.FormData = MiniFormData

// global variable to indicate that we are in an SSR setting
globalThis.isSkruvSSR = true

// Fake EventSource
export class EventSource {
  /**
   * @param {URL | string} _url
   * @param {EventSourceInit} [_init]
   */
  constructor(_url, _init) {
    this.CONNECTING = 0
    this.OPEN = 1
    this.CLOSED = 2
  }

  addEventListener() {}
  close() {}
}
// @ts-expect-error: Type confusion between polyfilled and real elements
globalThis.EventSource = EventSource

if (!globalThis?.addEventListener) {
  globalThis.addEventListener = () => {}
}

// Reset function to get a new global document
export const reset = () => {
  const rootElement = new HTMLElement("document")
  const documentElement = new HTMLElement("html")
  documentElement.parentNode = rootElement
  rootElement.childNodes = [documentElement]
  document.documentElement = documentElement
  // @ts-expect-error: Type confusion between polyfilled and real elements
  globalThis.document = document
}
reset()

export const getContext = () => {
  const _document = { ...document }
  const rootElement = new HTMLElement("document")
  const documentElement = new HTMLElement("html")
  documentElement.parentNode = rootElement
  rootElement.childNodes = [documentElement]
  _document.documentElement = documentElement
  return {
    document: _document,
    EventSource,
    Location,
    URL,
    Element,
    HTMLOptionElement,
    HTMLInputElement,
    SVGElement,
    HTMLElement,
    MathMLElement,
    Text,
    Comment,
    CSSOM: cssom,
    CSSMediaRule: cssom.CSSMediaRule,
    CSSStyleRule: cssom.CSSStyleRule,
    isSkruvSSR: true,
    setTimeout: setTimeout,
    addEventListener: () => {},
  }
}

// HTML rendering utils

/** @param {string} s */
const escapeHtml = (s) => {
  return s.replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

// From https://stackoverflow.com/a/9756789
/**
 * @param {string} s
 */
const quoteattr = (s) => {
  return s
    .replace(/&/g, "&amp;") /* This MUST be the 1st replacement. */
    .replace(/'/g, "&apos;") /* The 4 other predefined entities, required. */
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\r\n/g, "&#13;")
    .replace(/[\r\n]/g, "&#13;")
}

const htmlAttr = (/** @type {[string, string]} */ [name, value]) =>
  `${quoteattr(name)}="${quoteattr(value)}"`

/**
 * @param {HTMLElement} vDom
 * @param {{ [key: string]: string; }} headers
 * @returns {string}
 */
const htmlTag = (vDom, headers) => {
  if (
    [
      "area",
      "base",
      "br",
      "col",
      "embed",
      "hr",
      "img",
      "input",
      "link",
      "meta",
      "param",
      "source",
      "track",
      "wbr",
    ].includes(vDom.nodeName.toLowerCase())
  ) {
    return `<${quoteattr(vDom.nodeName.toLowerCase())}${
      !Object.entries(vDom.attributes).length
        ? ""
        : ` ${Object.entries(vDom.attributes).map(htmlAttr).join(" ")}`
    }/>`
  }
  return `<${quoteattr(vDom.nodeName)}${
    !Object.entries(vDom.attributes).length
      ? ""
      : ` ${Object.entries(vDom.attributes).map(htmlAttr).join(" ")}`
  }>${vDom.childNodes
    .map((e) => toHTML(e, vDom.nodeName, headers))
    .join("")}</${quoteattr(vDom.nodeName)}>`
}

/**
 * @param {HTMLElement} vDom
 * @param {string} context
 * @param {{ [key: string]: string; }} headers
 * @returns {string}
 */
export const toHTML = (vDom, context, headers) => {
  if (vDom.nodeName === "svg") {
    vDom.setAttribute("xmlns", svgNS)
  }
  if (vDom.nodeName === "math") {
    vDom.setAttribute("xmlns", mathmlNS)
  }
  if (vDom.nodeName === "feed") {
    vDom.setAttribute("xmlns", atomNS)
  }
  if (vDom.nodeName === "urlset" || vDom.nodeName === "sitemapindex") {
    vDom.setAttribute("xmlns", sitemapNS)
  }

  // If this is the root add a content-type header and the html/xml preamble
  if (context === "" || context === "skruvtext") {
    if (vDom.nodeName === "html") {
      headers["content-type"] = "text/html; charset=utf-8"
      return `<!DOCTYPE html>${toHTML(vDom, "root", headers)}`
    }
    if (vDom.nodeName === "svg") {
      headers["content-type"] = "image/svg+xml; charset=utf-8"
      return `<?xml version="1.0" encoding="UTF-8"?>${toHTML(vDom, "root", headers)}`
    }
    if (vDom.nodeName === "math") {
      headers["content-type"] = "application/mathml+xml; charset=utf-8"
      return `<?xml version="1.0" encoding="UTF-8"?>${toHTML(vDom, "root", headers)}`
    }
    if (vDom.nodeName === "feed") {
      headers["content-type"] = "application/atom+xml; charset=utf-8"
      return `<?xml version="1.0" encoding="UTF-8"?>${toHTML(vDom, "root", headers)}`
    }
    if (vDom.nodeName === "urlset" || vDom.nodeName === "sitemapindex") {
      headers["content-type"] = "application/xml; charset=utf-8"
      return `<?xml version="1.0" encoding="UTF-8"?>${toHTML(vDom, "root", headers)}`
    }
  }
  if (vDom.nodeName.toLowerCase() === "#text" && context === "script") {
    return vDom.data.replace(/<\/script>/g, "<\\/script>")
  } else if (vDom.nodeName.toLowerCase() === "#text" && context === "style") {
    return vDom.data.replace(/<\/style>/g, "<\\/style>")
  } else if (vDom.nodeName.toLowerCase() === "#text") {
    return escapeHtml(vDom.data)
  } else if (vDom.nodeName.toLowerCase() === "skruvcomment") {
    return `<!--${escapeHtml(
      vDom.childNodes
        .map((e) => toHTML(e, vDom.nodeName.toLowerCase(), headers))
        .join(""),
    )}-->`
  } else if (vDom.nodeName.toLowerCase() === "skruvtext") {
    return vDom.childNodes
      .map((e) => toHTML(e, vDom.nodeName.toLowerCase(), headers))
      .join("")
  } else if (vDom.nodeName.toLowerCase() === "skruvheader") {
    headers[vDom.attributes.name] = vDom.attributes?.value
    return vDom.childNodes
      .map((e) => toHTML(e, vDom.nodeName.toLowerCase(), headers))
      .join("")
  } else {
    return htmlTag(vDom, headers)
  }
}

/**
 * @param {HTMLElement} vDom
 * @returns {string}
 */
export const toText = (vDom) => {
  if (vDom.nodeName.toLowerCase() === "#text") {
    return vDom.data
  } else {
    return vDom.childNodes.map((e) => toText(e)).join("")
  }
}
