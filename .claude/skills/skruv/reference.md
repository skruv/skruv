# skruv behaviour reference

Verified against the code and tests (`tests/state.test.js`,
`tests/state-semantics.test.js`, `tests/key*.test.js`, `tests/syncify*.test.js`).
The README covers the same ground for users; if they ever disagree, the tests
win. Fix whichever document is wrong.

## Elements

- `elementFactory` is a Proxy: **any** property name is an element factory.
  `const { div, "my-widget": myWidget } = elementFactory`.
- A factory call returns `{ isSkruvDom: true, t: tag, c: [attrs?, ...children] }`.
  The first child is treated as attributes when it is a plain object without
  `isSkruvDom`.
- Children can be strings/numbers (text), booleans/null (nothing), vnodes,
  arrays (flattened), or async sources when the tree goes through `syncify`.
- Some names exist in several namespaces, so they are prefixed: `svgA`,
  `svgScript`, `svgStyle`, `svgTitle`, `atomTitle`, `atomLink`,
  `atomSummary`, `atomSource`. `svg`, `math`, `feed`, `urlset` and
  `sitemapindex` switch the namespace for their subtree; `foreignObject`
  switches back to HTML.
- **Custom elements:** any tag containing `-`. Typed via `CustomElements` in
  `utilityTypes.ts`. They accept any attribute (known HTML attributes are
  still checked) and any HTML content, and count as flow/phrasing content. At
  runtime every non-`on*` attribute on them is set both as a **property** (for
  passing rich data) and as an attribute.
- **Events:** `on<name>` listens for `<name>`; built-in and custom events alike.
  Handlers are typed as `EventMap[name] & { currentTarget: Element }`. Custom
  event names must be declared by augmenting `SkruvCustomEventMap` in
  `skruv/utilityTypes` (see `tests/custom-events.types.ts`); undeclared names and
  typos are type errors.
- `skruvComment`, `skruvText` and `skruvHeader({ name, value })` are SSR
  helpers. They are serialized away on the server and pruned on the client.
  `skruvHeader` with `name: "status"` sets the HTTP status.

## render(tree, currentNode = document.documentElement, parentNode = currentNode.parentNode)

- The tree's root _is_ `currentNode`. It is patched in place when the tag
  matches, and replaced otherwise. A node without a parent throws
  `No parent to render to`.
- The default (full-document render) owns the whole document and removes
  anything not in the tree. Pass a container to embed skruv in a page it
  doesn't own.
- **Attributes** are diffed against the last render: values by string form,
  functions by identity.
  - `on*` values are listeners: the same function is kept, a different
    function is rebound, and a removed key detaches the listener.
  - `checked`, `selected` and `value` set the property _and_ the attribute.
    Omitting the key leaves the property alone. `value: undefined` gives the
    string `"undefined"`; pass `''` instead.
- **skruv attributes:**
  - `skruvKey` (an object or array; a primitive throws): matches and moves the
    same DOM node across renders. The node is skipped entirely when it has the
    same key object and unchanged key fields, so anything that can change must
    be a key field.
  - `skruvKeyForce: true` re-renders a skipped node anyway.
  - `skruvWaitForNotEmpty`: keep the old children until the new children are
    non-empty.
  - `skruvAfterCreate(el)`: called via `setTimeout` after the node is created.
  - `skruvFinished: false`: marks an async result as incomplete for hydration
    (loaders).

## state.js: createState / setState

- `createState(obj)` returns a Proxy. **Plain objects and plain arrays** are
  wrapped recursively. Everything else (Date, Map, Set, URL, class instances,
  …) is stored as-is and is **not reactive**. Storing a Map, a Set, a
  null-prototype object or a user-defined class instance logs a one-time
  warning.
- **Object keys have value semantics.** `state.o = { … }` merges into the
  existing proxy: identity is kept, and missing fields are deleted.
- **Arrays are updated in place too.** `state.list = [...]` keeps the same array
  proxy. Loops over `state.list` stay live, and
  `state.list = state.list.filter(f)` keeps the surviving element proxies.
- **Array elements have reference semantics.** `splice`, `sort`, `reverse`,
  `shift` and `unshift` move element proxies. A held `state.list[1]` keeps its
  own data after a splice; it doesn't take on the data of whatever moved into
  that slot.
  - A raw object assigned to a slot becomes a new element.
  - A proxy from another container is **copied**, never aliased.
- **Known limitation:** a type change (array → `null` → array) creates a new
  proxy. Loops on the old one go silent. Iterate the parent, or use
  `getGenerator`, when a value can change type.
