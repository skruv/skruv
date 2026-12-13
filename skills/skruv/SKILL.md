---
name: skruv
description: |
  How to build and test browser UIs and server-rendered pages with skruv: a
  zero-dependency, no-build ESM view library with an element factory, keyed
  rendering, proxy-based reactive state driven by async generators, native
  @scope CSS, SSR/SSG and a fake DOM (minidom) for testing the real app under
  `node --test`. Use when a project depends on `skruv` or imports from
  `skruv` / `skruv/utils/…` / `skruv/liten`, when writing or testing such an
  app, or when asked for a no-build ESM UI with skruv.
compatibility: Requires skruv 0.10.3 or later and Node.js 26 or later.
---

# Using skruv

This skill describes skruv **0.10**. Check the installed version in
`node_modules/skruv/package.json` first: older releases lack parts of what is
described here (`skruvOnError`, the signal passed by `addLoader`, the SSR
`--origin` option). `node_modules/skruv/README.md` is the API reference for
the installed version. The source is small and commented: when behaviour
surprises you, read it there.

## Setup (no build)

1. `package.json`: `"type": "module"`, script `"test": "node --test test/"`.
   Needs Node ≥ 26. Install with
   `npm install --save-exact skruv@latest`; for bundling and SSR also
   `npm install --save-dev esbuild-wasm`. Run the CLIs with
   `npx skruv-bundle …` (`skruv-ssr`, `skruv-ssg`, `skruv-ssr-dev`).
2. `index.html`: the import map is all the wiring:

   ```html
   <script type="importmap">
     { "imports": {
         "skruv": "/node_modules/skruv/skruv.js",
         "skruv/utils/": "/node_modules/skruv/utils/"
     } }
   </script>
   <script type="module" src="/app.js"></script>
   ```

3. Serve the project folder with any static file server, over http (not
   `file://`), so the import map's `/node_modules/skruv/…` paths resolve and
   `.js` files are sent as JavaScript: e.g. `npx serve` or
   `python3 -m http.server --bind 127.0.0.1`. Browsers refuse module scripts
   sent with another content type, and `node --test` cannot catch that.

   In Node the same specifiers resolve through the package's `exports`, so
   `app.js` runs unchanged in tests and SSR. Always write the `.js`
   extension (`skruv/utils/state.js`): Node accepts it without, the import
   map does not.

## Mental model

1. `elementFactory` is a Proxy: any property is a tag.
   `div(attrs?, ...children)` returns a vnode.
