const htmlNS = "http://www.w3.org/1999/xhtml"
/** @type {import("./utilityTypes.js").keyedMap} */
const keyed = new WeakMap()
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
 * @returns {object|undefined}
 */
const getKey = (key) => {
  if (key === undefined) {
    return undefined
  }
  // assertKey guarantees an object, but the map also accepts elements
  return keyed.get(/** @type {object} */ (assertKey(key)))
}
/** @type {import("./utilityTypes.js").oldKeysMap} */
const oldKeys = new WeakMap()
/** @type {import("./utilityTypes.js").attributesMap} */
const attributesMap = new WeakMap()
/** @type {import("./utilityTypes.js").domCacheObj} */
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
 * @param {any} node
 * @param {any} parent
 * @returns {() => boolean}
 */
const stillRendered = (node, parent) =>
  node?.isConnected === true
    ? () => node.isConnected
    : () => parent.contains(node)
/**
 * The current value may be a vnode, a string/number text node, or a boolean.
 * It is handled dynamically (its `t`, `c`, `r` properties are read at
 * runtime), so it is typed as `any` rather than the `Vnode` union, which
 * would make the type of `current.c` too deep to instantiate.
 * @param {any} current
 * @param {import("./utilityTypes.js").AnyRealElement} currentNode
 * @param {ParentNode?} parentNode
 * @param {string} ns
 */
export const render = (
  current,
  // @ts-expect-error: the document element is a DOM element, not a minidom element
  currentNode = globalThis.document.documentElement,
  // @ts-expect-error: same
  parentNode = currentNode.parentNode,
  ns = htmlNS,
  forceFull = false,
) => {
  if (!parentNode) {
    throw new Error("No parent to render to")
  }
  if (typeof current === "boolean" || !current) {
    if (currentNode) {
      // @ts-expect-error: minidom elements are not DOM Nodes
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
      // @ts-expect-error: text nodes are not elements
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
      // @ts-expect-error: the nodes are actually elements, since the domCache only contains elements
      currentNode = cachedNode.cloneNode(false)
    }
    if (_currentNode) {
      // @ts-expect-error: minidom elements are not DOM Nodes
      parentNode.replaceChild(currentNode, _currentNode)
    } else {
      // @ts-expect-error: minidom elements are not DOM Nodes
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
  if (current.r) {
    const rendered = stillRendered(currentNode, parentNode)
    current.r = () => {
      if (!currentNode || !rendered()) {
        return false
      }
      render(current, currentNode, parentNode, ns)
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
  let oldAttributes = attributesMap.get(currentNode)
  if (children[0]?.constructor === Object && !children[0]?.isSkruvDom) {
    attributes = children[0]
    children = children.slice(1)
    if (!oldAttributes) {
      oldAttributes = {}
      attributesMap.set(currentNode, oldAttributes)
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
        setTimeout(() => value(currentNode), 0)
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
          if (typeof oldVal === "function") {
            currentNode.removeEventListener(evt, oldVal)
          }
          if (value) {
            currentNode.addEventListener(evt, value)
          }
        }
        oldAttributes[key] = value
        continue
      }
      if (
        key === "checked" ||
        key === "selected" ||
        key === "value" ||
        currentNode.nodeName.includes("-") // Support complex data passing for custom elements
      ) {
        // setting the property directly for checked/selected/value or custom elements
        const anyCurrentNode = /** @type {any} */ (currentNode)
        anyCurrentNode[key] = value
      }
      if (value !== undefined) {
        currentNode.setAttribute(key, `${value}`)
      } else {
        currentNode.removeAttribute(key)
      }
      oldAttributes[key] = value
    }
  }
  /** @type {string[]} */
  const attrNames = currentNode.getAttributeNames()
  for (const key of attrNames.filter(
    (e) => !Object.keys(attributes).includes(e),
  )) {
    currentNode.removeAttribute(key)
  }
  // Keys omitted from the new attributes: detach listeners and clear the record so a later re-add is re-applied, not skipped as "unchanged"
  if (oldAttributes) {
    for (const key of Object.keys(oldAttributes)) {
      if (Object.keys(attributes).includes(key)) {
        continue
      }
      const oldVal = oldAttributes[key]
      if (key[0] === "o" && key[1] === "n" && typeof oldVal === "function") {
        currentNode.removeEventListener(key.slice(2), oldVal)
      }
      oldAttributes[key] = undefined
    }
  }
  if (!children.length && currentNode.childNodes.length) {
    if (attributes.skruvWaitForNotEmpty) {
      return
    }
    currentNode.replaceChildren()
    return
  }
  if (currentNode.childNodes.length > children.length) {
    for (let i = currentNode.childNodes.length - 1; i >= children.length; i--) {
      currentNode.removeChild(currentNode.childNodes[i])
    }
  }
  for (let i = 0; i < children.length; i++) {
    let forceFull = false
    /** @type {Element} */
    let keyedNode
    if (children[i]?.c) {
      // @ts-expect-error: the result is a minidom element at runtime, not a DOM Element
      keyedNode = getKey(children[i].c[0]?.skruvKey)
      if (keyedNode) {
        // @ts-expect-error: the child nodes are minidom elements, not DOM elements
        if (keyedNode !== currentNode.childNodes[i]) {
          // @ts-expect-error: the child nodes are minidom elements, not DOM elements
          if (keyedNode === currentNode.childNodes[i + 1]) {
            currentNode.removeChild(currentNode.childNodes[i])
          } else if (
            currentNode.childNodes[i] &&
            getKey(children[i + 1]?.c?.[0]?.skruvKey) ===
              currentNode.childNodes[i]
          ) {
            // @ts-expect-error: keyedNode is a DOM element, minidom expects minidom elements
            currentNode.insertBefore(keyedNode, currentNode.childNodes[i])
          } else if (currentNode.childNodes[i]) {
            // @ts-expect-error: keyedNode is a DOM element, minidom expects minidom elements
            currentNode.replaceChild(keyedNode, currentNode.childNodes[i])
          } else {
            // @ts-expect-error: keyedNode is a DOM element, minidom expects minidom elements
            currentNode.appendChild(keyedNode)
          }
        }
        // c[0] is the attributes object
        forceFull =
          children[i].c[0].skruvKey !== oldKeys.get(currentNode.childNodes[i])
        if (!forceFull) {
          const lastKeyCopy = keyed.get(currentNode.childNodes[i])
          if (lastKeyCopy) {
            let noChange = true
            // c[0] is the attributes object
            for (const k in children[i].c[0].skruvKey) {
              // c[0] is the attributes object
              if (
                children[i].c[0].skruvKey[k] !==
                /** @type {any} */ (lastKeyCopy)[k]
              ) {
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
        forceFull = keyed.has(currentNode.childNodes[i])
      }
    }
    render(
      children[i],
      currentNode.childNodes[i] || false,
      // @ts-expect-error: the child nodes are minidom elements, not DOM Nodes
      currentNode,
      ns,
      forceFull,
    )
  }
  if (attributes.skruvKey) {
    // assertKey guarantees an object, but the map also accepts elements
    keyed.set(
      /** @type {object} */ (assertKey(attributes.skruvKey)),
      currentNode,
    )
    oldKeys.set(currentNode, attributes.skruvKey)
    keyed.set(currentNode, { ...attributes.skruvKey })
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