- **Waking:** a mutation wakes its own level and all ancestors. A root loop
  wakes on everything; `for await (const x of state.sub)` wakes only for that
  subtree. A synchronous burst of changes is delivered as one latest value,
  and a change made while the consumer is busy is never lost.
- `for await (const s of state)` and `state.getGenerator(key)` both yield the
  current value immediately, then once after every change, and never finish
  on their own.
  - `getGenerator(key)` returns `{ key: [key, target], [Symbol.asyncIterator] }`,
    a new iterable on each call. It is typed: `state.todos.getGenerator(0)`
    yields `string`.
- **Teardown:** iterators have `return()`. A `break` or `throw` in
  `for await`, or a framework calling `return()`, closes the iterator and
  settles any parked `next()`.
  - Known limitation: a generator component parked inside a plain
    `for await (… of state)` only finishes after the next state change.
- `toJSON` is a **property** that holds a detached, fully plain snapshot. Dates
  stay Dates and there are no proxies, so `structuredClone` works on it.
  `JSON.stringify(state)` also works.
- `getGenerator` and `toJSON` are reserved key names and warn if used as state
  keys.
- Symbol keys are dropped from nested objects. The root proxy can't be
  replaced; reassign its keys instead.
- **Types (`utils/stateTypes.js`):**
  - Reads are `State<T[K]>`: the shape plus `getGenerator`,
    `[Symbol.asyncIterator]` and `toJSON` at every level.
  - Array writers (`push`, `unshift`, `splice`, `fill`) accept raw values.
  - For object/array-valued keys, write with
    `setState(state, key, value)`, which works the same as `=` at runtime.

## syncify(tree)

- Returns a **deep copy**; the original tree is never mutated.
  - Async iterables, async generator functions and promises/async functions
    resolve into the copy. They are `null` until they resolve, then update in
    place and trigger the nearest re-render callback (`r`).
  - Other functions are **called**, except values under `on*`, `r` and
    `skruvAfterCreate` keys.
  - `skruvKey` objects are kept by reference.
- The type is `Syncified<T>` (in `utilityTypes.ts`). Async parts become
  `X | null`, vnodes stay vnodes, and kept keys keep their types. A function
  passed as the _root_ value is returned unchanged, which the type doesn't
  model.
- Results are cached per source value. A second pass over the same tree
  reuses them; pass a fresh source, or call `reset()`, to re-run.
- `hydrationPromise` resolves when the first batch of async work has settled.
  It is module-global, once per module instance; `reset()` restores the
  pre-hydration state.
- Standard app pattern:

  ```js
  const dom = syncify(tree)
  await hydrationPromise
  render(dom)
  ```

  After that, state mutations re-render only the affected async subtrees.

## Generators (utils/generators)

- `combineGens(...gens)` yields the latest value of each generator whenever any
  of them yields. Typed per position:
  `combineGens(gen<A>, gen<B>)` yields `[A | undefined, B | undefined]`.
- `combineGensSettled` only yields once all values are truthy (typed `[A, B]`).
- `addLoader(component, loader, ms = 300)` yields `loader` if `component`
  hasn't yielded within `ms`.
- `waitGen(ms, v)` and `waitPromise(ms, v?)` are timers.
- `fromCallback(setup)` turns a callback source into an async generator of
  `T`. `channel(url, type)` yields the parsed JSON of SSE events (`unknown`).
- `fetcher` and `router` are unfinished, and tied to a PostgREST backend.

## SSR / minidom

- Import `utils/minidom.js` only in Node. It installs the polyfills on
  `globalThis` and sets `isSkruvSSR = true`. With that flag set, render keeps
  the `skruv*` nodes so they can be serialized.
- Exports:
  - DOM classes, including `Location`, which is constructible:
    `globalThis.location = new Location(url)`
  - `toHTML(el, "", headers)`: serializes and collects headers
  - `getDocumentElement()`: the minidom-typed root
  - `reset()`: a fresh document
  - `getContext()`: globals for a `node:vm` context
- Bins:
  - `skruv-ssr app.min.js`: a fresh module instance per request
  - `skruv-ssr-dev src.ts out.min.js`: rebuilds on change, live reload
  - `skruv-ssg <url> app.min.js out.html`
  - `skruv-bundle in out`: esbuild-wasm
- An SSR app sets `globalThis.skruvSSRScript` to inline itself, awaits
  `hydrationPromise` before `render`, and has `export default doRender`.
  `examples/ssr/index.js` and `examples/ssr/README.md` show the full flow.
- For long-lived servers rendering _reactive_ apps, use
  `examples/ssr/server-vm.js`. It gives each request a fresh `node:vm`
  context, so subscriptions can't leak across requests.
