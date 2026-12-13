const htmlNS = "http://www.w3.org/1999/xhtml"
const svgNS = "http://www.w3.org/2000/svg"
const atomNS = "http://www.w3.org/2005/Atom"
const sitemapNS = "https://www.sitemaps.org/schemas/sitemap/0.9"
/**
 * skruvKey object -> the DOM node rendered for it.
 * @type {WeakMap<object, ChildNode>}
 */
const keyed = new WeakMap()
/**
 * The DOM node rendered for a skruvKey (undefined = unkeyed). Keys must be
 * objects/arrays; anything else gets an explanatory error instead of the
 * engine's opaque weak-map message.
 * @param {unknown} key
 * @returns {ChildNode|undefined}
 */
const getKey = (key) => {
  if (key == null) {
    return undefined
  }
  if (typeof key !== "object") {
    throw new TypeError(
      `skruvKey must be an object or array, got ${typeof key}: ${`${key}`}`,
    )
  }
  return keyed.get(key)
}
/**
 * DOM node -> the skruvKey it was last rendered with.
 * @type {WeakMap<Node, object>}
 */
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
 * Element name -> `[localName, namespace]` for the elements that switch
 * namespace. Names that exist in several namespaces are prefixed (see README):
 * `svgA` `svgScript` `svgStyle` `svgTitle` `atomTitle` `atomLink`
 * `atomSummary` `atomSource`.
 * @type {Map<string, [string, string]>}
 */
const namespaced = new Map([
  ["svg", ["svg", svgNS]],
  ["math", ["math", "http://www.w3.org/1998/Math/MathML"]],
  ["feed", ["feed", atomNS]],
  ["urlset", ["urlset", sitemapNS]],
  ["sitemapindex", ["sitemapindex", sitemapNS]],
  ["svgA", ["a", svgNS]],
  ["svgScript", ["script", svgNS]],
  ["svgStyle", ["style", svgNS]],
  ["svgTitle", ["title", svgNS]],
  ["atomTitle", ["title", atomNS]],
  ["atomLink", ["link", atomNS]],
  ["atomSummary", ["summary", atomNS]],
  ["atomSource", ["source", atomNS]],
])
/**
 * Builds the liveness check behind a node's `r` callback: is `node`, rendered
 * into `parent`, still part of the page?
 *
 * Inside a live document that means "still connected". Checking only the
 * direct parent cannot see an ancestor being removed: the detached subtree is
 * still internally consistent, so its async components would keep re-rendering
 * into it forever. Where that does not apply (a container that is not in a
 * document) the direct-parent check stays.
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
 * Attributes where the text "false" is a real value ("true"/"false" keyword
 * attributes), so `false` is written as "false" instead of removing them, like
 * aria-* and data-*. Every other attribute is removed for false and null.
 */
const falseValueAttributes = new Set(
  "contenteditable draggable preserveAlpha spellcheck writingsuggestions".split(
    " ",
  ),
)
/**
 * Attributes that only hold a control's initial state: the live state is the
 * DOM property, so they are also set as properties, and an unchanged value
 * still resets a property the user changed.
 */
const liveProperties = new Set(["checked", "selected", "value", "muted"])
/**
 * Whether live property `key` of `el` already shows `value`. A number is
 * compared as a number: while the user types into a field bound to a number
 * (`valueAsNumber`), the text ("1.0", "1.50") can differ from the number's
 * text, and writing the number back would remove what they typed. An empty
 * field (or a number input holding a partial number) is NaN.
 * @param {Element} el
 * @param {string} key
 * @param {unknown} value
 */
const liveMatches = (el, key, value) => {
  const live = Reflect.get(el, key)
  if (key !== "value") {
    return `${live}` === `${!!value}`
  }
  if (typeof value === "number") {
    const n = live === "" ? Number.NaN : Number(live)
    return n === value || (Number.isNaN(n) && Number.isNaN(value))
  }
  return `${live}` === `${value}`
}
/**
 * Whether `false` is written as the text "false" for attribute `key`.
 * @param {string} key
 */
