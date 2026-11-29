const htmlNS = "http://www.w3.org/1999/xhtml"
/**
 * skruvKey object -> the DOM node rendered for it.
 * @type {WeakMap<object, ChildNode>}
 */
const keyed = new WeakMap()
/**
 * DOM node -> a shallow copy of the skruvKey it was last rendered with, used
 * to detect changes inside a key object that is mutated in place.
 * @type {WeakMap<Node, Record<string, unknown>>}
 */
const keyCopies = new WeakMap()
/**
 * Validate a skruvKey before it is used as a WeakMap key. Keys must be
 * objects/arrays (undefined = unkeyed, allowed); anything else gets an
 * explanatory error instead of the engine's opaque weak-map message.
 * @param {object|undefined} key
 * @returns {object|undefined}
 */
const assertKey = (key) => {
  if (key === undefined) {
    return undefined
  }
  if (typeof key !== "object") {
    throw new TypeError(
      `skruvKey must be an object or array, got ${typeof key}: ${`${key}`}`,
    )
  }
  return key
}
/**
 * Look up a skruvKey in the keyed map without ever calling WeakMap.get with
 * undefined (forbidden by the spec; only lenient engines tolerate it).
 * @param {object|undefined} key
 * @returns {ChildNode|undefined}
 */
const getKey = (key) => {
  const checked = assertKey(key)
  return checked === undefined ? undefined : keyed.get(checked)
}
/** @type {WeakMap<Node, object>} */
const oldKeys = new WeakMap()
/** @type {WeakMap<Node, Record<string, unknown>>} */
const attributesMap = new WeakMap()
/**
 * Element -> the vnode that last rendered into it. When a parent re-renders a
 * different vnode into the same element (same tag), the old vnode no longer
 * owns it, so its async children stop instead of re-rendering stale content.
 * @type {WeakMap<Node, object>}
 */
const owners = new WeakMap()
/** @type {Record<string, Element>} */
const domCache = {}
/**
 * Elements that exist in multiple namespaces are prefixed with their type
 * (see README): `svgA` `svgScript` `svgStyle` `svgTitle` `atomTitle`
 * `atomLink` `atomSummary` `atomSource`. Maps the prefixed name to
 * `[localName, namespace]`.
 * @type {{ [name: string]: [string, string?] }}
 */
const prefixed = {
  svgA: ["a", "http://www.w3.org/2000/svg"],
  svgScript: ["script", "http://www.w3.org/2000/svg"],
  svgStyle: ["style", "http://www.w3.org/2000/svg"],
  svgTitle: ["title", "http://www.w3.org/2000/svg"],
  atomTitle: ["title", "http://www.w3.org/2005/Atom"],
  atomLink: ["link", "http://www.w3.org/2005/Atom"],
  atomSummary: ["summary", "http://www.w3.org/2005/Atom"],
  atomSource: ["source", "http://www.w3.org/2005/Atom"],
}
/**
 * Builds the liveness check behind a node's `r` callback: is `node`, rendered
 * into `parent`, still part of the page?
 *
 * Inside a live document that means "still connected". Checking only the
 * direct parent cannot see an ancestor being removed: the detached subtree is
 * still internally consistent, so its async components would keep re-rendering
 * into it forever. Where that does not apply (a container that is not in a
 * document, minidom/SSR without `isConnected`) the direct-parent check stays.
 * @param {Node | null} node
 * @param {Node} parent
 * @returns {() => boolean}
 */
const stillRendered = (node, parent) =>
  node?.isConnected === true
    ? () => node.isConnected
    : () => parent.contains(node)
/**
 * Boolean attributes: present means on, whatever the value, so `true` is
 * written as `""` and `false` removes the attribute. The HTML standard's list
 * ("List of attributes", value "Boolean attribute"), plus credentialless,
 * disablepictureinpicture and disableremoteplayback from other specs and the
 * obsolete declare, noshade and nowrap. Keep in sync with utilityTypes.ts.
 */
const booleanAttributes = new Set(
  "allowfullscreen alpha async autofocus autoplay checked controls credentialless customelementregistry declare default defer disabled disablepictureinpicture disableremoteplayback formnovalidate headingreset inert ismap itemscope loop multiple muted nomodule noshade novalidate nowrap open playsinline readonly required reversed selected shadowrootclonable shadowrootcustomelementregistry shadowrootdelegatesfocus shadowrootserializable switch".split(
    " ",
  ),
)
/**
 * Event listeners are stored as plain attribute values; any function is one.
 * @param {unknown} v
 * @returns {v is EventListener}
 */
