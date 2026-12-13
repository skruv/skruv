const htmlNS = "http://www.w3.org/1999/xhtml"
const svgNS = "http://www.w3.org/2000/svg"
const mathmlNS = "http://www.w3.org/1998/Math/MathML"
const atomNS = "http://www.w3.org/2005/Atom"
const sitemapNS = "https://www.sitemaps.org/schemas/sitemap/0.9"

/**
 * The root node of a document (the parent of its `<html>`) -> that document
 * object. The global document and each SSR render's document (getContext)
 * have their own, so replacing a root updates the right `documentElement`.
 * @type {WeakMap<object, { documentElement: unknown }>}
 */
const documents = new WeakMap()

// Minimal DOM for SSR output and for testing what skruv renders. It is not a
// browser emulation: events only exist so tests can call handlers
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
   * @param {string} nodeName
   * @returns {HTMLElement}
   */
  createElement: (nodeName) => new HTMLElement(nodeName),
  /**
   * @param {typeof htmlNS|typeof svgNS|typeof mathmlNS} ns
   * @param {string} nodeName
   * @returns {Element}
   */
  createElementNS: (ns, nodeName) => {
    const ElementClass = elementClasses.get(ns)
    if (!ElementClass) {
      throw new Error(`Unkown namespace: ${ns}`)
    }
    return new ElementClass(nodeName)
  },
  querySelector: () => null,
  querySelectorAll: () => [],
}

/**
 * An attribute name as the DOM stores it: on HTML elements, ASCII letters
 * are lowercased by setAttribute, getAttribute and removeAttribute, as in a
 * browser (`tabIndex` is `tabindex`). Other namespaces (SVG, MathML, …) keep
 * the case (`viewBox`).
 * @param {Element} element
 * @param {string | number} name
 */