const keepsFalse = (key) =>
  key.startsWith("aria-") ||
  key.startsWith("data-") ||
  falseValueAttributes.has(key)
/**
 * vnode -> the element it renders into now. A vnode can move to a new element
 * (e.g. when a sibling takes its old slot), so it is released only for that
 * element, not for one it used to render into.
 * @type {WeakMap<object, Node>}
 */
const rendersInto = new WeakMap()
/**
 * Syncified vnode -> the parent node its `r` re-renders under (the parent of
 * the element in rendersInto).
 * @type {WeakMap<object, ParentNode>}
 */
const renderedUnder = new WeakMap()
/**
 * Element -> its skruvOnRemove hook.
 * @type {WeakMap<Node, (element: Element) => void>}
 */
const removeHooks = new WeakMap()
/**
 * Nodes skruv removed during the current render. A removed node may still be
 * put back in the same render (a keyed node that moves), so they are torn
 * down only when the outermost render call ends, if they are still detached.
 * @type {Set<ChildNode>}
 */
let removed = new Set()
/** How many render calls are running (render recurses). */
let depth = 0
/**
 * The element a vnode's own re-render (its `r`, called by syncify when an
 * async child yields) is rendering into: skruvRenderOnce does not skip that
 * render, only renders that come down from a parent.
 * @type {ChildNode | null}
 */
let ownRender = null
/**
 * Set by a vnode's `r` just before it calls render: the render it starts is a
 * re-render after an async child yielded, which may skip unchanged siblings.
 */
let fromYield = false
/**
 * Whether the outermost running render call came from a vnode's `r`.
 */
let yieldPass = false
/** Whether the warning about a `style` object was shown (once per page). */
let warnedStyle = false
/**
 * A syncified vnode that render skipped never renders: release it and every
 * vnode below it that never rendered either, so syncify stops the async
 * sources started for them. Vnodes that rendered (render sets `alive`) are
 * live content shared with the page and are left as they are.
 * @param {any} value
 */
const discardUnrendered = (value) => {
  if (Array.isArray(value)) {
    value.forEach(discardUnrendered)
  } else if (value?.isSkruvDom === true && !value.alive) {
    value.released?.()
    discardUnrendered(value.c)
  }
}
/**
 * Tear down a removed node and its subtree: release the vnodes that rendered
 * into them (so syncify stops their async components at once) and run their
 * skruvOnRemove hooks.
 * @param {Node} node
 */
const tearDown = (node) => {
  const owner = /** @type {{ released?: () => void } | undefined} */ (
    owners.get(node)
  )
  if (owner && rendersInto.get(owner) === node) {
    owner.released?.()
  }
  const hook = removeHooks.get(node)
  if (hook) {
    queueMicrotask(() => hook(/** @type {Element} */ (node)))
  }
  for (const child of node.childNodes ?? []) {
    tearDown(child)
  }
}
/**
 * @param {ParentNode} parent
 * @param {ChildNode} node
 */
const removeNode = (parent, node) => {
  removed.add(node)
  parent.removeChild(node)
}
/**
 * Event listeners are stored as plain attribute values; any function is one.
 * @param {unknown} v
 * @returns {v is EventListener}
 */
const isListener = (v) => typeof v === "function"
/**
 * The error for a child render cannot draw: usually an async component,
 * promise or generator given to render without syncify.
 * @param {unknown} value
 * @param {ParentNode} parentNode
 */
const notRenderable = (value, parentNode) =>
  new TypeError(
    `cannot render ${typeof value === "function" ? `function ${value.name}`.trim() : Object.prototype.toString.call(value)} in ${parentNode.nodeName.toLowerCase()}: syncify the tree first`,
  )