const isListener = (v) => typeof v === "function"
/**
 * The current value may be a vnode, a string/number text node, or a boolean.
 * It is handled dynamically (its `t`, `c`, `r` properties are read at
 * runtime), so it is typed as `any` rather than the `Vnode` union, which
 * would make the type of `current.c` too deep to instantiate.
 * @param {any} current
 * @param {ChildNode | null} [currentNode] The node to render into (replaced if it does not match)
 * @param {ParentNode | null} [parentNode]
 * @param {string} [ns]
 * @param {boolean} [forceFull]
 */
export const render = (
  current,
  currentNode = globalThis.document.documentElement,
  parentNode = currentNode?.parentNode,
  ns = htmlNS,
  forceFull = false,
) => {
  if (!parentNode) {
    throw new Error("No parent to render to")
  }
  // Booleans, null and undefined render nothing; 0 and "" are text
  if (current == null || typeof current === "boolean") {
    if (currentNode) {
      parentNode.removeChild(currentNode)
    }
    return
  }
  if (
    !globalThis?.isSkruvSSR &&
    current?.t?.toLowerCase() === "skruvtext" &&
    current?.c?.[0]
  ) {
    const rendered = stillRendered(currentNode, parentNode)
    current.r = () => {
      if (!currentNode || !rendered()) {
        return false
      }
      render(current, currentNode, parentNode, ns)
      return true
    }
    render(current?.c?.[0], currentNode)
    return
  }
  const txtNode = typeof current === "string" || typeof current === "number"
  // For prefixed names (svgA, atomTitle, …) the tag is the local name
  const tag = prefixed[current.t] ? prefixed[current.t][0] : current.t
  if (
    forceFull ||
    !currentNode ||
    (txtNode && currentNode.nodeName !== "#text") ||
    (!txtNode && currentNode.nodeName.toLowerCase() !== tag.toLowerCase())
  ) {
    const _currentNode = currentNode
    if (txtNode) {
      currentNode = document.createTextNode(`${current}`)
    } else {
      if (current.t === "svg") {
        ns = "http://www.w3.org/2000/svg"
      }
      if (current.t === "math") {
        ns = "http://www.w3.org/1998/Math/MathML"
      }
      if (current.t === "feed") {
        ns = "http://www.w3.org/2005/Atom"
      }
      if (current.t === "urlset" || current.t === "sitemapindex") {
        ns = "https://www.sitemaps.org/schemas/sitemap/0.9"
      }
      const prefixNs = prefixed[current.t]?.[1]
      if (prefixNs) {
        ns = prefixNs
      }
      // Keyed by (namespace, tag): the same local name is a different element across namespaces (a, script, style, …)
      const cachedNode =
        domCache[`${ns}:${current.t}`] || document.createElementNS(ns, tag)
      domCache[`${ns}:${current.t}`] = cachedNode
      // A shallow clone of an Element is an Element (lib.dom types it as Node)
      currentNode = /** @type {Element} */ (cachedNode.cloneNode(false))
    }
    if (_currentNode) {
      parentNode.replaceChild(currentNode, _currentNode)
    } else {
      parentNode.appendChild(currentNode)
    }
    if (txtNode) {
      return
    }
  }
  if (txtNode) {
    // biome-ignore lint: We do a loose comparison to allow for numbers
    if (currentNode.textContent != current) {
      currentNode.textContent = `${current}`
    }
    return
  }
  // Text vnodes returned above; for anything else currentNode now is (or was
  // just replaced by) an element matching the tag.
  const el = /** @type {Element} */ (currentNode)
  owners.set(el, current)
  if (current.r) {
    const rendered = stillRendered(el, parentNode)
    current.r = () => {
      if (owners.get(el) !== current || !rendered()) {
        return false
      }
      render(current, el, parentNode, ns)
      return true
    }
  }
  // This needs to come after the .r callback is registered since it should apply to child nodes, not the current node.
  if (current.t === "foreignObject") {
    ns = htmlNS
  }
  /** @type {any[]} */
  let children = current.c.flat(Infinity)
  if (!globalThis?.isSkruvSSR) {
    children = children.filter((c) => !c?.t?.startsWith("skruv"))
  }
  /** @type {any} */
  let attributes = {}
  let oldAttributes = attributesMap.get(el)
  if (children[0]?.constructor === Object && !children[0]?.isSkruvDom) {
    attributes = children[0]
    children = children.slice(1)
    if (!oldAttributes) {
      oldAttributes = {}
      attributesMap.set(el, oldAttributes)
    }
    for (const [key, value] of Object.entries(attributes)) {
      // Functions are compared by identity: a source-string diff cannot see captured values and would keep stale closures
      const same =
        typeof value === "function" || typeof oldAttributes[key] === "function"
          ? oldAttributes[key] === value
          : `${oldAttributes[key]}` === `${value}`
      if (same) {
        continue
      }
      if (key === "skruvAfterCreate") {
        // Run after we have processed all the attributes and children
        setTimeout(() => value(el), 0)
        oldAttributes[key] = value
        continue
      }
      if (key.startsWith("skruv")) {
        continue
      }
      if (key[0] === "o" && key[1] === "n") {
        const evt = key.slice(2)
        // Rebind on any change: remove the old listener, add the new one
        if (oldAttributes[key] !== value) {
          const oldVal = oldAttributes[key]
          if (isListener(oldVal)) {
            el.removeEventListener(evt, oldVal)
          }
          if (value) {
            el.addEventListener(evt, value)
          }
        }
        oldAttributes[key] = value
        continue
      }
      if (
        key === "checked" ||
        key === "selected" ||
        key === "value" ||
        key === "muted" ||
        el.nodeName.includes("-") // Support complex data passing for custom elements
      ) {
        // These attributes only hold the default; the live state is the property
        // (defaultChecked/checked, …). Custom elements get every value as a property.
        const anyEl = /** @type {any} */ (el)
        anyEl[key] = value
      }
      const isBoolean = booleanAttributes.has(key)
      if (value === undefined || (isBoolean && value === false)) {
        el.removeAttribute(key)
      } else {
        el.setAttribute(key, isBoolean ? "" : `${value}`)
      }
      oldAttributes[key] = value
    }
  }
  /** @type {string[]} */
  const attrNames = el.getAttributeNames()
  for (const key of attrNames.filter(
    (e) => !Object.keys(attributes).includes(e),
  )) {
    el.removeAttribute(key)
  }
  // Keys omitted from the new attributes: detach listeners and clear the record so a later re-add is re-applied, not skipped as "unchanged"
  if (oldAttributes) {
    for (const key of Object.keys(oldAttributes)) {
      if (Object.keys(attributes).includes(key)) {
        continue
      }
      const oldVal = oldAttributes[key]
      if (key[0] === "o" && key[1] === "n" && isListener(oldVal)) {
        el.removeEventListener(key.slice(2), oldVal)
      }
      oldAttributes[key] = undefined
    }
  }
  if (!children.length && el.childNodes.length) {
    if (attributes.skruvWaitForNotEmpty) {
      return
    }
    el.replaceChildren()
    return
  }
  if (el.childNodes.length > children.length) {
    for (let i = el.childNodes.length - 1; i >= children.length; i--) {
      el.removeChild(el.childNodes[i])
    }
  }
  for (let i = 0; i < children.length; i++) {
    let forceFull = false
    if (children[i]?.c) {
      const keyedNode = getKey(children[i].c[0]?.skruvKey)
      if (keyedNode) {
        if (keyedNode !== el.childNodes[i]) {
          if (keyedNode === el.childNodes[i + 1]) {
            el.removeChild(el.childNodes[i])
          } else if (
            el.childNodes[i] &&
            getKey(children[i + 1]?.c?.[0]?.skruvKey) === el.childNodes[i]
          ) {
            el.insertBefore(keyedNode, el.childNodes[i])
          } else if (el.childNodes[i]) {
            el.replaceChild(keyedNode, el.childNodes[i])
          } else {
            el.appendChild(keyedNode)
          }
        }
        // c[0] is the attributes object
        forceFull = children[i].c[0].skruvKey !== oldKeys.get(el.childNodes[i])
        if (!forceFull) {
          const lastKeyCopy = keyCopies.get(el.childNodes[i])
          if (lastKeyCopy) {
            let noChange = true
            // c[0] is the attributes object
            for (const k in children[i].c[0].skruvKey) {
              // c[0] is the attributes object
              if (children[i].c[0].skruvKey[k] !== lastKeyCopy[k]) {
                noChange = false
              }
            }
            // c[0] is the attributes object
            if (noChange && !children[i].c[0].skruvKeyForce) {
              continue
            }
          }
        }
      } else {
        forceFull = keyCopies.has(el.childNodes[i])
      }
    }
    render(children[i], el.childNodes[i] ?? null, el, ns, forceFull)
  }
  if (attributes.skruvKey) {
    keyed.set(/** @type {object} */ (assertKey(attributes.skruvKey)), el)
    oldKeys.set(el, attributes.skruvKey)
    keyCopies.set(el, { ...attributes.skruvKey })
  }
}

export const elementFactory = new Proxy(
  /** @type {import("./utilityTypes.js").ElementMap} */ ({}),
  {
    get: (_, t) => {
      /** @param {any[]} c */
      return (...c) => ({ isSkruvDom: true, t, c })
    },
  },
)