const attributeName = (element, name) =>
  element instanceof HTMLElement
    ? `${name}`.replace(/[A-Z]/g, (c) => c.toLowerCase())
    : `${name}`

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
    // Live form state, set as properties like in a browser (unset until then)
    /** @type {string | undefined} */
    this.value = undefined
  }

  // checked/selected/muted coerce to booleans like in a browser
  // (`el.checked = "false"` is true, `undefined` is false). Until set, they
  // reflect the attribute (the default), as in a browser.
  /** @type {boolean | undefined} */
  #checked
  /** @type {boolean | undefined} */
  #selected
  /** @type {boolean | undefined} */
  #muted

  get checked() {
    return this.#checked ?? this.attributes.checked !== undefined
  }

  set checked(value) {
    this.#checked = Boolean(value)
  }

  get selected() {
    return this.#selected ?? this.attributes.selected !== undefined
  }

  set selected(value) {
    this.#selected = Boolean(value)
  }

  get muted() {
    return this.#muted ?? this.attributes.muted !== undefined
  }

  set muted(value) {
    this.#muted = Boolean(value)
  }

  /**
   * @param {Element} newNode
   * @param {Element} oldNode
   * @returns {Element} the replaced node, like the DOM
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
    // Replacing the document's root (e.g. a skruvText rendered as the whole
    // page) makes the new node its root
    const doc = documents.get(this)
    if (doc && doc.documentElement === oldNode) {
      doc.documentElement = newNode
    }
    return oldNode
  }

  /**
   * @template {Element} T
   * @param {T} node
   * @returns {T} the appended node, like the DOM
   */
  appendChild(node) {
    if (node.parentNode) {
      node.parentNode.childNodes.splice(
        node.parentNode.childNodes.indexOf(node),
        1,
      )
    }
    this.childNodes.push(node)
    node.parentNode = this
    return node
  }

  /**
   * @template {Element} T
   * @param {T} node
   * @returns {T} the removed node, like the DOM
   */
  removeChild(node) {
    node.parentNode = null
    this.childNodes.splice(this.childNodes.indexOf(node), 1)
    return node
  }

  /**
   * @template {Element} T
   * @param {T} newNode
   * @param {Element | null} oldNode
   * @returns {T} the inserted node, like the DOM
   */
  insertBefore(newNode, oldNode) {
    // Like the DOM: no reference node means at the end
    if (!oldNode) {
      return this.appendChild(newNode)
    }
    if (newNode.parentNode) {
      newNode.parentNode.childNodes.splice(
        newNode.parentNode.childNodes.indexOf(newNode),
        1,
      )
    }
    this.childNodes.splice(this.childNodes.indexOf(oldNode), 0, newNode)
    newNode.parentNode = this
    return newNode
  }

  replaceChildren() {
    for (const child of this.childNodes) {
      child.parentNode = null
    }
    this.childNodes = []
  }

  hasChildNodes() {
    return this.childNodes.length > 0
  }

  /** @param {...(Element | string)} nodes */
  append(...nodes) {
    for (const node of nodes) {
      this.appendChild(typeof node === "string" ? new Text(node) : node)
    }
  }

  /** @param {Element | string} node */
  replaceWith(node) {
    this.parentNode?.replaceChild(
      typeof node === "string" ? new Text(node) : node,
      this,
    )
  }

  remove() {
    this.parentNode?.removeChild(this)
  }

  /** @returns {Element | null} */
  get lastChild() {
    return this.childNodes.at(-1) ?? null
  }

  /** @returns {Element | null} */
  get lastElementChild() {
    return this.children.at(-1) ?? null
  }

  /**
   * The tag name; undefined for text and comment nodes, as in a browser.
   * @returns {string | undefined}
   */
  get localName() {
    return this instanceof Text || this instanceof Comment
      ? undefined
      : this.nodeName
  }

  /**
   * The text of text and comment nodes; null for elements, as in a browser.
   * @returns {string | null}
   */
  get nodeValue() {
    return this instanceof Text || this instanceof Comment ? this.data : null
  }

  /** @param {string | null} value */
  set nodeValue(value) {
    if (this instanceof Text || this instanceof Comment) {
      this.data = `${value}`
    }
  }

  /**
   * Reset form controls to their defaults: the attributes (checked, selected,
   * value) and, for a textarea, its text content.
   */
  reset() {
    if (this.nodeName !== "form") {
      return
    }
    /** @param {Element} node */
    const visit = (node) => {
      const type = node.attributes.type
      if (node.nodeName === "input") {
        if (type === "checkbox" || type === "radio") {
          // Boolean attribute: present means checked, whatever its value
          node.checked = node.attributes.checked !== undefined
        } else {
          node.value = node.attributes.value ?? ""
        }
      } else if (node.nodeName === "textarea") {
        node.value = toText(node)
      } else if (node.nodeName === "select") {
        const options = optionsOf(node)
        for (const option of options) {
          option.selected = option.attributes.selected !== undefined
        }
        // A single select with nothing selected selects its first option
        if (
          node.attributes.multiple === undefined &&
          options[0] &&
          !options.some((o) => o.selected)
        ) {
          options[0].selected = true
        }
      }
      node.childNodes?.forEach(visit)
    }
    this.childNodes?.forEach(visit)
  }

  /**
   * The attribute's value, or `null` if it is not set (like a browser).
   * @param {string | number} name
   */
  getAttribute(name) {
    const key = attributeName(this, name)
    return Object.hasOwn(this.attributes, key) ? this.attributes[key] : null
  }

  /** @param {string | number} name */
  removeAttribute(name) {
    delete this.attributes[attributeName(this, name)]
  }

  getAttributeNames() {
    return Object.keys(this.attributes)
  }

  /**
   * @param {string | number} name
   * @param {string} value
   */
  setAttribute(name, value) {
    // Like a browser, reject names that would end the attribute or the tag
    // when serialized (`x onclick=alert(1) y`): empty, or with ASCII
    // whitespace, NUL, "/", "=" or ">" (the DOM's valid attribute local name)
    if (!`${name}` || /[\t\n\f\r \0/=>]/.test(`${name}`)) {
      throw new DOMException(
        `Failed to execute 'setAttribute' on 'Element': '${name}' is not a valid attribute name.`,
        "InvalidCharacterError",
      )
    }
    this.attributes[attributeName(this, name)] = value
  }

  /**
   * @param {string | number} name
   * @param {Function} _value
   */
  removeEventListener(name, _value) {
    // Removes every listener of the type, on purpose: skruv adds at most one
    // per type and attribute, and minidom does not model other listeners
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

  /**
   * Call the listeners for `event.type` on this element and then on its
   * ancestors, with the event itself, so `type`, `detail` etc. are
   * available, and `target`/`currentTarget` are set. Propagation control
   * and listener options are not modelled (see README "minidom"). Plain
   * objects (`{ type: "click" }`) work too and get a no-op `preventDefault`.
   * @param {Event | { type: string }} event
   */
  dispatchEvent(event) {
    if (!Object.hasOwn(event, "target")) {
      Object.defineProperty(event, "target", {
        value: this,
        configurable: true,
      })
    }
    Object.defineProperty(event, "currentTarget", {
      value: this,
      configurable: true,
    })
    if (!("preventDefault" in event)) {
      Object.assign(event, { preventDefault: () => {} })
    }
    for (const listener of this.eventListeners[event.type] || []) {
      listener(event)
    }
    if (this.parentNode) {
      this.parentNode.dispatchEvent(event)
    }
  }

  /**
   * Inclusive, like the DOM: a node contains itself and its descendants.
   * @param {Element | null} node
   */
  contains(node) {
    for (let n = node; n; n = n.parentNode) {
      if (n === this) {
        return true
      }
    }
    return false
  }

  /** Whether the node is inside a document (its root is a minidom document node). */
  get isConnected() {
    /** @type {Element} */
    let root = this
    while (root.parentNode) {
      root = root.parentNode
    }
    return root.nodeName === "document"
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
      for (const child of this.childNodes) {
        child.parentNode = null
      }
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
/** Namespace -> the element class `createElementNS` creates for it. */
const elementClasses = new Map([
  [htmlNS, HTMLElement],
  [svgNS, SVGElement],
  [mathmlNS, MathMLElement],
  [atomNS, AtomElement],
  [sitemapNS, SitemapElement],
])
/** Root tags that switch namespace, so they get an `xmlns` attribute in the output. */
const rootNamespaces = new Map([
  ["svg", svgNS],
  ["math", mathmlNS],
  ["feed", atomNS],
  ["urlset", sitemapNS],
  ["sitemapindex", sitemapNS],
])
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
  /** @returns {DOMStringList} */
  get ancestorOrigins() {
    return {
      length: 0,
      item: () => null,
      contains: () => false,
      [Symbol.iterator]: () => /** @type {string[]} */ ([]).values(),
    }
  }

  /**
   * Navigates the location in place; relative URLs resolve against it.
   * @param {string|URL} url
   */
  assign(url) {
    this.href = new URL(url, this.href).href
  }

  reload() {}
  /** @param {string|URL} url */
  replace(url) {
    this.assign(url)
  }
}

// Global MiniDOM classes for use in instanceof
Object.assign(globalThis, {
  Location,
  Element,
  HTMLOptionElement,
  HTMLInputElement,
  SVGElement,
  HTMLElement,
  MathMLElement,
  Text,
  Comment,
})

/**
 * The options of a select, including those inside optgroups.
 * @param {Element} select
 * @returns {Element[]}
 */
const optionsOf = (select) =>
  select.children
    .flatMap((c) => (c.nodeName === "optgroup" ? c.children : [c]))
    .filter((c) => c.nodeName === "option")

/**
 * Disabled itself, or inside a disabled fieldset.
 * @param {Element} node
 */
const isDisabled = (node) => {
  for (let n = /** @type {Element?} */ (node); n; n = n.parentNode) {
    if (
      n.attributes.disabled !== undefined &&
      (n === node || n.nodeName === "fieldset")
    ) {
      return true
    }
  }
  return false
}

/**
 * The live `selected`/`checked` property (the attribute until it is set).
 * @param {Element} node
 * @param {"selected" | "checked"} key
 * @returns {boolean}
 */
const isOn = (node, key) => node[key]

// Minimal FormData that understands minidom form elements. It collects the
// named input/textarea/select descendants of a form like a browser does:
// - disabled controls (and those in a disabled fieldset) are skipped, as are
//   unchecked checkboxes/radios, button-type inputs and controls without a name
// - a checked checkbox/radio without a value submits "on"
// - a select submits every selected option, or its first option if nothing is
//   selected and it is not `multiple`
// Not supported: controls associated through the `form` attribute, the
// first-legend exception for disabled fieldsets, file inputs, the submitter
// button, `<output>` and form-associated custom elements.
// For non-minidom arguments it delegates to the native FormData (e.g.
// `new FormData()` or an iterable of pairs), so overwriting the global does
// not change behaviour for other use-cases.
const NativeFormData = globalThis.FormData
/**
 * @param {Element} form
 * @param {Map<string, FormDataEntryValue[]>} entries
 */
const collectFormFields = (form, entries) => {
  /** @param {Element} node */
  const visit = (node) => {
    const tag = node.nodeName
    const name = node.attributes.name
    const type = node.attributes.type
    if (
      (tag === "input" || tag === "textarea" || tag === "select") &&
      name &&
      !isDisabled(node)
    ) {
      /** @type {string[]} */
      let values = []
      if (tag === "select") {
        const options = optionsOf(node)
        const selected = options.filter(
          (o) => isOn(o, "selected") && o.attributes.disabled === undefined,
        )
        if (!selected.length && node.attributes.multiple === undefined) {
          selected.push(...options.slice(0, 1))
        }
        values = selected.map((o) => o.attributes.value ?? toText(o))
      } else if (tag === "textarea") {
        values = [node.value ?? toText(node)]
      } else if (type === "checkbox" || type === "radio") {
        values = isOn(node, "checked") ? [node.attributes.value ?? "on"] : []
      } else if (!["submit", "button", "reset", "image"].includes(type)) {
        values = [node.value ?? node.attributes.value ?? ""]
      }
      if (values.length) {
        entries.set(name, [...(entries.get(name) || []), ...values])
      }
    }
    node.childNodes?.forEach(visit)
  }
  form.childNodes?.forEach(visit)
}
const MiniFormData = class FormData {
  /** @param {Element | ConstructorParameters<typeof NativeFormData>[0]} [form] */
  constructor(form) {
    /** @type {Map<string, FormDataEntryValue[]>} */
    this._entries = new Map()
    if (form instanceof Element) {
      collectFormFields(form, this._entries)
    } else if (NativeFormData) {
      for (const [key, value] of new NativeFormData(form)) {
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
   * @param {FormDataEntryValue} value
   */
  append(name, value) {
    const values = this._entries.get(name) || []
    values.push(value)
    this._entries.set(name, values)
  }

  /**
   * @param {string} name
   * @param {FormDataEntryValue} value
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
Object.assign(globalThis, { FormData: MiniFormData })

export { MiniFormData as FormData }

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
  removeEventListener() {}
  close() {}
}
Object.assign(globalThis, { EventSource })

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
  documents.set(rootElement, document)
  Object.assign(globalThis, { document })
}
reset()

/**
 * The root element of the current minidom document. `globalThis.document` is
 * typed as the browser DOM; this returns the same element typed as a minidom
 * element, e.g. for passing to `toHTML`.
 * @returns {HTMLElement}
 */
export const getDocumentElement = () => {
  if (!document.documentElement) {
    throw new Error("minidom: the document has no root element")
  }
  return document.documentElement
}

export const getContext = () => {
  const _document = { ...document }
  const rootElement = new HTMLElement("document")
  const documentElement = new HTMLElement("html")
  documentElement.parentNode = rootElement
  rootElement.childNodes = [documentElement]
  _document.documentElement = documentElement
  documents.set(rootElement, _document)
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
    isSkruvSSR: true,
    setTimeout: setTimeout,
    addEventListener: () => {},
  }
}

// HTML rendering utils

/** @param {string} s */
const escapeHtml = (s) => {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}

/**
 * Comment text: entities are not decoded inside comments, so only `<` and
 * `>` are escaped (which also keeps `-->` from ending the comment early).
 * @param {string} s
 */
const escapeComment = (s) => {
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
  const xmlns = rootNamespaces.get(vDom.nodeName)
  if (xmlns) {
    vDom.setAttribute("xmlns", xmlns)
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
  // The parser ends a script or style at `</script` / `</style` in any case
  // and followed by anything (`>`, a space, `/`), so match the prefix
  // case-insensitively. `<\/` reads the same in JS strings, JSON and CSS.
  // In a script, `<!--` followed by `<script` also stops the next
  // `</script>` from closing it, so the rest of the page becomes script
  // text: write it as `\u003C!--`, which reads the same in JSON and JS
  // strings (outside a string, `<!--` is not valid module code anyway)
  if (vDom.nodeName.toLowerCase() === "#text" && context === "script") {
    return vDom.data
      .replace(/<\/(script)/gi, "<\\/$1")
      .replaceAll("<!--", "\\u003C!--")
  } else if (vDom.nodeName.toLowerCase() === "#text" && context === "style") {
    return vDom.data.replace(/<\/(style)/gi, "<\\/$1")
  } else if (
    vDom.nodeName.toLowerCase() === "#text" &&
    (context === "skruvtext" || context === "" || context === "skruvcomment")
  ) {
    // skruvText writes its text as it is, and a text node that is the whole
    // document (a skruvText rendered as the page root, e.g. a robots.txt) is
    // a plain-text response, not HTML. A comment's text is escaped by the
    // comment itself (escapeComment)
    return vDom.data
  } else if (vDom.nodeName.toLowerCase() === "#text") {
    return escapeHtml(vDom.data)
  } else if (vDom.nodeName.toLowerCase() === "skruvcomment") {
    return `<!--${escapeComment(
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
