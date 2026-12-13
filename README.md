![skruv](./icon.svg)

# skruv

No-dependency, no-build, small JS view-library/framework-ish-thing.

[Quick start](#quick-start) • [Examples](#examples) • [Docs](#rendering) • [Upgrading](./UPGRADING.md) • [Contributing](#contributing)

[Github](https://github.com/skruv/skruv) • [NPM](https://npmjs.com/skruv)

- The core (`skruv.js`) is one file of about 700 lines: ~6 kB minified, ~2.5 kB with
  brotli (`npm run sizes` shows it and the usual combinations of modules).
- Optional modules, imported only if you use them:
  - reactive state (`utils/state.js`)
  - async generators and promises as components (`utils/syncify.js`)
  - server-side rendering without jsdom (`utils/minidom.js` and the
    `skruv-ssr`/`skruv-ssg` commands)
  - scoped CSS (`utils/css.js`)
  - JSX (`skruv/jsx-runtime`, `skruv/react/jsx-runtime`)
  - a bundler (`skruv-bundle`, needs esbuild-wasm)
- TypeScript types (from JSDoc) check element attributes, allowed children and
  event handlers.

## Quick start

`npm i skruv`

```js
import { elementFactory, render } from "skruv"
import { createState } from "skruv/utils/state.js"
import { syncify } from "skruv/utils/syncify.js"

const { html, body, button, p } = elementFactory
const state = createState({ count: 0 })

const tree = html(
  body(
    // An async generator re-renders its part of the page on every state change
    p(async function* () {
      for await (const s of state) {
        yield `Clicked ${s.count} times`
      }
    }),
    button({ onclick: () => state.count++ }, "Click"),
  ),
)

// syncify resolves the async parts and wires up re-rendering; render writes
// into document.documentElement and async parts fill in as they resolve
render(syncify(tree))
```

To use it in the browser without a build step, serve the page over http and
map the package's paths with an import map:

```html
<script type="importmap">
  { "imports": {
      "skruv": "./node_modules/skruv/skruv.js",
      "skruv/utils/": "./node_modules/skruv/utils/"
  } }
</script>
<script type="module" src="./app.js"></script>
```

## Examples

### Todo list (state, scoped CSS and syncify) — [source](./examples/todo/index.js)

A whole app in one file. `createState` holds the list, and the `ol` is an
async generator that yields new items whenever the list changes. Each row
is built with `memo`, so only the rows whose todo changed are built and
diffed again. One component shows the first todo in both the title and the
heading. Adding and removing todos only change the state, never call
`render`. The page loads
`index.js` as it is, with an import map for the `skruv` imports.

{% include_relative examples/todo/index.md %}

### The same app with only the core — [source](./examples/todo-core/index.js)

A plain object as state and a `doRender()` call after each change, instead of
`createState` and `syncify`.

{% include_relative examples/todo-core/index.md %}

### Scoped CSS — [source](./examples/scopedcss/index.js)

Two `css` templates, each returning a class. One styles the whole page
through `:scope` on `<html>`; the other is put on the first `div`, so its `p`
rule colours "Hello" but not "World!" in the second. See
[Scoped CSS](#scoped-css-utilscssjs).

{% include_relative examples/scopedcss/index.md %}

### JSX — [source](./examples/jsx/index.tsx)

A page written in JSX with a typed function component (`props.a` and
`children`). It is the one example with a build step: browsers cannot run
JSX or TypeScript, so `index.tsx` is bundled to `index.min.js` with
`skruv-bundle` (in this repo, `npm run build-jsx`), and the page loads that
file. After changing `index.tsx`, rebuild before reloading. The other examples load their source
directly. See [JSX](#jsx) for the setup.

{% include_relative examples/jsx/index.md %}

### Loader — [source](./examples/loader/index.js)

`addLoader` with deliberately slow content: a canvas animation is shown until
the content arrives.

{% include_relative examples/loader/index.md %}

### Server-side rendering — [source](./examples/ssr/index.js)

The [SSR walkthrough](./examples/ssr/README.md) explains what the server sends
and how the browser takes over. The [rendered result](./examples/ssr/) and an
[unbuilt version](./examples/ssr/index-nobuild.html) are in the same folder.

### Sending the server's state to the browser — [source](./examples/ssr-data/index.js)

A server-rendered page that loads data, and puts the state it loaded in the
page as JSON. The browser starts from that state, keeps the server's nodes
and does not load the data again. The [README](./examples/ssr-data/README.md)
explains how the server knows when the state is complete.

## Rendering

`render(tree, container = document.documentElement)` writes the tree into the
DOM. Later calls update the existing DOM in place.

- The tree's root element is the container, so their tags must match (otherwise
  the container is replaced). The container must have a parent node.
- With the default container, skruv owns the whole document and removes nodes
  that are not in the tree. To use skruv inside a page it does not own, pass an
  element: `render(div(...), document.getElementById("app"))`.
- **skruv must own the DOM it renders into.** It compares the tree with what
  it rendered last time, not with the page, so a node added by other code (an
  analytics snippet in `<head>`, a browser extension, another library) is
  removed at the next render. Unkeyed elements are matched by position, so
  one added before them also makes skruv recreate the elements after it
  (keyed ones are kept). The exception is the inside of an element with
  `skruvRenderOnce` (see [Skipping unchanged elements](#skipping-unchanged-elements)):
  after its first render, a parent's render leaves its children alone, so
  nodes added there stay (until one of its own async children yields). For
  an element whose children another library always owns, use
  `skruvExternalChildren`. Put scripts that insert nodes outside the
  container skruv renders into.

## Elements

`elementFactory` returns an element function for any name:
`const { div, p, "my-widget": myWidget } = elementFactory`. If the first
argument is a plain object it holds the attributes; everything else is a child.

- Children: strings and numbers (including `0` and `""`) become text;
  booleans, `null` and `undefined` render nothing, so `cond && el` works for
  boolean conditions; arrays are flattened. With `syncify`, children can also be async generators, promises
  and functions.
- Plain objects at the start of the children, after flattening, are all
  attributes, merged in order (later ones win). So an async child can set
  attributes of the element it is in by starting its result with an
  object: `li({ skruvKey: todo }, follow(todo, (t) => [{ class: t.done && "done" }, t.text]))`.
  The TypeScript types check those attributes like the element's own. A
  plain object after other content is an error.
- `svg`, `math`, `feed`, `urlset` and `sitemapindex` switch the namespace of
  their content; `foreignObject` switches back to HTML. Names that exist in
  several namespaces have a prefix: `svgA`, `svgScript`, `svgStyle`, `svgTitle`,
  `atomTitle`, `atomLink`, `atomSummary`, `atomSource`.
- **Custom elements** (any name with a dash): every attribute except `on*`
  handlers is set as a property as well as an attribute, so they can receive
  objects and arrays. Functions (callback props) are set as a property only,
  and under `syncify` they are passed on as they are, not called as
  components. A key starting with `on` is still an event listener
  (`onPick` listens for the event `Pick`), so name callback props without
  it (`pick`).
- **Names starting with `skruv` are reserved** for the SSR helpers below. In
  the browser every element whose name starts with `skruv` is dropped, so a
  custom element such as `skruv-card` renders on the server but is removed
  when the page takes over. Give your own elements another prefix.
- **SSR helpers:** `skruvComment` (an HTML comment), `skruvText` (its text
  written as it is, not escaped, e.g. a JSON or HTML fragment; never put
  untrusted text in it) and `skruvHeader({ name, value })` (an HTTP response
  header; the name `status` sets the status code and is not sent as a
  header) are written out by the server
  and skipped in the browser. Rendered as the page root,
  `render(skruvText("User-agent: *"))` makes the whole response that text,
  e.g. a `robots.txt`. See the [SSR walkthrough](./examples/ssr/README.md).
- Text is escaped on the server (`&`, `<` and `>`), so it shows as written.

## Attributes

- **Attribute names** follow the DOM's rule: a name that is empty or has
  whitespace, `/`, `=` or `>` throws an `InvalidCharacterError`, in the
  browser and on the server (minidom), so the server never writes a name
  that would end the attribute or the tag. Do not use keys from untrusted
  data as attribute names.
- **Write attribute names in lowercase on HTML elements** (`tabindex`,
  `readonly`, `maxlength`, `colspan`), as in HTML, not as DOM properties.
  The browser stores an HTML attribute's name in lowercase, and skruv then
  removes it as an attribute not in the tree, so `tabIndex: 3` or
  `readOnly: true` never shows up, with no error. minidom stores names the
  same way, so server-rendered HTML drops them too. The TypeScript types only
  accept the lowercase names. SVG and MathML attributes keep their case
  (`viewBox`, `preserveAspectRatio`): write them as the spec does.
- **Event handlers** (`onclick`, …) are compared by function identity: the same
  function keeps its listener, a new function replaces it, and a removed key
  removes it. A handler written inline is a new function on every render. Any
  `on<name>` listens for `<name>`, so custom events work too. Because every
  key starting with `on` is a listener, a string, number or `true` under
  such a key (`only: "yes"`, `one: 1`) throws a `TypeError` naming the key,
  in the browser and on the server. Rename such attributes (`data-only`).
  `null`, `undefined` and `false` remove the listener.
- **`style` takes CSS text** (`style: "color: red; margin: 0"`), as in
  HTML. An object is written as `"[object Object]"`, so skruv warns once in
  the console when it gets one. For styles that depend on state, build the
  text (`` style: `width: ${pct}%` ``), toggle a `class`, or use scoped CSS
  (see [Scoped CSS](#scoped-css-utilscssjs)).
- **Boolean attributes** (`disabled`, `checked`, `open`, …): `true` adds the
  attribute and `false` removes it. Any other value also adds it, because in
  HTML a boolean attribute is on whenever it is present, even as
  `disabled="false"`.
- **`null`, `undefined` and `false` remove an attribute**, as they render
  nothing as children, so `class: active && "active"` works. Attributes where
  `"false"` is a real value (`aria-*`, `data-*`, `contenteditable`,
  `draggable`, `spellcheck`, `writingsuggestions`, `preserveAlpha`) get
  `false` as the text `"false"` instead.
- **Async values** (with [`syncify`](#async-components-utilssyncifyjs)): an
  attribute's value can be a promise, an async iterable such as a state
  generator, or an async function (called with the element's
  `AbortSignal`). The attribute is left out until the first value and then
  follows every value, as an async child does: only that element is
  rendered again, and its unchanged children are skipped:
  `div({ "data-filter": state.getGenerator("filter") }, ol(list))`. The
  TypeScript types check each value like a plain one. On custom elements,
  functions are passed on as callback props, so give the promise or
  iterable itself. Event handlers and `skruv*` attributes can't be async.
- **`checked`, `selected`, `value`, `muted`** are also set as DOM properties,
  because the attribute only holds the initial value. The tree wins over what
  the user changed: every render puts the property back to the given value,
  even when the value did not change since the last render, so `value: ""`
  clears an input after submit. The property is only written when it
  differs, so an input kept in sync with `oninput` keeps its caret. Keep
  what the user types in state (`oninput`) if the element can re-render while
  they type, or leave the key out (or pass `undefined`) to let the user's
  change stay. `value: undefined` after a value sets the text
  `"undefined"` (on a first render it sets nothing, as `undefined` equals the
  missing previous value); use `""` to clear a value.
- **skruv attributes:**
  - `skruvKey`: see [Keys](#keys).
  - `skruvAfterCreate: (element) => {}`: called once per element, after
    skruv first renders it (a new element, or one taken over from
    server-rendered HTML), for example to attach another library. Later
    renders do not call it again, even with a new function.
  - `skruvExternalChildren: true`: another library owns the element's
    children (e.g. one attached with `skruvAfterCreate`). skruv still sets the
    element's attributes but never adds, changes or removes its children, and
    ignores children given in the tree. Without it, children skruv did not
    render are removed on the next render. To show skruv content next to
    the library's, give the library an element of its own:

    ```js
    div(
      span(state.label), // skruv's content, updated on every render
      div({ skruvExternalChildren: true, skruvAfterCreate: mountChart }),
    )
    ```
  - `skruvOnRemove: (element) => {}`: called (in a microtask) after skruv
    removes the element or an ancestor of it, for example to detach that
    library. See [Component lifecycle](#component-lifecycle).
  - `skruvOnError: (error) => content`: handles a failed async child. See
    [Errors in async components](#errors-in-async-components).
  - `skruvRenderOnce: true`: render the element only the first time. See
    [Skipping unchanged elements](#skipping-unchanged-elements).
  - `skruvWaitForNotEmpty: true`: keep the old children until new ones are
    ready (avoids flicker when an async child is replaced).
  - `skruvFinished: false`: marks an async result as incomplete (e.g. a loading
    message), so `hydrationPromise` waits for the next result.

## Keys

`skruvKey` must be an object or array; it identifies a child across renders.

- A child whose key matches a previous key reuses that DOM node (it is moved,
  not recreated), so its state, such as input values and child elements, is
  kept. Moving a node takes it out of the page and puts it back, so a focused
  element inside it loses focus, and iframes and CSS animations in it restart.
  Only nodes that change order with their siblings are moved: a node that
  just shifts because items before it are added or removed stays in the
  page. Use keys on list items that can be reordered or filtered.
- A key only decides which node is reused. The node's attributes and
  children are then diffed like any other node's, so what it shows is always
  up to date, whether or not it depends on the key.
- A `createState` item is a good key: it keeps its identity when the array is
  reordered (`li({ skruvKey: todo }, todo.text)`). The key can also be
  mutated in place.
- **A key must be unique in the whole page**, not only among its siblings:
  skruv keeps one node per key. If the same key is rendered in two places
  (the same todo in an "All" and a "Starred" list), the last place takes the
  node and the first loses that item, with no error. Key the second place
  with an object of its own, e.g. one kept per item in a `WeakMap`:

  ```js
  const starredKeys = new WeakMap()
  const starredKey = (todo) => {
    if (!starredKeys.has(todo)) starredKeys.set(todo, {})
    return starredKeys.get(todo)
  }
  li({ skruvKey: starredKey(todo) }, todo.text)
  ```

### Skipping unchanged elements

Diffing a node is cheap, but a long list diffs every item on every render.
For elements whose content never changes once shown, add
`skruvRenderOnce: true` next to a `skruvKey`:

```js
ol(rows.map((row) => li({ skruvKey: row, skruvRenderOnce: true }, row.label)))
```

- It needs a `skruvKey`; rendering it without one throws a `TypeError`.
  The key makes sure a skipped element shows the item it was rendered for:
  without one, elements are matched by position, so a reused element could
  keep another item's content. For an element outside a list, any object
  works (`const footerKey = {}`).
- The first render into the element renders it as usual: a new element, one
  that replaces an element with another tag, or one taken over from
  server-rendered HTML. So does a render with another key.
- After that, a parent's render with the same key leaves the element, its attributes and its
  children as they are, so nothing in it is diffed. Its own async children
  still update it, and a keyed element still moves. When one of them yields,
  the element is diffed like any other, which removes children another
  library added to it; give that library its own element with
  `skruvExternalChildren` (see [Attributes](#attributes)).
- To show new content, give it a new key (e.g. a new object for a changed
  row), or leave the flag off while it can change. A key changed in place
  (a `createState` item whose fields you assign) is the same key, so the
  change is not shown. Event
  handlers keep the functions from the first render, so read live state in
  them rather than values captured at render time.
- Async components in the skipped part of a new tree are stopped at once;
  the ones from the first render keep running.

### Skipping unchanged rows (`utils/memo.js`)

A list generator yields every row again when one item changes, and each row
is diffed. For rows built from `createState` items, wrap the row function in
`memo`: a row is then built again only when its item (or anything in it)
changed, and render skips the others without diffing them.

```js
import { memo } from "skruv/utils/memo.js"

const row = memo((todo, editing) =>
  li(
    { skruvKey: todo, class: todo.done && "done" },
    editing ? input({ value: todo.text }) : todo.text,
  ),
)

const list = async function* () {
  for await (const s of state) {
    yield s.todos.map((todo) => row(todo, s.editingId === todo.id))
  }
}
```

- The first argument must be a `createState` object or array; any other
  value builds the row on every call. A change at or below it (`todo.done =
  true`) rebuilds that row only. `versionOf(item)` from `utils/state.js` is
  the counter this compares.
- Anything else the row shows is passed as more arguments, compared with
  `===` (`s.editingId === todo.id` above; an id, because state holds
  copies, not references, see [State](#state-utilsstatejs)). Do not read
  other state inside the row function: a change there does not rebuild the
  row.
- A row function with no extra arguments can be passed to `map` directly
  (`s.todos.map(row)`): the index and the array that `map` adds are
  dropped, since they change with the list, not with the row.
- Event handlers come from the build that made the row, so read state
  through the item in them (`todo.done`), not from copies taken when it was
  built.
- A row may contain async components (async generators, promises): they
  keep running and update the row in place, and the row is still skipped.
  A plain function component in it is called again on every render, so
  such a row is diffed every time.
- Each `memo` call has its own cache, so one item can have different rows
  in different lists.
- Unlike `skruvRenderOnce`, a changed item is shown: there is no stale
  content to manage.
- Measured in Chromium with 10,000 rows (median of 5):

  |                                                                              | without `memo` | with `memo` |
  | ---------------------------------------------------------------------------- | -------------- | ----------- |
  | A list only (one generator, a row of 3 elements): toggle 1 row               | 293 ms         | 25 ms       |
  | A todo app (list, filter and counter generators, localStorage): toggle 1 row | 414 ms         | 69 ms       |
  | The same app: update every 10th row                                          | 427 ms         | 137 ms      |
  | The same app: reverse                                                        | 1,012 ms       | 657 ms      |

  With `memo`, the remaining time is each generator walking the whole list
  (filter, map, the counter, saving to localStorage) and the browser moving
  elements; the rows themselves are not diffed.

### Rows that update themselves

With `memo`, a change to one item still runs the list generator, which maps
every item. To update only that row, let the list wake only when items are
added, removed or moved (`shallow`), and let each row follow its own item
(`follow`):

```js
import follow from "skruv/utils/generators/follow.js"
import { memo } from "skruv/utils/memo.js"
import { shallow } from "skruv/utils/state.js"

const row = memo(
  (todo) =>
    li(
      { skruvKey: todo },
      // built again whenever the todo changes; stops when the row is removed
      follow(todo, (t) => [
        // attributes first: merged into the li's own
        { class: t.done && "done" },
        label(
          input({
            type: "checkbox",
            checked: t.done,
            onchange: () => {
              todo.done = !todo.done
            },
          }),
          t.text,
        ),
      ]),
    ),
  // the row follows its todo itself: a change to it does not build it again
  { follows: true },
)

const list = async function* () {
  for await (const todos of shallow(state.todos)) yield todos.map(row)
}
```

- Toggling a todo renders only its row: the list generator does not run,
  and no other row is touched.
- Adding, removing or moving todos wakes the list. Rows keep their
  elements and what they follow; a row removed and shown again starts
  following anew.
- A state item has its value at once, so `follow` builds a new row's
  content while syncify walks the list: the row is complete, attributes
  included, when it first renders, and is not rendered again until its
  todo changes.
- `follow(source, build)` shows `build(value)` for every value of `source`.
  What it builds may start with attributes for the element it is in (see
  [Elements](#elements)). Keep `skruvKey` on the element itself: the list
  needs it before the row's first value.
- `{ follows: true }` tells `memo` the row shows its item's changes itself,
  so only the row's other arguments build it again. Without it, a changed
  todo's row is built again (and starts following again) at the list's
  next change.
- An async generator component that loops over `untilAborted(todo, signal)`
  works too, but costs more to start and to stop than `follow`.
- Other subscriptions still see every change: a counter that loops over
  `state` (`${s.todos.filter(…).length} left`) runs on every toggle. The
  skill's "Very long lists" app keeps the counter, the filter and saving
  off a toggle too.
- Measured in Chromium with 10,000 rows (median of 5):

  |                       | `memo`   | rows that update themselves |
  | --------------------- | -------- | --------------------------- |
  | create                | 1,071 ms | 1,009 ms                    |
  | toggle 1 row          | 38 ms    | 12 ms (one frame)           |
  | update every 10th row | 84 ms    | 79 ms                       |
  | swap 2 rows           | 241 ms   | 289 ms                      |
  | reverse               | 719 ms   | 718 ms                      |
  | remove first row      | 328 ms   | 329 ms                      |
  | clear                 | 120 ms   | 146 ms                      |

  Single runs vary by about 10 %. Measured more carefully (75 rounds
  each, garbage collected before each), creating 10,000 rows that update
  themselves took 7 % longer than `memo` rows, and clearing them 11 %
  longer (about 1.4 µs per row): each row keeps a subscription to its item. Use it when single items change often in a long list; `memo` alone
  is simpler and enough for most lists.

## Component lifecycle

There is no mount/unmount API.

- For setup, use `skruvAfterCreate`; for cleanup, `skruvOnRemove`. It is
  called after skruv removes the element or an ancestor of it (its slot now
  renders something else, or its list item is gone). A keyed element that
  moves is not removed. A keyed element that is removed and shown again later
  (e.g. by a filter) has had `skruvOnRemove` called, and `skruvAfterCreate`
  does not run for it again.
- Async components (async generator functions and async functions) are
  called with an `AbortSignal`. It aborts as soon as the component is no
  longer used: its element is removed, or its parent yields a tree without it
  (a component written inline in the parent is a new one on every yield).
  Pass the signal to `fetch`, and iterate state with
  `untilAborted(state, signal)` (`utils/generators/untilAborted.js`), so the
  `for await` loop ends, and `try { … } finally { … }` runs, at once:

  ```js
  const Clock = async function* (signal) {
    try {
      for await (const s of untilAborted(state, signal)) yield p(s.time)
    } finally {
      // cleanup
    }
  }
  ```

  Without `untilAborted`, a generator waiting on state is stopped at its next
  update. A component that already finished on its own (it returned, or its
  promise resolved) is not aborted. Async iterables and promises given
  directly (not as functions) get no signal; iterables are closed with
  `return()`.
- A function component that was stopped starts again, with a new signal,
  when an enclosing async source yields it again (e.g. a module-level
  component that is hidden and shown again).
- An inline component in a list item is a new one on every yield of the
  list: the new one is started and the one it replaces is stopped. In long
  lists, use a module-level component (`li({ skruvKey: t }, Badge)`), which
  is only started once.
- JSX calls function components itself, with their props as the first
  argument, so `<Clock />` gets props, not a signal. The generator it returns
  is closed with `return()` and stops at its next update. To get a signal,
  pass the function as a child: `{Clock}`.
- For connect/disconnect callbacks that also cover DOM changes made outside
  skruv, use a custom element (`connectedCallback`/`disconnectedCallback`).

## State (`utils/state.js`)

`createState(object)` returns a proxy. Change it with normal code
(assignment, `delete`, `push`, `splice`, …) and subscribe with `for await`:

```js
const state = createState({ todos: ["Write todos"] })

async function* todoList() {
  for await (const todos of state.todos) {
    yield ol(todos.map((todo) => li(todo)))
  }
}

h1(state.todos.getGenerator(0)) // a single value as a child
state.todos.unshift("Another one") // updates both
```

- A subscription gets the current value first, then a new value after each
  change in that object or below it. Several synchronous changes arrive as one
  update.
- `shallow(value)` (from `utils/state.js`) subscribes to a state object's or
  array's own changes only: a key added, removed or given another value, or
  for an array, items added, removed or moved. Changes inside the items do
  not wake it: `for await (const todos of shallow(state.todos))` runs on
  `push`, `splice` or `sort`, not on `todo.done = true`. See
  [Rows that update themselves](#rows-that-update-themselves).
- `getGenerator(key)` subscribes to one value, e.g. as a child
  (`h1(state.todos.getGenerator(0))`), or to a key whose type can change. It
  gets `state[key]` first, then again whenever `state` changes, except that a string, number or other primitive that did not
  change is not repeated (another key changed). An object or array is given
  again on every change, since it may have changed inside.
- Subscriptions run until you `break` out of the loop. In a long-running server,
  don't start them per request (see [SSR](#server-side-rendering)).
- Assigning an object or array to a key updates the existing one in place, so
  existing subscriptions keep working. Array items keep their identity when the
  array is reordered (`splice`, `sort`, …).
- **State holds values, not references to other state.** Assigning a state
  object to another key, or pushing it into another array, stores a copy
  (onto a key that already holds an object, its fields are copied into that
  object): after `state.editing = todo`, `state.editing === todo` is `false`
  and changing one does not change the other. JSON has no references either,
  so state saved and loaded again behaves the same. To point at an item,
  store its id or index (`state.editingId = todo.id`) and compare that. The
  copy is useful for drafts: `state.draft = todo`, edit `state.draft`, then
  `Object.assign(todo, state.draft)` to keep the changes.
- Only plain objects and arrays are reactive, including ones made in another
  realm (an iframe, or JSON from `fetch` during SSR). Other values (Dates, Maps, Sets,
  class instances, …) are stored as they are, and changes inside them are not
  noticed; assign a new value instead. Storing a Map, Set or class instance logs
  a console warning.
- `state.toJSON` is a plain copy, and `JSON.stringify(state)` works.
- Limits: `getGenerator` and `toJSON` can't be used as keys, symbol keys are
  dropped from nested objects, the root object can't be replaced, and a key that
  changes type (e.g. array → `null` → array) breaks loops over its old value
  (they get no more updates; a console warning reports it). Subscribe through
  the parent or `getGenerator(key)` if a value can change type.
- In TypeScript, assign objects and arrays with `setState(state, "key", value)`;
  plain `=` only type-checks for primitive values.

## Async components (`utils/syncify.js`)

`syncify(tree)` returns a copy of the tree in which async generators, promises
and functions are replaced by their latest result (`null` until the first one;
a state subscription, `getGenerator` or `follow` of state has its first
result at once, so it is in the first render).
When a new result arrives, only that part of the page is re-rendered: the
element that holds the result is diffed, but its other children are skipped
when they have not changed (each async part re-renders itself when it yields).
Calling `render(dom)` yourself diffs the whole tree again.

- Attribute values can be async too: the attribute follows the source (see
  [Attributes](#attributes)).
- Event handlers, `skruvAfterCreate`, `skruvOnRemove`, `skruvOnError` and
  the attributes of custom elements are kept as functions; other functions
  are components. Async ones are called with an
  `AbortSignal` (see [Component lifecycle](#component-lifecycle)), others
  with no arguments.
- Each async source runs once, even if it appears in several places or a
  parent generator yields it again: every place shows its latest result.
  Function components are called again whenever an enclosing async source
  yields. Syncifying the same tree again reuses the results.
- `hydrationPromise` resolves when the first results are in. In the browser
  you can render right away; async parts fill in as they resolve. Await it
  before `render` only when the first render must be complete: on the server
  (so the response is the whole page), when taking over server-rendered HTML
  (so it is not replaced by a half-empty page), or in tests. It resolves once
  per page load; `reset()` starts over with a new `hydrationPromise`. Read it
  through the import (`import { hydrationPromise }` stays current); a copy
  kept from before `reset()` never resolves.

### Errors in async components

When an async generator throws or a promise rejects, the nearest element
around it with `skruvOnError` handles the error: what the handler returns
(a vnode, text, or `null` for nothing) is shown in place of the failed part,
and the error counts as handled. Put one on the element that holds a
component to handle only that component, or on `body` for the whole page:

```js
main(
  { skruvOnError: (error) => p({ role: "alert" }, `Could not load: ${error}`) },
  Todos,
)
```

- A source that fails does not hold up `hydrationPromise`, so the rest of the
  page renders.
- Without a `skruvOnError` above it, the failed part keeps what it showed
  last, and the error is thrown again as an unhandled rejection, so it is
  reported. On the server (`renderBundle`, `skruv-ssr`) that fails the render.
- A source shown in several places is handled in each place by the nearest
  `skruvOnError` above that place. If any place has none, that place keeps
  what it showed last and the error is thrown again as an unhandled
  rejection; the places with a handler still show their fallback.
- If the handler itself throws, the failed part keeps what it showed last
  and the handler's error is thrown as an unhandled rejection instead.
  Hydration does not wait for it either way.
- The handler runs once. A failed source has ended: yielding the same
  component again, even into a new element, shows its fallback and does not
  run it. To try again, yield a new function that returns a new generator,
  e.g. from a parent generator that creates the wrapper on each pass:

  ```js
  async function* Retrying() {
    for await (const s of state) {
      yield div(async function* (signal) { yield* Chart(signal) })
    }
  }
  ```

  (A component that was removed, not failed, does start again when it is
  yielded again.)
- Errors thrown by plain (not async) function components are not caught;
  they throw from `syncify` or from the yield that called them.

## Scoped CSS (`utils/css.js`)

`` css`...` `` returns a class name; `cssTextGenerator` yields the CSS of all
such stylesheets, each wrapped in a native `@scope` rule for elements with its
class (`:scope` is the element itself). Put `style(cssTextGenerator)` in the
head and the class on an element. Needs `@scope` support: Chrome/Edge 118,
Safari 17.4, Firefox 146.

`skruv-bundle` minifies the CSS in `` css`…` `` templates (and in templates
tagged with a `/*css*/` comment) at build time. A template it cannot minify
is left as written, with a build warning; the app works either way. It finds
the templates with a small scanner rather than a full parser, and the
scanner reads JSX text as if it were code. In files with JSX this means:

- A `` css`…` `` later on the same line as a JSX closing tag (`</p>`), or as a
  `'` or `"` in JSX text, is not found, so it is not minified. Start the
  template on a new line.
- A lone backtick in JSX text pairs with the next backtick in the file, so
  later templates are not found, and code between two backticks can be
  taken for a template (it is then usually left as written, with a warning).
  Write the backtick as ``{"`"}``.
- Visible text such as ``<p>use css`color: red`</p>`` is taken for a
  template. It cannot contain braces in JSX, so it is not valid CSS and is
  left as written, with a warning.

## Generator helpers (`utils/generators/`)

| Helper                                            | Description                                                                                                                                                            |
| ------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `addLoader(component, loader, ms = 300, signal?)` | Shows `loader` if `component` has not yielded after `ms`. Give the loader `skruvFinished: false`. See the [loader example](./examples/loader/index.js) and below.      |
| `combineGens(...gens)`                            | Yields the latest value of every generator whenever one of them yields. Ends when they all have ended.                                                                 |
| `combineGensSettled(...gens)`                     | Like `combineGens`, but only once every generator has yielded (any value, including `0` and `""`).                                                                     |
| `waitPromise(ms, value?)`                         | A promise that resolves with `value` after `ms`.                                                                                                                       |
| `waitGen(ms, value)`, `interval(ms, value)`       | Yield `value` once after `ms`, or `ms` after each `next()`.                                                                                                            |
| `fromCallback(setup)`                             | Turns a callback-based source into an async generator. See below.                                                                                                      |
| `untilAborted(iterable, signal)`                  | Iterates `iterable` until `signal` aborts, then ends the loop at once and closes the source (e.g. a state subscription).                                               |
| `follow(source, build)`                           | Shows `build(value)` for every value of `source`; closed (with `source`) when its element is removed. See [Rows that update themselves](#rows-that-update-themselves). |

Ending any of them early (`break`, `return()`, or `untilAborted` when a
component is removed) clears their timers at once and closes the sources of
`combineGens` and `combineGensSettled` (so state subscriptions are
released). If one of their sources throws, the others are closed and the
error is thrown to the consumer. An async generator source closes at its next
`yield`: one in the middle of an `await` (a `fetch`, a timer) finishes that
step first, unless it stops on an `AbortSignal`.

`addLoader` calls `component` with an `AbortSignal` that aborts when the
loader ends (it is closed when its element is removed) or when `signal`
aborts. A component waiting on state stops at once only through `signal`, so
pass the enclosing component's signal on:

```js
const Loaded = async function* (signal) {
  yield* addLoader(Todos, div({ skruvFinished: false }, "Loading"), 300, signal)
}
```

`fromCallback(setup)` calls `setup(callback, done, signal)` on the first
`next()`:

- every value passed to `callback` is yielded, in order; values that arrive
  while the consumer is busy are queued, not dropped;
- `done()` ends the iteration after the queued values, and `done(error)` then
  throws `error` to the consumer;
- `signal` aborts when the iteration ends (by `done`, `break`, `return()` or
  `untilAborted`), so listeners and requests given it are removed. `setup` may
  also return a cleanup function, called at the same time.

```js
const resize = fromCallback((push, done, signal) => {
  addEventListener("resize", () => push(innerWidth), { signal })
})
```

`channel`, `fetcher` and `router` (for a PostgREST backend) have moved to
[`experimental/`](./experimental/README.md) in the repository and are no
longer published.

## JSX

Set `jsxImportSource` in `tsconfig.json`:

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "skruv" } }
```

- `skruv` uses HTML names (`class`, `for`, `onclick`); `skruv/react` uses
  React names (`className`, `htmlFor`, `onClick`, `strokeWidth`) and converts
  them. With `skruv/react`, `onChange` listens for `input`, as in React.
- Attributes, event handlers and component props are type-checked, and JSX
  expressions are typed as skruv content (`JSX.Element`). Children are checked
  to be renderable (no plain objects or symbols), but not against the element's
  content model: every JSX expression has the same type, whatever its tag.
  Type a component's `children` prop as `JSXChildren` (from
  `skruv/utilityTypes`) to pass it on to an element.
- Function components are called with `(props, children)`.
- Build with `skruv-bundle index.tsx index.min.js` (`skruv-bundle-react` for
  React names). The `tsconfig.json` setting takes precedence over the
  bundler's and over esbuild's `--jsx-import-source`.
  - Requires `esbuild-wasm`
- `@skruv/jsx` and `@skruv/jsx-react` are deprecated: switch `jsxImportSource`
  to `skruv` or `skruv/react`.

## Server-side rendering

- `skruv-ssr app.min.js` runs an HTTP server that renders the app for each
  request; `skruv-ssr-dev app.ts app.min.js` also rebuilds on changes and
  reloads the page.
- `skruv-ssg https://example.com/ app.min.js index.html` renders one page to a
  file. The location comes first: anything but an http(s) URL there, or a
  bundle it cannot read, stops it with the usage.
- The servers listen on `$PORT` (default 8000) on every interface; set
  `$HOST` (e.g. `HOST=127.0.0.1`) to listen on one address only. They print
  the address once they listen, and exit with a message if they cannot
  (e.g. the port is in use).
- The page's `location` is the request's path and query on
  `--origin=https://example.com` (default `http://localhost:$PORT`), never on
  the `Host` header the client sends, which anyone can set: links and
  `fetch(new URL(path, location))` on the server can only point at the
  origin you chose. Set `--origin` to the site's public address in
  production. A request target that is not a path (`GET http://other/ …`) is
  a 400.
- The app must `await hydrationPromise` before `render` and
  `export default` a function that does so. See
  [examples/ssr/index.js](./examples/ssr/index.js) and the
  [SSR walkthrough](./examples/ssr/README.md).
- **The page needs the app's script, and only the tree puts it there.** The
  servers set `globalThis.skruvSSRScript` to the bundle's source. Render it
  as the last child of `body`:
  `!!globalThis.skruvSSRScript && script({ type: "module" }, globalThis.skruvSSRScript)`.
  In the browser that child is `false`, so the first render removes the
  script element, which has already run. Without it the server sends a
  complete page that never becomes interactive, with no error. To load the
  bundle as a file instead, render `script({ type: "module", src: "/app.min.js" })`
  and serve the file from another server.
- Data the app loads during the render is in the page's HTML, but not in the
  browser's state: the browser loads it again after taking over. To send it
  along, keep it in state, add the state to the page as JSON once
  everything has loaded, and start the browser's `createState` from that
  JSON. [`examples/ssr-data/`](./examples/ssr-data/README.md) shows how, and
  how the server knows when the state is complete.
- Each render runs in a new `node:vm` context: the app, skruv and the document
  are fresh for every request, nothing is shared between concurrent requests,
  and the context is garbage collected afterwards (timers it left are
  cleared). An error in one render fails that request (500), not the server.
- A render that has not finished after 10 seconds fails (a 500 from
  `skruv-ssr`, an error from `skruv-ssg`) and its context is released.
  Change it with `--render-timeout=<duration>` on any of the three commands,
  e.g. `--render-timeout=30s` or `500ms`; `0` turns it off.
- Each render's context has minidom's DOM plus the server's own `console`,
  `fetch`, `Headers`, `Request`, `Response`, `URLSearchParams`, `TextEncoder`,
  `TextDecoder`, `AbortController`, `AbortSignal`, timers, `queueMicrotask`,
  `structuredClone`, `atob`, `btoa`, `crypto` and `performance`. Objects these
  return belong to the server's realm, not the page's, so on the server they
  fail checks against the page's own built-ins:
  `(await res.json()).constructor === Object` and
  `new TextEncoder().encode(s) instanceof Uint8Array` are `false`.
  `res instanceof Response` works, because `Response` is the server's too.
  `createState` accepts such objects and arrays like any other. Where your own
  code checks identity, copy the data into the page's realm first, e.g.
  `JSON.parse(JSON.stringify(data))`.
- The bundle must be self-contained (built with `skruv-bundle`) and must not
  use top-level await. These commands need `esbuild-wasm` (an optional peer
  dependency), which turns the bundle into a script once at startup.
- `skruv-bundle` builds a single file and inlines every `import()` whose path
  is a literal (`import("./chart.js")`, `import("https://…")`). Such a part,
  e.g. `div(() => import("./chart.js").then((m) => m.default()))`, is in the
  bundle: it renders on the server like any other part, and it is not loaded
  lazily in the browser either.
- A dynamic import that is still in the bundle (a computed path, such as
  `const url = "./chart.js"; import(url)`, or one marked external when you
  build the bundle yourself) is not run on the server. It fails with an error
  that has `skruvSSRSkipped: true`, which `syncify` treats as "no result": the
  part is left empty, hydration does not wait for it, and the browser loads it
  after hydration. `skruv-bundle` does not build that module: build and serve
  it yourself. Its path is resolved against the script that imports it: the
  bundle file when the page loads it with `<script src>`, but the page's URL
  when the bundle is inlined, as in pages from `skruv-ssr` and `skruv-ssg`
  (`globalThis.skruvSSRScript`). Code that awaits such an import itself can
  check `globalThis.isSkruvSSR` first.
- `utils/renderBundle.js` exports `compileBundle` and
  `renderBundle(bundle, url, { timeout })`, to render a bundle from your own
  server (`renderBundle` returns `{ body, status, headers }`; `status` is not
  in `headers`). Build `url` from a fixed origin, not from the `Host` header
  (`requestURL(req.url, origin)` does that; `respond(req, res, bundle, {
  origin, timeout })` is the whole request handler of `skruv-ssr`).

### minidom (`utils/minidom.js`)

A DOM for rendering HTML on the server and for checking skruv's output in
tests. It is not a browser emulation. Events exist so that tests can call the
app's handlers: `dispatchEvent` calls the listeners on the element, then on
its ancestors. Propagation control, listener options and other browser
behaviour are not modelled; test those in a browser.

Importing it installs its globals (`document`, `Element`, `FormData`, …) and
sets `globalThis.isSkruvSSR`, so only import it in Node.

- Exports `toHTML(element, "", headers)` to serialize (headers from
  `skruvHeader` are collected in `headers`), `getDocumentElement()`, `reset()`
  for a new document and `Location`.
- What it provides: `childNodes` and the node methods skruv uses,
  attributes, `textContent` and `innerHTML`, the `value`, `checked`,
  `selected` and `muted` properties, `dispatchEvent` (with `new Event(…)` or
  a plain `{ type }`; there is no `.click()`), and `FormData` and form
  `reset()` for inputs, textareas and selects. `document.querySelector`
  returns `null`; walk `childNodes` instead.

## Testing

minidom runs the real app in Node with `node --test`, without a browser or
jsdom. Use it to test what the app renders: the HTML, whether nodes are
patched or replaced, and the state changes its handlers make. Test browser
behaviour (event propagation, focus, layout, browser APIs) in a browser, as
`scripts/browser-check.js` does for skruv itself:

```js
// counter.test.js: run with `node --test`
import "skruv/utils/minidom.js" // first: installs document, Event, … in Node
import assert from "node:assert/strict"
import { test } from "node:test"
import { elementFactory, render } from "skruv"
import { createState } from "skruv/utils/state.js"
import { hydrationPromise, syncify } from "skruv/utils/syncify.js"

// The app (in a real project, import its tree and state from your module)
const { html, body, button, p } = elementFactory
const state = createState({ count: 0 })
const tree = html(
  body(
    p(async function* () {
      for await (const s of state) {
        yield `Clicked ${s.count} times`
      }
    }),
    button({ onclick: () => state.count++ }, "Click"),
  ),
)

// A change re-renders after a chain of microtasks; one macrotask waits for all
const settle = () => new Promise((resolve) => setTimeout(resolve))

test("clicking the button updates the text", async () => {
  render(syncify(tree))
  await hydrationPromise
  await settle()
  const [text, btn] = document.documentElement.childNodes[0].childNodes
  assert.equal(text.textContent, "Clicked 0 times")

  btn.dispatchEvent(new Event("click")) // minidom elements have no .click()
  await settle()
  assert.equal(text.textContent, "Clicked 1 times")
  assert.equal(state.count, 1)
})
```

- Import minidom before the app, so the app's module code runs against it.
- Find elements by walking `childNodes` (`querySelector` returns `null`), or
  check the whole page with `toHTML(getDocumentElement())`.
- Comparing elements with `===` before and after a change shows whether skruv
  patched a node in place or replaced it.
- `node --test` runs each file in its own process. Within a file, `reset()`
  from minidom and from `syncify.js` start a fresh document and hydration.
- More examples: `tests/render.test.js`, `tests/syncify.test.js` and
  `tests/keys.test.js`.

## TypeScript

The package ships `.d.ts` files, so `tsc --checkJs` and editors check your code
without a build step. Element types, `State` and `Syncified` can be imported
from `skruv/utilityTypes`. Custom events can be typed for all elements:

```ts
// custom-events.d.ts
export {}
declare module "skruv/utilityTypes" {
  interface SkruvCustomEventMap {
    "todo-added": CustomEvent<{ id: number }>
  }
}
```

- Free-text attributes accept strings and numbers (`height: 10`,
  `rows: 3`), as skruv writes every value as text. Attributes with a fixed
  set of values (`dir`, `autocapitalize`, …) accept only those values.
- The globals skruv sets, `isSkruvSSR` and `skruvSSRScript`, are declared
  (as `boolean | undefined` and `string | undefined`), so
  `globalThis.isSkruvSSR` type-checks without a declaration of your own.
- In strict mode, type empty arrays given to `createState`, or they are
  `never[]`: `createState({ todos: /** @type {Todo[]} */ ([]) })`.

## liten (`skruv/liten`)

A separate, smaller (about 0.5 kB) renderer with its own API and no async
components or SSR. See [liten/README.md](./liten/README.md). It was previously
published as `@skruv/liten`, which is now deprecated.

## AI coding agents

skruv ships an [Agent Skill](https://agentskills.io) for coding agents in
[`skills/skruv/SKILL.md`](https://github.com/skruv/skruv/blob/HEAD/skills/skruv/SKILL.md): the app pattern, testing
with minidom, server-side rendering, and the mistakes an agent is likely to
make. It is plain Markdown, so you can read it too. Each skruv release ships
the skill written for that release.

To make it available to your agent, sync it from your installed packages with
the [`skills`](https://www.npmjs.com/package/skills) command, which finds the
agents you use and installs the skill where each one looks for it:

```sh
npm install -D skills
npx skills sync -y
```

Or point your agent at `node_modules/skruv/skills/skruv` yourself, for
example by linking it into the folder your agent reads skills from.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). `npm run pre-release` builds, tests,
lints and type-checks everything; commit the files it regenerates.

## Linting and type-checking without native binaries

skruv lints and type-checks with WebAssembly builds of Biome and TypeScript, so
no platform-specific binaries are installed. Two small scripts drive them; copy
them into a `scripts/` folder in your project if you want the same (both treat
the folder above the script as the project root):

- [`scripts/tsc.js`](./scripts/tsc.js) runs `tsc` from
  `@typescript/typescript-wasip1-wasm` under Node's WASI.
- [`scripts/biome.js`](./scripts/biome.js) does what `biome ci` (and with
  `--write`, `biome check --write`) does, using `@biomejs/wasm-nodejs` and
  your `biome.json`. It reports unformatted files without a diff.

They are stopgaps until Biome and TypeScript ship WebAssembly CLIs, and are not
part of the package's API.