2. `render(tree, el = document.documentElement)` diffs the tree into `el`.
   `el` is the tree's root element, not a container: a different tag
   replaces it, and the default target prunes everything not in the tree
   (your `<script>` tags too). To own part of a page:
   `render(div(…), document.getElementById('app'))`. skruv must own the DOM
   it renders into: nodes other code adds are removed at the next render,
   and unkeyed elements after them are recreated. Only the inside of a
   `skruvRenderOnce` element is left alone after its first render
   (`skruvExternalChildren` for a library that owns an element's children).
3. `createState(obj)` returns a deep reactive Proxy that is also an async
   iterable: `for await (const s of state)` yields now and after every
   change at or below it.
4. `syncify(tree)` makes the tree reactive: async generator functions,
   async iterables, promises and functions in it are replaced by their
   latest result (nothing until the first), and that spot re-renders when a
   new result arrives. Without `syncify`, such children throw
   `TypeError: cannot render … syncify the tree first`.

## API

- **Children:** vnodes, strings, numbers (`0` and `""` are text);
  `true`/`false`/`null`/`undefined` render nothing; arrays are flattened.
- **Attributes:** the first argument, if it is a plain object.
  - `on<name>`: event listener for `<name>`, custom events included.
  - `null`/`undefined`/`false` remove the attribute (`class: done && 'done'`),
    except `aria-*`, `data-*` and true/false keyword attributes
    (`draggable`, `spellcheck`, `contenteditable`, …), which get `"false"`.
  - Boolean attributes (`checked`, `disabled`, `open`, …) take real
    booleans; any string, even `'false'`, turns them on.
  - With `syncify`, a value can be a promise or an async iterable, such as
    `div({ 'data-filter': state.getGenerator('filter') })`: the attribute
    follows it, and only that element re-renders. Not for `on*` or `skruv*` keys.
  - `value`, `checked`, `selected`, `muted` are controlled: every render
    puts the DOM property back to the given value (`value: ''` clears an
    input), so keep typed text in state with `oninput`, or leave the key out.
  - Custom elements (a dash in the name) also get every non-`on*` value as a
    property (objects and arrays work); functions are passed as callback
    props. Do not name a callback prop `on…`: that is an event listener.
- **Namespaces:** `svg`, `math`, `feed`, `urlset`, `sitemapindex` switch
  namespace; `foreignObject` switches back. Tags in several namespaces are
  prefixed: `svgA`, `svgScript`, `svgStyle`, `svgTitle`, `atomTitle`,
  `atomLink`, `atomSummary`, `atomSource`.
- **Server-only elements** (dropped in the browser): `skruvComment`,
  `skruvText` (written **unescaped**; never put untrusted text in it),
  `skruvHeader({ name, value })` (an HTTP header; `name: 'status'` sets the
  status code).
- **skruv attributes:**
  - `skruvKey` (an object or array, by reference): which DOM node is reused.
  - `skruvAfterCreate(el)`: once per element, after its first render.
  - `skruvOnRemove(el)`: after skruv removes the element or an ancestor (not
    when a keyed node only moves).
  - `skruvOnError(error) → content`: handles a failed async child (below).
  - `skruvExternalChildren: true`: another library owns the children.
  - `skruvRenderOnce: true` (needs a `skruvKey`): skip re-rendering (below).
  - `skruvWaitForNotEmpty: true`: keep old children while the new ones are
    empty.
  - `skruvFinished: false` on an async result (a loading placeholder):
    hydration waits for the next one.
- **Utilities:**
  - `utils/state.js`: `createState`, `setState`, `versionOf`, `shallow`
    (subscribe to an object's or array's own keys only).
  - `utils/memo.js`: `memo` (rebuild a list row only when its item changed).
  - `utils/syncify.js`: `syncify`, `hydrationPromise`, `reset`.
  - `utils/css.js`: `css`, `cssTextGenerator`.
  - `utils/minidom.js` (Node only): `toHTML`, `getDocumentElement`, `reset`,
    `Location`.
  - `utils/generators/*.js`, **default exports** (`import untilAborted from
    'skruv/utils/generators/untilAborted.js'`): `addLoader`, `combineGens`,
    `combineGensSettled`, `follow`, `fromCallback`, `interval`,
    `untilAborted`, `waitGen`, `waitPromise`.
- **JSX:** `"jsx": "react-jsx"` with `"jsxImportSource": "skruv"` (HTML names)
  or `"skruv/react"` (React names); bundle with `skruv-bundle` /
  `skruv-bundle-react` (needs `esbuild-wasm`). Prefer the element factory
  for no-build apps.
- **liten** (`skruv/liten`): a separate ~0.5 kB renderer with its own API;
  see `liten/README.md`.

## The app pattern

```js
import { elementFactory, render } from 'skruv'
import { createState } from 'skruv/utils/state.js'
import { syncify, hydrationPromise } from 'skruv/utils/syncify.js'
import { css, cssTextGenerator } from 'skruv/utils/css.js'
import { memo } from 'skruv/utils/memo.js'

const { html, head, title, style, body, main, h1, p, form, input, button, ol, li, label, span, footer } = elementFactory
const styles = css`:scope { font-family: system-ui } li.done span { text-decoration: line-through }`

// 1. State, restored from localStorage if saved (see 7). Export it so tests
//    can drive and inspect it. The type stops JSON.parse's `any` from
//    spreading to the whole state under checkJs.
/** @type {{ todos: { text: string, done: boolean }[], filter: string }} */
const initial = JSON.parse(globalThis.localStorage?.getItem('todos') ?? 'null') ?? { todos: [], filter: 'all' }
export const state = createState(initial)

// 2. Actions only mutate state. Never call render() from a handler.
const add = text => state.todos.push({ text, done: false })
const toggle = todo => { todo.done = !todo.done }
const remove = todo => state.todos.splice(state.todos.indexOf(todo), 1)

// 3. A row; key = the state item (stable across splice/filter). memo rebuilds
//    a row only when its item changed, so long lists stay fast.
const item = memo(todo => li({ skruvKey: todo, class: todo.done && 'done' },
  label(input({ type: 'checkbox', checked: todo.done, onchange: () => toggle(todo) }), span(todo.text)),
  button({ 'aria-label': `Delete ${todo.text}`, onclick: () => remove(todo) }, '×')))

// 4. Async generators are the reactive parts, defined at module level.
//    Each yields a subtree per change.
const list = async function* () {
  for await (const s of state) {
    const shown = s.todos.filter(t => s.filter === 'all' || t.done === (s.filter === 'done'))
    yield shown.length ? shown.map(item) : li('Nothing here.')
  }
}
const status = async function* () {
  for await (const s of state) yield footer(`${s.todos.filter(t => !t.done).length} left`)
}

const tree = html({ lang: 'en', class: styles },
  head(title('Todos'), style(cssTextGenerator)),
  body(main(
    // 5. One error boundary for every async part below it.
    { skruvOnError: error => p({ role: 'alert' }, `Something went wrong: ${error}`) },
    h1('Todos'),
    form({ onsubmit: e => {
      e.preventDefault()
      const text = new FormData(e.currentTarget).get('todo')?.toString().trim()
      if (text) add(text)
      e.currentTarget.reset()           // FormData and reset() work in minidom too
    } }, input({ name: 'todo' }), button('Add')),
    ol(list),
    status,
  )))

// 6. Boot: syncify once, render once. Later updates happen by themselves.
const dom = syncify(tree)
hydrationPromise.then(() => render(dom))

// 7. Persistence: a subscriber outside the tree. JSON.stringify gives clean JSON.
//    localStorage is undefined in Node (tests, SSR), so guard it. (Node 26
//    prints a harmless "localStorage is not available" ExperimentalWarning.)
;(async () => { for await (const s of state) globalThis.localStorage?.setItem('todos', JSON.stringify(s)) })()
```

- `hydrationPromise` resolves when every async source has yielded once or
  failed (a `skruvFinished: false` result does not count). Await it on the server, when
  taking over server-rendered HTML, and in tests; in the browser,
  `render(dom)` may also run at once. A source that never yields holds it up
  forever.
- Small widgets can skip `createState`/`syncify`: keep a plain object and
  call `render(tree)` after each change (`examples/todo-core/`).

### Very long lists

With thousands of rows, the pattern above walks every todo on each change:
the list filters and maps them, the counter counts them, and saving
serialises them. This version keeps all three off a toggle. At 10,000 rows
in Chromium a toggle (click to painted frame) takes 24 ms instead of about 74 ms,
and creating and clearing the list cost about the same.

```js
import { elementFactory, render } from 'skruv'
import { createState, shallow } from 'skruv/utils/state.js'
import { syncify, hydrationPromise } from 'skruv/utils/syncify.js'
import { css, cssTextGenerator } from 'skruv/utils/css.js'
import { memo } from 'skruv/utils/memo.js'
import follow from 'skruv/utils/generators/follow.js'
import waitPromise from 'skruv/utils/generators/waitPromise.js'

const { html, head, title, style, body, main, h1, p, form, input, button, div, ol, li, label, span, footer } = elementFactory
// The filter is CSS on data-filter: switching it, or toggling a row, never
// filters the list in JavaScript
const styles = css`
  :scope { font-family: system-ui }
  li.done span { text-decoration: line-through }
  [data-filter=open] li.done, [data-filter=done] li:not(.done) { display: none }`

/** @type {{ todos: { text: string, done: boolean }[], filter: string }} */
const saved = JSON.parse(globalThis.localStorage?.getItem('todos') ?? 'null') ?? { todos: [], filter: 'all' }
// `left` is kept by the actions, so the counter does not count every todo
export const state = createState({ ...saved, left: saved.todos.filter(t => !t.done).length })

const add = text => { state.todos.push({ text, done: false }); state.left++ }
const toggle = todo => { todo.done = !todo.done; state.left += todo.done ? -1 : 1 }
const remove = todo => { if (!todo.done) state.left--; state.todos.splice(state.todos.indexOf(todo), 1) }

// A row follows its own todo: a toggle renders this row only. What follow
// builds may start with attributes for the li. With follows: true, memo
// keeps the row when the todo changes.
const row = memo(todo => li({ skruvKey: todo }, follow(todo, t => [
  { class: t.done && 'done' },
  label(input({ type: 'checkbox', checked: t.done, onchange: () => toggle(todo) }), span(t.text)),
  button({ 'aria-label': `Delete ${t.text}`, onclick: () => remove(todo) }, '×'),
])), { follows: true })

// Wakes only when todos are added, removed or moved
const list = async function* () {
  for await (const todos of shallow(state.todos)) yield todos.length ? todos.map(row) : li('Nothing here.')
}
const status = async function* () {
  for await (const left of state.getGenerator('left')) yield footer(`${left} left`)
}
const filterButton = name => button({ onclick: () => { state.filter = name } }, name)

const tree = html({ lang: 'en', class: styles },
  head(title('Todos'), style(cssTextGenerator)),
  body(main(
    { skruvOnError: error => p({ role: 'alert' }, `Something went wrong: ${error}`) },
    h1('Todos'),
    form({ onsubmit: e => {
      e.preventDefault()
      const text = new FormData(e.currentTarget).get('todo')?.toString().trim()
      if (text) add(text)
      e.currentTarget.reset()
    } }, input({ name: 'todo' }), button('Add')),
    filterButton('all'), filterButton('open'), filterButton('done'),
    div({ 'data-filter': state.getGenerator('filter') }, ol(list)),
    status,
  )))

const dom = syncify(tree)
hydrationPromise.then(() => render(dom))

// Saving: a second after a change, never during it. Changes made while it
// waits are saved together; pagehide saves anything newer.
const save = () => globalThis.localStorage?.setItem('todos', JSON.stringify({ todos: state.todos, filter: state.filter }))
globalThis.addEventListener?.('pagehide', save)
;(async () => { for await (const _ of state) { await waitPromise(1000); save() } })()
```

- The list wakes only when todos are added, removed or moved (`shallow`).
  Each row follows its own todo (`follow`), and `{ follows: true }` keeps
  `memo` from building it again when the todo changes.
- What `follow` builds may start with an attributes object: it is merged
  into the `li`'s own (`skruvKey` stays on the `li`), so the row's class
  changes with its todo.
- The filter is CSS on `data-filter`, so toggling never filters 10,000 rows
  in JavaScript. Switching the filter costs about what filtering in
  JavaScript does (the browser lays out every row), and a filter that hides
  every row shows an empty list, not "Nothing here.".
- `left` is kept by the actions: change todos only through them (replacing
  `state.todos` wholesale needs `state.left` set too).
- Saving waits a second after a change, so a toggle never pays for
  serialising the list; `pagehide` saves anything newer.

## Async components

- `async function*` and `async function` components get an `AbortSignal`;
  plain functions get no arguments and re-run whenever an enclosing async
  source yields. The signal aborts when the component is no longer shown.
  Pass it to `fetch`, and wrap state loops in `untilAborted` so the loop and
  its `finally` end at once (otherwise they end at the next state change):

  ```js
  import untilAborted from 'skruv/utils/generators/untilAborted.js'
  const Clock = async function* (signal) {
    try {
      for await (const s of untilAborted(state, signal)) yield p(s.time)
    } finally { /* cleanup */ }
  }
  ```

- Define components at module level. One written inline (inside a list item
  or a parent generator) is a new component on every yield: the old one is
  stopped and a new one started. A module-level component runs once even if
  shown in several places, and restarts if it is hidden and shown again.
- `addLoader(component, loader, ms = 300, signal?)` shows `loader` until
  `component` yields; mark the loader `skruvFinished: false` and pass the
  enclosing signal:

  ```js
  const Loaded = async function* (signal) {
    yield* addLoader(Todos, p({ skruvFinished: false }, 'Loading…'), 300, signal)
  }
  ```

### Loading data

Fetch inside an async component, store the result in state, and let the
loader and error boundary cover the waiting and failing:

```js
import addLoader from 'skruv/utils/generators/addLoader.js'
import untilAborted from 'skruv/utils/generators/untilAborted.js'

export const state = createState({ todos: [] })   // keep the type: [] not null

// The browser asks the page's own origin. The server (skruv-ssr, and tests:
// minidom sets isSkruvSSR) asks the API server directly: skruv-ssr renders
// every path as a page, so asking it for /api/… makes it render itself
// until the render times out.
const API = globalThis.isSkruvSSR ? 'http://127.0.0.1:3000' : location.origin

const Todos = async function* (signal) {
  const res = await fetch(new URL('/api/todos.json', API), { signal })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)   // → skruvOnError
  state.todos = await res.json()                    // updates the array in place
  for await (const s of untilAborted(state, signal)) {
    yield ul(s.todos.map(t => li({ skruvKey: t }, t.text)))
  }
}
const LoadedTodos = async function* (signal) {
  yield* addLoader(Todos, p({ skruvFinished: false }, 'Loading…'), 300, signal)
}

const tree = html(body(main(
  { skruvOnError: error => p({ role: 'alert' }, `Could not load: ${error.message}`) },
  LoadedTodos,
)))
```

- `skruvFinished: false` makes `hydrationPromise` wait for the data, so
  with the app pattern's `hydrationPromise.then(() => render(dom))` the page
  stays blank until the data arrives and the loader never shows. For a
  browser-only app, call `render(dom)` at once instead; keep the await for
  SSR, where the server should send the loaded page.
- Where `/api/` lives: in development, your static server serves
  `api/todos.json` as a file. With SSR, run the API as its own server and
  route `/api/` to it in the reverse proxy in front of `skruv-ssr`, so the
  browser's same-origin request reaches it too. The server-side address
  (`127.0.0.1:3000` here) is baked into the bundle: the render context has
  no `process.env`, so set it in the source for each deployment.
- With SSR, a failed load is still sent as a `200` page. To send an error
  status, return a `skruvHeader` from the handler too:
  `skruvOnError: error => [skruvHeader({ name: 'status', value: '503' }), p(…)]`.
- Saving works the same way: an action mutates state at once, then calls
  `fetch(…, { method: 'POST', body: JSON.stringify(todo) })`; on failure,
  undo the change or set an `error` key in state and show it.
- In tests, replace `fetch` before the app is imported (in `test/setup.js`,
  next to `location`); otherwise the tests send requests to the real API
  server, since minidom sets `isSkruvSSR`:
  `globalThis.fetch = async () => Response.json([{ text: 'Buy milk' }])`.
  Return `new Response('', { status: 500 })` to test the error path.

### Helpers

- Other helpers: `combineGens(...gens)` yields the latest value of each
  (`combineGensSettled` waits for all); `fromCallback((push, done, signal) =>
  cleanup?)` wraps a callback API; `waitGen`, `interval`, `waitPromise`.

### Errors (`skruvOnError`)

When an async component throws or a promise rejects, the nearest element
around it with `skruvOnError` shows the handler's return value instead.
Without a handler, the part keeps its last content and the error becomes an
unhandled rejection (which fails `node --test` and a server render).

A failed component stays failed, even when its parent yields it again. To
retry, the parent must yield a **new** function:

```js
const Page = async function* () {
  for await (const s of state) {
    yield main({ skruvOnError: () => p('Failed') },
      async function* (signal) { yield* Todos(signal) })   // new each yield → retried
  }
}
```

Errors from plain (non-async) function components are not caught.

## Keys and skipping work

- Key list items by their `createState` item: it keeps its identity through
  `splice`, `sort`, filters and in-place edits. Keyed nodes are reused (input
  values and child state survive) and still updated with the new content.
- Reordering moves nodes out of the page and back: expect a focused element
  in a moved item to lose focus (whichever way it moves), and iframes and
  CSS animations in it to restart. Restore focus after a reorder if it
  matters.
- `skruvRenderOnce: true` + `skruvKey`: after the first render, a parent's
  re-render leaves the element alone (its own async children still update
  it). For new content, use a new key object. Its handlers keep their
  first-render closures, so read live state in them.
- `memo` (the app pattern's `item`): a row is rebuilt only when its
  `createState` item changed; render skips the rest. `shown.map(item)` is
  fine (map's index and array are dropped). Pass anything else the row
  shows as extra arguments (`item(todo, s.editingId === todo.id)`), never
  read other state inside it.
- Very long lists where single items change often: see
  [Very long lists](#very-long-lists). Each row follows its own item with
  `follow`, and the list wakes only when items are added, removed or moved
  (`shallow`).

## State rules

- Mutate with normal code (assignment, `delete`, `push`, `splice`, `sort`).
  Synchronous changes are batched into one update.
- Assigning an object or array to an **object key** (`state.filters = {…}`,
  `state.todos = state.todos.filter(…)`) updates the existing proxy in place,
  so references, loops and keys stay valid. Assigning to an **array slot**
  (`state.list[i] = {…}`) creates a new item (see pitfalls).
- State holds values, not references: `state.editing = todo` (or pushing
  `todo` into another array) stores a **copy**, so `state.editing === todo`
  is false. Point at an item by id or index (`state.editingId = todo.id`).
- Only plain objects and arrays are reactive. Store Maps, Sets, class
  instances and Dates only if you replace them to update them.
- `state.getGenerator(key)` subscribes to one key. Use it directly as a
  child only for primitives: `h1(state.getGenerator('title'))`.
- `JSON.stringify(state)` gives plain JSON. `getGenerator` and `toJSON` are
  reserved key names.
- TypeScript (and `checkJs`): assign objects and arrays with
  `setState(state, 'key', value)`. Type empty arrays, or strict mode infers
  `never[]` for `createState({ todos: [] })`:
  `createState({ todos: /** @type {{ text: string, done: boolean }[]} */ ([]) })`.
  `globalThis.isSkruvSSR` and `globalThis.skruvSSRScript` are declared by
  skruv's types; don't declare them again.
- TypeScript: `JSON.parse` returns `any`, which makes the whole state `any`;
  give the saved value a type (the app pattern does). Type a row's
  parameter as a state item with
  `/** @param {import('skruv/utilityTypes').State<Todo>} todo */`.
- Do not start state subscriptions per request on a long-running server.

## Scoped CSS

`` css`…` `` returns a class name; `style(cssTextGenerator)` in `<head>`
emits every stylesheet inside `@scope (.class)` (`:scope` is the element
with the class). Needs Chrome/Edge 118, Safari 17.4 or Firefox 146.

## Pitfalls, with fixes

| Pitfall | What to do |
|---|---|
| Primitive `skruvKey` (`skruvKey: todo.id`) | Throws a `TypeError`. Key by the state item or another object. |
| One `skruvKey` in two places (the same todo in two lists) | Keys are unique per page: the last place takes the node and the first loses the item, silently. Key the second place with its own object per item (a `WeakMap` from item to `{}`). |
| camelCase attribute names on HTML elements (`tabIndex`, `readOnly`) | Silently removed, in the browser and on the server. Write them in lowercase (`tabindex`, `readonly`). SVG keeps its case (`viewBox`). |
| `style: { color: 'red' }` | Written as `"[object Object]"`, with a console warning. `style` takes CSS text: `style: 'color: red'`, or a `class`. |
| An attribute whose name starts with `on` (`only`, `one`, `onboarding`) | Every `on…` key is an event listener: a text or number value throws a `TypeError`. Rename it (`data-only`). |
| An element named `skruv-…` (`skruv-card`) | Names starting with `skruv` are reserved for the SSR helpers and dropped in the browser. Use another prefix. |
| `state.selected = todo`, then `s.selected === todo` | Never true: state stores a copy, not a reference. Store an id or index (`state.selectedId = todo.id`). |
| `state.list[i] = {…}` | New proxy: old references and loops go stale, and the row gets a new DOM node. Use `Object.assign(state.list[i], patch)`. |
| Changing a key's type (`[]` → `null` → `[]`) | Loops over the old value stop updating (warned). Keep the type, or iterate the parent / use `getGenerator(key)`. |
| A state object as a child (`h1(state.todos.getGenerator(0))`) | A plain object as the first child becomes the attributes (`<h1 text="Buy milk">`). Yield vnodes built from it. |
| Keyed element hidden and shown again | Same DOM node: `skruvAfterCreate` does not run again, and `skruvOnRemove` already ran. Make setup idempotent, or do it in an async component. |
| Mutating an object passed as a prop | Same reference, so not set again. Pass a new object. |
| Component as `() => gen()` | Not an async function, so it gets no signal. Write `async function*`. |
| JSX `<Clock />` | Gets props, not a signal, and stops only at its next update. Pass `{Clock}` as a child. |
| Another library adds children | Removed on the next render. Give it its own element with `skruvExternalChildren: true`. |
| Removing `value`/`checked` from attributes | The DOM property keeps its value. Set `''`/`false` explicitly (not `undefined`). |
| Editing skruv-owned DOM by hand | skruv diffs against its last render, not the DOM. Don't. |
| `document.querySelector` in app code | Returns `null` in minidom (tests, SSR), silently. Keep element references from `skruvAfterCreate`. |
| `hydrationPromise` stored in a variable | `reset()` replaces it. Use the static import binding. |
| `import { untilAborted } from …` | Fails: the generator helpers are default exports. |

## Server-side rendering

- `skruv-bundle app.js app.min.js` bundles the app (no top-level await).
  Then `skruv-ssr app.min.js` serves it per request (`$PORT`, default 8000),
  `skruv-ssr-dev app.ts app.min.js` rebuilds and reloads on change, and
  `skruv-ssg https://example.com/ app.min.js index.html` writes one page. All
  need `esbuild-wasm`.
- The app must `await hydrationPromise` before `render(dom)`,
  `export default` that function, and **put its own script in the page**.
  The server sends only what the tree renders: without a `script` the page
  arrives complete but never becomes interactive, with no error. The SSR
  commands set `globalThis.skruvSSRScript` to the bundle's source; inline it
  as the last child of `body`:

  ```js
  import { elementFactory, render } from 'skruv'
  import { createState } from 'skruv/utils/state.js'
  import { syncify, hydrationPromise } from 'skruv/utils/syncify.js'

  const { html, head, title, body, main, h1, button, script } = elementFactory
  export const state = createState({ count: 0 })

  const counter = async function* () {
    for await (const s of state) {
      yield button({ onclick: () => state.count++ }, `Clicked ${s.count} times`)
    }
  }

  const tree = html(
    head(title('Counter')),
    body(
      main(h1('Counter'), counter),
      // Set on the server only. In the browser the child is false, so the
      // first render removes the script element (it has already run)
      !!globalThis.skruvSSRScript && script({ type: 'module' }, globalThis.skruvSSRScript),
    ),
  )

  const dom = syncify(tree)
  const doRender = async () => {
    await hydrationPromise   // the server sends the finished page; the browser takes over its nodes
    render(dom)
  }
  doRender()
  export default doRender
  ```

  To load the bundle as a file instead, render
  `script({ type: 'module', src: '/app.min.js' })` in both places and serve
  that file from another server (`skruv-ssr` serves only pages).
  `examples/ssr/` and its `README.md` show a bigger app.
- Data the server loaded is not in the browser: without more, the browser
  loads it again after taking over the page. To send it along, keep loaded
  data in state, put the state in the page as JSON once everything has
  loaded, and start the browser's state from it. A component then loads
  only what the state lacks (`examples/ssr-data/` is the full app):

  ```js
  import { elementFactory, render } from 'skruv'
  import { createState } from 'skruv/utils/state.js'
  import { syncify, hydrationPromise } from 'skruv/utils/syncify.js'
  import untilAborted from 'skruv/utils/generators/untilAborted.js'

  const { html, head, title, body, main, ul, li, p, script } = elementFactory
  const API = globalThis.isSkruvSSR ? 'http://127.0.0.1:3000' : location.origin

  // 1. The browser starts from the state in the page, if there is one
  const sent = globalThis.isSkruvSSR ? undefined : document.getElementById('skruv-state')?.textContent
  export const state = createState(sent ? JSON.parse(sent) : { todos: [], loaded: false })

  // 2. Load only what the state lacks: on the server, or without a sent state
  const Todos = async function* (signal) {
    if (!state.loaded) {
      const res = await fetch(new URL('/api/todos.json', API), { signal })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      state.todos = await res.json()
      state.loaded = true
    }
    for await (const s of untilAborted(state, signal)) yield ul(s.todos.map(t => li({ skruvKey: t }, t.text)))
  }

  // 3. Server only: yields nothing first (hydration does not wait for it),
  //    then the state as JSON once every part has loaded. It resumes after
  //    skruv has put the script in the page, and resolves stateSent
  let markSent
  const stateSent = new Promise(resolve => { markSent = resolve })
  const stateScript = async function* () {
    yield null
    await hydrationPromise
    yield script({ type: 'application/json', id: 'skruv-state' }, JSON.stringify(state))
    markSent()
  }

  const tree = html(head(title('Todos')), body(
    main({ skruvOnError: e => p({ role: 'alert' }, `Could not load: ${e.message}`) }, Todos),
    globalThis.isSkruvSSR && stateScript,   // false in the browser: removed once read
    !!globalThis.skruvSSRScript && script({ type: 'module' }, globalThis.skruvSSRScript),
  ))

  const dom = syncify(tree)
  const doRender = async () => {
    await hydrationPromise
    render(dom)
    if (globalThis.isSkruvSSR) await stateSent   // the page is sent with the state in it
  }
  doRender()
  export default doRender
  ```

  - Wait for `stateSent`, not only `hydrationPromise`: `doRender` runs twice
    on the server (the module calls it, and the server calls the export),
    and both must wait until the script is in the page.
  - JSON in a `script` is safe to send: the server writes `</script` and
    `<!--` inside script text so that they cannot end it.
  - The state is sent as it is: put nothing in it that the user must not see
    (tokens, other users' data).
  - The browser's first render then matches the server's HTML, so the
    server's nodes are kept, and no request is made.
- Each render runs in a fresh `node:vm` context. An error is a 500; renders
  time out after 10 s (`--render-timeout=30s`, `0` = off). Do not `fetch` the
  SSR server from its own render.
- `skruv-ssr` serves nothing but rendered pages: every path, including
  `/favicon.ico`, images and `/api/…`, runs the app. Put static files and
  APIs behind a reverse proxy or on another server, and never fetch from the
  SSR server during a render (see "Loading data").
- `location` on the server is the request path on `--origin` (default
  `http://localhost:$PORT`; the `Host` header is ignored). In production pass
  `--origin=https://your.site`, so links built from `location` point at the
  public site. The servers listen on every interface; set `HOST=127.0.0.1`
  behind a reverse proxy.
- `import('./literal.js')` is bundled and **runs on the server**; an
  `import()` with a computed specifier is left empty on the server and
  loaded in the browser. Check `globalThis.isSkruvSSR` to skip browser-only
  work.
- Objects from the server's `fetch` (`await res.json()`) fail
  `.constructor === Object` checks; copy with `JSON.parse(JSON.stringify(x))`
  if your code checks that.
- Plain-text responses (`robots.txt`): render a `skruvText` as the root:

  ```js
  const doRender = async () => { render(skruvText('User-agent: *\nAllow: /\n')) }
  doRender()
  export default doRender
  ```

- Your own server:

  ```js
  import { readFile } from 'node:fs/promises'
  import { compileBundle, renderBundle } from 'skruv/utils/renderBundle.js'
  const compiled = await compileBundle(await readFile('app.min.js', 'utf8'))   // async, takes the source text
  const { body, status, headers } = await renderBundle(compiled, 'https://example.com/')
  ```

## Testing with minidom

```js
// test/smoke.test.js
import assert from 'node:assert/strict'
import test from 'node:test'
import 'skruv/utils/minidom.js'                  // before the app: installs document, Event, FormData, …
import { state } from '../app.js'                // the app must export its state
import { hydrationPromise } from 'skruv/utils/syncify.js'

// A state change re-renders after a chain of microtasks; two macrotask ticks cover it.
// setImmediate, not setTimeout: it keeps working when the test mocks timers (below).
const tick = () => new Promise(r => setImmediate(r))
const act = async fn => { fn(); await tick(); await tick() }

// minidom has no querySelector: walk childNodes.
const findAll = (root, name) => root.childNodes.flatMap(c =>
  [...(c.nodeName === name ? [c] : []), ...findAll(c, name)])
const $$ = (name, pred = () => true) => findAll(document.documentElement, name).filter(pred)

await hydrationPromise
await tick()

test('add, then toggle patches the same node', async () => {
  const input = $$('input', i => i.getAttribute('name') === 'todo')[0]
  input.value = 'Buy milk'
  await act(() => $$('form')[0].dispatchEvent({ type: 'submit' }))
  const [row] = $$('li')
  assert.match(row.textContent, /Buy milk/)
  await act(() => $$('input', i => i.getAttribute('type') === 'checkbox')[0].dispatchEvent({ type: 'change' }))
  assert.equal($$('li')[0], row)                 // same node: keyed patch, not re-created
  assert.equal(row.getAttribute('class'), 'done')
})
```

- Import minidom before the app, and only in Node (it sets
  `globalThis.isSkruvSSR`).
- If the app waits (a save a second after a change, `waitPromise`,
  `interval`), mock the clock instead of sleeping, so the test takes
  milliseconds. Enable it before importing the app, so the app's first
  timers are mocked too:

  ```js
  import test, { mock } from 'node:test'
  mock.timers.enable({ apis: ['setTimeout'] })   // before importing the app
  // …imports and helpers as above…
  const later = async ms => { mock.timers.tick(ms); await tick(); await tick() }

  await later(1100)                              // the save a second after the change ran
  ```
- If the app reads `location`, define it in a module imported before the
  app (minidom does not):

  ```js
  // test/setup.js, imported right after minidom
  import { Location } from 'skruv/utils/minidom.js'
  globalThis.location = new Location('http://localhost/todos')
  ```

- minidom tests **what skruv renders**: HTML, node identity, state. It is not
  a browser: it has `childNodes`, attributes, `textContent`, form
  properties, `FormData` and form `reset()`, and `dispatchEvent({ type })`
  (no `.click()`, no `querySelector`). Test event semantics and browser APIs
  in a real browser.
- Assert node identity (`===`) to prove keyed reuse, with several items
  added after load.
- Check whole pages with `toHTML(getDocumentElement(), '', {})`.
- Give async components a `skruvOnError`: unhandled rejections fail the run.
- `reset()` from minidom and from `syncify.js` gives a fresh document and
  hydration state, but not a fresh app: `import '../app.js'` runs the app
  once per process, so after `reset()` the page is empty. For a fresh app,
  use another test file (each runs in its own process), or have the app
  export a function that builds and renders it.

### Checking in a real browser

For what minidom cannot show (real events, focus, CSS, browser APIs), serve
the app with your static server and run a check page in headless Chromium. The page
reuses the import map and logs results:

```html
<!-- check.html -->
<!doctype html>
<script type="importmap">{ "imports": { "skruv": "/node_modules/skruv/skruv.js", "skruv/utils/": "/node_modules/skruv/utils/" } }</script>
<script type="module" src="/check.js"></script>
```

```js
// check.js: drive the real app with real DOM APIs
const wait = ms => new Promise(r => setTimeout(r, ms))
const log = (...a) => console.log('CHECK', ...a)
try {
  localStorage.clear()
  await import('/app.js')
  await wait(300)
  document.querySelector('input[name=todo]').value = 'Buy milk'
  document.querySelector('form').requestSubmit()
  await wait(100)
  log('added', document.querySelector('li')?.textContent)
} catch (e) { log('ERROR', e.message) }
```

```sh
python3 -m http.server 8000 --bind 127.0.0.1 &   # one process, so kill %1 stops it
until curl -s -o /dev/null http://localhost:8000/; do sleep 0.2; done
chromium --headless=new --disable-gpu --enable-logging=stderr --v=0 \
  --virtual-time-budget=5000 --dump-dom http://localhost:8000/check.html 2>&1 \
  | grep -o 'CHECK.*' | sed 's/", source:.*//'
kill %1
```

The app replaces the whole document when it renders into
`document.documentElement`, so log results to the console rather than
writing them into the page. Use `google-chrome` if that is what is
installed; add `--no-sandbox` only where Chromium cannot start without it
(e.g. as root in a container).

## Before you call it done

- [ ] `npm test` passes, with tests that exercise every action through the
      DOM (submit, click, change), not just state.
- [ ] Lists use object keys (the state items) and keep nodes across
      toggles, deletes and filters (identity asserted).
- [ ] No `render()` calls in handlers when using `syncify`.
- [ ] Every async component sits under a `skruvOnError` or handles its own
      errors; components are defined at module level.
- [ ] Long-running components use their `AbortSignal`.
- [ ] With SSR: the rendered page contains the app's `<script>`
      (`skruvSSRScript`), and clicking works after it loads.
- [ ] With SSR and loaded data: the page contains the state as JSON, and
      the browser makes no request for data it already got.

## Reference

- `node_modules/skruv/README.md` (API); source: `skruv.js`, `utils/state.js`,
  `utils/syncify.js`, `utils/minidom.js`.
- Examples in `node_modules/skruv/examples/`: `todo`, `todo-core`, `ssr`,
  `loader`, `scopedcss`, `jsx`.
- Tests worth copying from: `tests/render.test.js`, `tests/syncify.test.js`,
  `tests/keys.test.js`.