/**
 * The current value may be a vnode, a string/number text node, or a boolean
 * (or null/undefined), which renders nothing.
 * @param {unknown} current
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
  if (!depth) {
    yieldPass = fromYield
  }
  fromYield = false
  depth++
  try {
    renderNode(current, currentNode, parentNode, ns, forceFull)
  } finally {
    if (!--depth) {
      yieldPass = false
      const nodes = removed
      removed = new Set()
      for (const node of nodes) {
        if (!node.parentNode) {
          tearDown(node)
        }
      }
    }
  }
}

/**
 * render's body; see render.
 * @param {unknown} current
 * @param {ChildNode | null} currentNode
 * @param {ParentNode | null | undefined} parentNode
 * @param {string} ns
 * @param {boolean} forceFull
 */
const renderNode = (current, currentNode, parentNode, ns, forceFull) => {
  if (!parentNode) {
    throw new Error("No parent to render to")
  }
  const own = ownRender === currentNode
  ownRender = null
  // Booleans, null and undefined render nothing; 0 and "" are text
  if (current == null || typeof current === "boolean") {
    if (currentNode) {
      removeNode(parentNode, currentNode)
    }
    return
  }
  const txtNode = typeof current === "string" || typeof current === "number"
  // Anything that is not text is a vnode. Typed by what render reads: the
  // element types in utilityTypes.ts are too deep to instantiate here.
  const vnode =
    /** @type {{ t: string, c: unknown[], r?: () => boolean, alive?: () => boolean, isSkruvDom?: boolean }} */ (
      current
    )
  if (!txtNode && vnode.isSkruvDom !== true) {
    throw notRenderable(current, parentNode)
  }
  if (
    !globalThis?.isSkruvSSR &&
    vnode.t?.toLowerCase() === "skruvtext" &&
    vnode.c?.[0]
  ) {
    const rendered = stillRendered(currentNode, parentNode)
    vnode.r = () => {
      if (!currentNode || !rendered()) {
        return false
      }
      render(vnode, currentNode, parentNode, ns)
      return true
    }
    render(vnode.c[0], currentNode)
    return
  }
  // For prefixed names (svgA, atomTitle, …) the tag is the local name
  const [tag, tagNS] = namespaced.get(vnode.t) ?? [vnode.t]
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
      ns = tagNS ?? ns
      // Keyed by (namespace, tag): the same local name is a different element across namespaces (a, script, style, …)
      const cachedNode =
        domCache[`${ns}:${vnode.t}`] || document.createElementNS(ns, tag)
      domCache[`${ns}:${vnode.t}`] = cachedNode
      // A shallow clone of an Element is an Element (lib.dom types it as Node)
      currentNode = /** @type {Element} */ (cachedNode.cloneNode(false))
    }
    if (_currentNode) {
      removed.add(_currentNode)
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
  // The vnode that rendered into el last time; undefined the first time skruv
  // renders into el (created here, or taken over from existing HTML)
  const previousOwner = owners.get(el)
  // skruvRenderOnce: after the first render into el, a parent's render leaves
  // el, its attributes and its children as they are. The vnode that rendered
  // it stays the owner, so its own async children keep updating it; the new
  // vnode is never rendered
  // (its attributes are its first child, as elementFactory puts them; a
  // child vnode or text there has no skruvRenderOnce)
  const attrs = /** @type {any} */ (vnode.c[0])
  if (attrs?.skruvRenderOnce === true) {
    // Without a key, elements are matched by position, and a skipped element
    // could be showing another item's content
    if (!attrs.skruvKey) {
      throw new TypeError(
        `skruvRenderOnce needs a skruvKey (an object or array) on <${vnode.t}>`,
      )
    }
    // Skipped only for the key it was rendered with (a parent's keyed diff
    // already gives another key a new element, but a render into this
    // element directly does not)
    if (previousOwner && !own && oldKeys.get(el) === attrs.skruvKey) {
      if (previousOwner !== vnode) {
        discardUnrendered(vnode)
      }
      return
    }
  }
  // A syncified vnode that a parent renders again into the element it last
  // rendered into, under the same parent, is up to date: syncify changes a
  // vnode only by writing a new result into it, and then calls that vnode's
  // own `r`, which re-renders it. So when an async child yields and its
  // parent re-renders, siblings that did not change are not diffed again. A
  // render that does not come from a yield (e.g. render(dom) from the top)
  // still diffs everything.
  if (
    vnode.r &&
    yieldPass &&
    !own &&
    previousOwner === vnode &&
    rendersInto.get(vnode) === el &&
    renderedUnder.get(vnode) === parentNode
  ) {
    return
  }
  owners.set(el, vnode)
  rendersInto.set(vnode, el)
  if (
    previousOwner &&
    previousOwner !== vnode &&
    rendersInto.get(previousOwner) === el
  ) {
    // The old vnode no longer renders anything: its async children can stop
    const old = /** @type {{ released?: () => void }} */ (previousOwner)
    old.released?.()
  }
  if (vnode.r) {
    renderedUnder.set(vnode, parentNode)
    const rendered = stillRendered(el, parentNode)
    vnode.r = () => {
      if (owners.get(el) !== vnode || !rendered()) {
        return false
      }
      ownRender = el
      fromYield = true
      render(vnode, el, parentNode, ns)
      return true
    }
    // Whether r would still render, without rendering: lets syncify drop
    // places that a newer vnode has taken over before their source yields again
    vnode.alive = () => owners.get(el) === vnode && rendered()
  }
  // This needs to come after the .r callback is registered since it should apply to child nodes, not the current node.
  if (vnode.t === "foreignObject") {
    ns = htmlNS
  }
  // Children are vnodes, text or booleans; on the latter these are undefined
  let children =
    /** @type {{ t?: string, c?: unknown[], isSkruvDom?: boolean }[]} */ (
      vnode.c.flat(Infinity)
    )
  if (!globalThis?.isSkruvSSR) {
    children = children.filter((c) => !c?.t?.startsWith("skruv"))
  }
  /** @type {Record<string, unknown>} */
  let attributes = {}
  let oldAttributes = attributesMap.get(el)
  // Plain objects first are the attributes: their prototype is some realm's
  // Object.prototype (one whose own prototype is null), so an object made in
  // another realm (an iframe, or JSON fetched during SSR) counts too
  // (text and booleans have prototypes whose own prototype is not null).
  // Several are merged, later ones winning: an async child can then add
  // attributes (li({ skruvKey }, follow(todo, t => [{ class }, …])))
  let count = 0
  for (const child of children) {
    const proto = child && Object.getPrototypeOf(child)
    if (!proto || Object.getPrototypeOf(proto) || child.isSkruvDom) {
      break
    }
    count++
  }
  if (count) {
    attributes = /** @type {Record<string, unknown>} */ (
      count === 1 ? children[0] : Object.assign({}, ...children.slice(0, count))
    )
    children = children.slice(count)
    if (!oldAttributes) {
      oldAttributes = {}
      attributesMap.set(el, oldAttributes)
    }
    for (const [key, value] of Object.entries(attributes)) {
      // Only strings and numbers are compared as text (1 and "1" write the
      // same attribute). Everything else is compared by identity: functions,
      // because a source-string diff cannot see captured values and would
      // keep stale closures; objects and arrays (props of custom elements),
      // because every object turns into "[object Object]"; null, undefined
      // and booleans, because they can remove the attribute, so "null" → null
      // or "false" → false is a change
      const old = oldAttributes[key]
      const same = [value, old].every(
        (v) => typeof v === "string" || typeof v === "number",
      )
        ? `${old}` === `${value}`
        : old === value
      if (same) {
        // The user can change a control's live state (type, tick, pick)
        // without a render. The tree wins: an unchanged value still resets
        // it, so `value: ""` clears an input after submit even when the last
        // render also had "". Only a property that differs is written, so a
        // value kept in sync (oninput) does not move the caret. null and
        // undefined are skipped, as they set nothing on a first render
        if (
          value != null &&
          liveProperties.has(key) &&
          key in el &&
          !liveMatches(el, key, value)
        ) {
          Reflect.set(el, key, value)
        }
        continue
      }
      if (key === "skruvAfterCreate") {
        // Once per element: only the first time skruv renders into it (a new
        // element, or one taken over from server-rendered HTML), not when a
        // re-render passes a new function. Runs after the attributes and
        // children are processed.
        if (!previousOwner) {
          setTimeout(() => /** @type {(el: Element) => void} */ (value)(el), 0)
        }
        oldAttributes[key] = value
        continue
      }
      if (key === "skruvOnRemove") {
        if (typeof value === "function") {
          removeHooks.set(el, /** @type {(element: Element) => void} */ (value))
        } else {
          removeHooks.delete(el)
        }
        oldAttributes[key] = value
        continue
      }
      if (key.startsWith("skruv")) {
        continue
      }
      if (key[0] === "o" && key[1] === "n") {
        const evt = key.slice(2)
        // Any on* key is a listener (a function, or an object with
        // handleEvent), so a text value (`only: "yes"`) would be dropped on
        // the server and make addEventListener throw an opaque error in the
        // browser. Say why instead, in both places.
        if (value && typeof value !== "function" && typeof value !== "object") {
          throw new TypeError(
            `${key} needs a function, got ${typeof value}: keys starting with "on" are event listeners`,
          )
        }
        // Rebind on any change: remove the old listener, add the new one
        if (oldAttributes[key] !== value) {
          const oldVal = oldAttributes[key]
          if (isListener(oldVal)) {
            el.removeEventListener(evt, oldVal)
          }
          if (value) {
            el.addEventListener(
              evt,
              /** @type {EventListenerOrEventListenerObject} */ (value),
            )
          }
        }
        oldAttributes[key] = value
        continue
      }
      if (
        el.nodeName.includes("-") || // Support complex data passing for custom elements
        (liveProperties.has(key) &&
          !(value != null && key in el && liveMatches(el, key, value)))
      ) {
        // These attributes only hold the default; the live state is the property
        // (defaultChecked/checked, …). Custom elements get every value as a property.
        // A property that already shows the value is left alone (a number
        // field holding "1.50" for 1.5 keeps the text)
        Reflect.set(el, key, value)
      }
      // null, undefined and false render nothing, as they do for children,
      // except false where "false" is a real value (aria-*, data-*, …)
      const isBoolean = booleanAttributes.has(key)
      if (
        value == null ||
        (value === false && !keepsFalse(key)) ||
        // A function (a custom element's callback prop) is a property only
        typeof value === "function"
      ) {
        el.removeAttribute(key)
      } else {
        // style takes CSS text; an object is written as "[object Object]"
        if (key === "style" && typeof value === "object" && !warnedStyle) {
          warnedStyle = true
          console.warn(`style needs CSS text, not an object: ${value}`)
        }
        el.setAttribute(key, isBoolean ? "" : `${value}`)
      }
      oldAttributes[key] = value
    }
  }
  const newKeys = new Set(Object.keys(attributes))
  for (const key of el.getAttributeNames()) {
    if (!newKeys.has(key)) {
      el.removeAttribute(key)
    }
  }
  // Keys omitted from the new attributes: detach listeners and clear the record so a later re-add is re-applied, not skipped as "unchanged"
  if (oldAttributes) {
    for (const key of Object.keys(oldAttributes)) {
      if (newKeys.has(key)) {
        continue
      }
      const oldVal = oldAttributes[key]
      if (key === "skruvOnRemove") {
        removeHooks.delete(el)
      }
      if (key[0] === "o" && key[1] === "n" && isListener(oldVal)) {
        el.removeEventListener(key.slice(2), oldVal)
      }
      oldAttributes[key] = undefined
    }
  }
  // Registered before the children, so every path below keeps it (an element
  // with no children returns early)
  const key = attributes.skruvKey
  if (key) {
    getKey(key) // throws for primitive keys, so key is an object below
    keyed.set(key, el)
    oldKeys.set(el, key)
  }
  // Another library owns the children: skruv manages only the attributes
  if (attributes.skruvExternalChildren) {
    return
  }
  if (!children.length && el.childNodes.length) {
    if (attributes.skruvWaitForNotEmpty) {
      return
    }
    for (const child of el.childNodes) {
      removed.add(child)
    }
    el.replaceChildren()
    return
  }
  /** The keys of the new children, built when a keyed node is first met */
  /** @type {Set<unknown> | undefined} */
  let childKeys
  /**
   * Whether a keyed node's key is among the new children (so it stays).
   * @param {ChildNode} node
   */
  const stays = (node) => {
    childKeys ??= new Set(
      children.map(
        (c) =>
          /** @type {Record<string, unknown> | undefined} */ (c?.c?.[0])
            ?.skruvKey,
      ),
    )
    return childKeys.has(oldKeys.get(node))
  }
  for (let i = 0; i < children.length; i++) {
    let forceFull = false
    const child = children[i]
    // c[0] is the attributes object (if the child has any)
    const attrs = /** @type {Record<string, unknown> | undefined} */ (
      child?.c?.[0]
    )
    const keyedNode = getKey(attrs?.skruvKey)
    if (attrs && keyedNode) {
      // Keyed nodes whose key is gone are removed first, so the nodes after
      // them that stay move up without being taken out of the page
      for (
        let node = el.childNodes[i];
        node !== keyedNode && node && oldKeys.has(node) && !stays(node);
        node = el.childNodes[i]
      ) {
        removeNode(el, node)
      }
      if (keyedNode !== el.childNodes[i]) {
        if (keyedNode === el.childNodes[i + 1]) {
          removeNode(el, /** @type {ChildNode} */ (el.childNodes[i]))
        } else if (
          el.childNodes[i] &&
          getKey(
            /** @type {Record<string, unknown> | undefined} */ (
              children[i + 1]?.c?.[0]
            )?.skruvKey,
          ) === el.childNodes[i]
        ) {
          el.insertBefore(keyedNode, el.childNodes[i])
        } else if (el.childNodes[i]) {
          removed.add(el.childNodes[i])
          el.replaceChild(keyedNode, el.childNodes[i])
        } else {
          el.appendChild(keyedNode)
        }
      }
      // The node now belongs to another key: render a new one. Otherwise
      // the keyed node is reused and, like any node, diffed against the new
      // vnode: a key decides which node is reused, never whether its
      // contents are up to date
      forceFull = attrs.skruvKey !== oldKeys.get(el.childNodes[i])
    } else {
      // A new or unkeyed child never takes over a keyed node. One whose key
      // is gone is replaced; one that stays (its key comes later, e.g. an
      // item was inserted before it) gets the new node in front of it, so
      // it is not taken out of the page (which loses focus, restarts
      // iframes, …)
      const current = el.childNodes[i]
      if (current && oldKeys.has(current)) {
        if (stays(current)) {
          el.insertBefore(document.createTextNode(""), current)
        }
        forceFull = true
      }
    }
    render(child, el.childNodes[i] ?? null, el, ns, forceFull)
  }
  // Nodes left over are removed last, once every keyed node that stays is in
  // place, so none of those is taken out of the page on the way
  for (let i = el.childNodes.length - 1; i >= children.length; i--) {
    removeNode(el, /** @type {ChildNode} */ (el.childNodes[i]))
  }
}

export const elementFactory = new Proxy(
  /** @type {import("./utilityTypes.js").ElementMap} */ ({}),
  {
    get: (_, t) => {
      /** @param {unknown[]} c */
      return (...c) => ({ isSkruvDom: true, t, c })
    },
  },
)
