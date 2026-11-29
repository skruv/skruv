![skruv](./icon.svg)

# skruv

No-dependency, no-build, small JS view-library/framework-ish-thing.

[Features](#features) • [Examples](#examples) • [Docs](#docs) • [Contributing](#contributing)

[Github](https://github.com/skruv/skruv) • [NPM](https://npmjs.com/skruv)

## Features

- No dependencies
- Small:
  - [Smallest framework in krausest benchmarks](https://krausest.github.io/js-framework-benchmark/index.html)
  - One ~350-line file (including comments)
  - ~1.5 kB minified and brotli-compressed (~3.8 kB minified)
- Usable without bundling/compilation/transpilation
- Supports HTML, SVG, MathML, Atom feeds and sitemaps
  - Types that validate attributes, children and event handlers for every element, custom elements included
- [Plenty fast enough: faster than react and angular, comparable to svelte or preact](https://krausest.github.io/js-framework-benchmark/index.html)
- [Works with web components](https://github.com/webcomponents/custom-elements-everywhere/pull/2231)
- Optional helper utilities for
  - State management (`state.js`)
  - Async generators or promises as components (`syncify.js`)
  - SSR/SSG without jsdom/puppeteer (`minidom.js`)
  - CSS scoping (`css.js`) (will be replaced with the native <https://caniuse.com/css-cascade-scope> when browsers support it)
  - Small async-generator helpers: loaders, combining, timers (`utils/generators/`)
  - JSX, with HTML or React-style attribute names (`skruv/jsx-runtime`, `skruv/react/jsx-runtime`)
  - Bundling/minification (`bundle.js`, requires esbuild)

## Examples

### Basic todo-list (with state, css scoping and syncify)

{% include_relative examples/todo/index.md %}

This example runs directly from the source files — no build step required.
The `index.html` includes an import map that maps the bare package imports to
the source files of this repo, so the browser runs the exact code you would
run in Node (where the package's `exports` map resolves the same specifiers).
A bundled `index.min.js` can be regenerated with `npm run build-todo` (esbuild),
but the page does not need it. A JSX version of this example lives in
[examples/jsx](./examples/jsx) — it requires a one-time esbuild compile, see
the [JSX](#jsx) section.

```js
import { elementFactory, render } from "skruv"
import { css, cssTextGenerator } from "skruv/utils/css.js"
import { createState } from "skruv/utils/state.js"
import { syncify } from "skruv/utils/syncify.js"

const {
  html,
  head,
  title,
  meta,
  style,
  body,
  main,
  h1,
  form,
  input,
  button,
  ol,
  li,
  a,
} = elementFactory

const state = createState({ todos: ["Write todos"] })

const styles = css`
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }

  body {
    max-width: 40ch;
    margin: 0 auto;
  }

  form { display: flex; }
  input { flex: 1; }
  a { color: #9b9b9b; }
`

render(
  syncify(
    html(
      { lang: "en-US", class: styles },
      head(
        title(state.todos.getGenerator(0)),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(cssTextGenerator),
      ),
      body(
        main(
          h1(state.todos.getGenerator(0)),
          form(
            {
              onsubmit: (e) => {
                e.preventDefault()
                const todo = new FormData(e.currentTarget)
                  .get("todo")
                  ?.toString()
                if (todo !== undefined) {
                  state.todos.unshift(todo)
                }
                e.currentTarget.reset()
              },
            },
            input({ name: "todo" }),
            button("New!"),
          ),
          ol(async function* () {
            for await (const todos of state.todos) {
              yield todos.map((todo, i) =>
                li(
                  `${todo} `,
                  a(
                    {
                      href: "#",
                      onclick: (e) => {
                        e.preventDefault()
                        todos.splice(i, 1)
                      },
                    },
                    "x",
                  ),
                ),
              )
            }
          }),
        ),
      ),
    ),
  ),
)
```

**Using skruv from npm without a build?** Serve your page over http(s) and add an import map that maps the same bare specifiers to the package's files:

```html
<script type="importmap">
  { "imports": {
      "skruv": "./node_modules/skruv/skruv.js",
      "skruv/utils/": "./node_modules/skruv/utils/"
  } }
</script>
<script type="module" src="./app.js"></script>
```

The trailing-slash entry maps every `skruv/utils/...` subpath (`state`, `syncify`, `css`, `minidom`, `ssr`, `ssg`, …) in one line, and both paths are real files in the published package. In Node the same specifiers resolve through the package's `exports` map — so one source file works in both, with no build step.

### The same app with just the core library

It does mostly the same thing, with these differences:

- Uses a plain object as state and calls `doRender` after each state change, instead of the reactive `createState` proxy
- Sets the css directly in a style element instead of getting a scoped class
- Uses a plain `map` for the list instead of `syncify` with an async generator

{% include_relative examples/todo-core/index.md %}

```js
import { elementFactory, render } from "../../skruv.js"

const {
  html,
  head,
  title,
  meta,
  body,
  main,
  h1,
  form,
  input,
  button,
  ol,
  li,
  a,
  style,
} = elementFactory

const state = {
  todos: ["Write todos"],
}

const styles = /* css */ `
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }

  body {
    max-width: 40ch;
    margin: 0 auto;
  }

  form { display: flex; }
  input { flex: 1; }
  a { color: #9b9b9b; }
`

const doRender = () =>
  render(
    html(
      { lang: "en-US" },
      head(
        title(state.todos[0]),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(styles),
      ),
      body(
        main(
          h1(state.todos[0]),
          form(
            {
              onsubmit: (e) => {
                e.preventDefault()
                const todo = new FormData(e.currentTarget)
                  .get("todo")
                  ?.toString()
                if (todo) {
                  state.todos.unshift(todo)
                }
                e.currentTarget.reset()
                doRender()
              },
            },
            input({
              name: "todo",
            }),
            button("New!"),
          ),
          ol(
            state.todos.map((todo, i) =>
              li(
                `${todo} `,
                a(
                  {
                    href: "#",
                    onclick: (e) => {
                      e.preventDefault()
                      state.todos.splice(i, 1)
                      doRender()
                    },
                  },
                  "x",
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
doRender()
```

## Docs

### Rendering

`render(tree, container?)` is the core of skruv. It writes a tree built with
`elementFactory` into the DOM, and on every later call patches the existing DOM
in place (keyed children are moved, unchanged keyed children are skipped).

- **The tree's root element _is_ the container.** It is updated in place, so its
  tag must match the container's (otherwise the container is replaced).
- **The container must be connected to a parent:** rendering into a detached
  element throws `No parent to render to` (the reconciler anchors on the
  container's parent node).
- **Default container is `document.documentElement`** — a full-document render
  where the tree is the single source of truth for the whole document. On
  first render any pre-existing node that is not in the tree is removed:
  the `<script>` that loaded the app (harmless, it already ran), but also
  deferred scripts, third-party snippets or anything a host page injected.
  To embed skruv in a page it doesn't own, pass a container:
  `render(div(...), document.getElementById("app"))` only reconciles inside
  that element.

### Elements

`elementFactory` hands out an element function for any property name:
`const { div, p, "my-widget": myWidget } = elementFactory`. Calling one returns
a plain vnode. The first argument is the attributes when it is a plain object;
everything else is children:

- strings and numbers become text, `true`/`false`/`null`/`undefined` render
  nothing, arrays are flattened
- async generators, async generator functions, promises and functions are
  supported as children/attribute values when the tree goes through
  [`syncify`](#syncifyjs)

Built-in support (and typings) for HTML, SVG, MathML, Atom feeds
([why not RSS?](https://nullprogram.com/blog/2013/09/23/)) and sitemaps.
`svg`, `math`, `feed`, `urlset` and `sitemapindex` switch the namespace of
their subtree; `foreignObject` switches back to HTML. Elements that exist in
several namespaces are prefixed with their type: `svgA` `svgScript`
`svgStyle` `svgTitle` `atomTitle` `atomLink` `atomSummary` `atomSource`.

#### Custom elements

Any tag name containing a dash is a custom element:

```js
const { body, "user-card": userCard } = elementFactory

render(
  body(
    userCard(
      { name: "Ada", "data-id": "42", user: { id: 42, roles: ["admin"] } },
      "child content",
    ),
  ),
)
```

- Every attribute except `on*` handlers is set **both as a property and as an
  attribute** on custom elements (the attribute holds the string form), so rich
  data such as the `user` object above reaches the element's property setter
  intact.
- Types: custom elements accept any attribute (the standard HTML ones are still
  checked), events and any HTML content as children, and can be used anywhere
  flow or phrasing content is allowed.

#### SSR helper elements

`skruvComment` (an HTML comment), `skruvText` (raw output) and
`skruvHeader({ name, value })` (an HTTP response header; the special name
`status` sets the HTTP status) are transformed on the server rather than
emitted as tags. `skruvText` is useful for raw output at the root, like a
`robots.txt` or JSON. As _children_ they are skipped in client-side rendering
and pruned from the hydrated DOM — the exception is a `skruvText` that is the
_root_ of a `render()` call, whose content the client renders into the
container. The full flow is in [examples/ssr/README.md](./examples/ssr/README.md).

### Attributes

**Event handlers (`on*`)** are diffed by function identity, not by source text.
The same function object keeps its listener across re-renders; a different
function object rebinds (the old listener is removed and the new one added);
dropping the attribute detaches the listener. So a handler defined inline in
the tree is a fresh closure on every render — it always sees the freshest
values, at the cost of being rebound each time — while a handler defined once
keeps its listener for the life of the node and must therefore read state that
is stable in identity and live in value (e.g. a `createState` proxy), never a
value frozen at definition time.

Any `on<name>` attribute listens for the event `<name>`, so custom events work
like built-in ones: `div({ "ontodo-added": (e) => … })` handles
`el.dispatchEvent(new CustomEvent("todo-added", { detail }))`. For typed
handlers, declare your custom events (see [Types](#types)).

**Boolean attributes** (`disabled`, `checked`, `open`, `required`, … — the 32
attributes the HTML standard defines as boolean, plus `credentialless`,
`disablepictureinpicture`, `disableremoteplayback` and the obsolete `declare`,
`noshade` and `nowrap`) are typed as `boolean`: `true` sets the attribute (as
`disabled=""`) and `false` removes it, both in the browser and in SSR output. In
HTML a boolean attribute is on whenever it is present, so any other value —
including the string `"false"` — would turn it on. Attributes where `"false"` is a
real value (`aria-*`, `spellcheck`, `contenteditable`, `draggable`,
`writingsuggestions`, `data-*`) are written as strings, so `"aria-expanded": false`
gives `aria-expanded="false"`.

**`checked` / `selected` / `value` / `muted`** set the DOM property _and_ the
attribute. For these the attribute is only the default (`defaultChecked`,
`defaultSelected`, `defaultValue`, `defaultMuted`) and the property is the live
state — for example, a `video` created with only the `muted` attribute would not
actually be muted. Omitting the key removes the attribute but leaves the
property alone — a checkbox the user toggled or text the user typed survives a
re-render that doesn't mention the key; re-adding the key re-applies both.
Passing an explicit `undefined` also assigns the property: harmless for
`checked`/`selected`/`muted` (it becomes `false`), but `value: undefined` sets the
literal string `"undefined"`. To clear a value pass `''` or omit the key.

**skruv-specific attributes:**

- `skruvKey`, `skruvKeyForce`: see [Keys](#keys).
- `skruvWaitForNotEmpty: true`: keep the old children until there are new
  children to render (prevents flicker when swapping one async source for
  another). Only use it on elements that should never be empty.
- `skruvFinished: false`: marks the result of an async task as incomplete (a
  loader, for example). Hydration does not count it as finished until a
  result without the attribute arrives. See `addLoader` under
  [Generator helpers](#generator-helpers).
- `skruvAfterCreate: (el) => {}`: called with the DOM element after it is
  created (scheduled with `setTimeout`, so after its attributes and children
  are in place). Useful for attaching other libraries. There is no removal
  counterpart; see [Component lifecycle](#component-lifecycle).

### Component lifecycle

skruv has no component objects, so there is no mount/unmount API. What you can
rely on:

- **Mount:** `skruvAfterCreate: (el) => {}` runs once the element is created
  and its attributes and children are in place.
- **Async components clean up in `finally`.** After each yield, syncify asks the
  renderer whether the component's element is still in the document. If it
  isn't, it stops the loop (calling the generator's `return()`), and the
  generator's `finally` block runs:

  ```js
  const clock = async function* () {
    const timer = setInterval(() => state.clock.now++, 1000)
    try {
      for await (const c of state.clock) {
        yield p(`${c.now}`)
      }
    } finally {
      clearInterval(timer) // runs once the component has been removed
    }
  }
  ```

  **Cleanup is lazy:** it happens at the component's _next wake after it was
  removed_. A generator that is waiting on `for await (… of state.clock)` keeps
  running until `state.clock` changes; it then runs its loop body once more and
  stops. A generator that never wakes again is never cleaned up. JavaScript
  cannot interrupt an async generator while it is awaiting, so skruv cannot end
  it earlier from the outside.
- **Under minidom (SSR, tests) async components are never cleaned up**, because
  minidom has no `isConnected`. Don't start long-lived work per request; see
  [SSG/SSR](#ssgssr) for the per-request `node:vm` server.
- **Known issue — swapping between two elements with the same tag:** the
  renderer reuses the DOM element, so an async component that rendered into
  it is not seen as removed. It is not cleaned up, and its next yield can
  re-render its old content over the new content. Give the element that holds
  the component a `skruvKey` (`div({ skruvKey: clockKey }, clock)`) or render the
  two branches with different tags, so the element is replaced instead.
- **Plain elements have no removal hook.** When you need exact connect/disconnect
  callbacks — timers, observers, third-party widgets — make the component a
  [custom element](#custom-elements): `disconnectedCallback` is called by the
  browser exactly when the element leaves the document, and skruv passes it
  data as properties.

  ```js
  class LiveClock extends HTMLElement {
    connectedCallback() {
      this.timer = setInterval(() => {
        this.textContent = new Date().toLocaleTimeString()
      }, 1000)
    }
    disconnectedCallback() {
      clearInterval(this.timer)
    }
  }
  customElements.define("live-clock", LiveClock)

  const { "live-clock": liveClock } = elementFactory
  render(body(liveClock()), document.body)
  ```

### Keys

`skruvKey` is an object or array that identifies an element across renders. A
primitive key throws: `skruvKey must be an object or array, got <type>: <value>`.

- **Matching:** on re-render, a child whose key matches a previous key reuses
  that DOM node — it is moved, not recreated — so focus, scroll position and
  third-party state survive reorders.
- **Skipping:** if the key is the _same object_ as in the previous render and
  all of its fields are unchanged, the node is skipped entirely (not even
  re-diffed). So any rendered content that can change must be a field of the
  key, or the skip leaves stale content. `skruvKeyForce: true` re-renders the
  node in place even when the key is unchanged.
- **External libraries:** a skipped node is untouched. To keep children that
  another library injects into a node, keep its key reference stable and its
  fields unchanged (any change re-renders the node and prunes children that are
  not in the tree).
- **With syncify:** `syncify` keeps `skruvKey` objects by reference through its
  deep copy, so matching and skipping work the same for generator-yielded
  subtrees. Key objects must only contain plain identity data.

For lists that reorder or filter, put an object `skruvKey` on each item.

### Types

skruv is written in JS with JSDoc types and ships `.d.ts` files, so editors and
`tsc --checkJs` validate your code without a build step.

- **Elements:** every element function validates its attributes (per-element
  attribute names and values, `data-*`, events) and which children it allows
  (e.g. `ul` only takes `li`, `script` and `template`).
- **Events:** handlers get the event's type with `currentTarget` typed as the
  element: `form({ onsubmit: (e) => … })` gets
  `SubmitEvent & { currentTarget: HTMLFormElement }`. Unknown `on*` names are
  rejected (so typos are caught); declare custom events once, in any `.d.ts` (or
  `.ts`) file in your project, to type them on every element:

  ```ts
  // custom-events.d.ts
  export {}
  declare module "skruv/utilityTypes" {
    interface SkruvCustomEventMap {
      "todo-added": CustomEvent<{ id: number }>
    }
  }
  ```

  Then `div({ "ontodo-added": (e) => e.detail.id })` is typed.
- **State:** reads are typed as `State<T>` — your shape plus `getGenerator`,
  `[Symbol.asyncIterator]` and `toJSON` on every level; `getGenerator(key)`
  yields the type of that key. TypeScript cannot type a property that reads
  as `State<X>` but accepts a plain `X` on write, so for object- or
  array-valued keys use `setState` (identical to `=` at runtime):

  ```js
  import { createState, setState } from "skruv/utils/state.js"

  /** @type {{ user: { name: string }, tags: string[], count: number, extra?: { a: number } }} */
  const initial = { user: { name: "Ada" }, tags: [], count: 0 }
  const state = createState(initial)

  state.count = 1 // primitive keys: plain assignment
  state.tags.push("new") // array writers accept plain values
  setState(state, "user", { name: "Grace" }) // object/array keys: setState
  setState(state, "extra", { a: 1 }) // keys added later: declare them optional
  ```

- **syncify:** `syncify(tree)` returns `Syncified<T>`: promises, generators
  and called functions become their result type `| null` (null until
  resolved); vnodes stay vnodes.
- `State`, `Syncified` and the element types can be imported from
  `skruv/utilityTypes`.

### state.js

`createState(object)` returns a reactive proxy of the object. Mutate it with
ordinary code (assignment, `delete`, `push`, `splice`, …) and subscribe with
`for await`:

```js
const state = createState({ todos: ["Write todos"], filter: "" })

// a component that re-renders on every change in state.todos
async function* todoList() {
  for await (const todos of state.todos) {
    yield ol(todos.map((todo) => li(todo)))
  }
}

// a single primitive value as a child or attribute
h1(state.todos.getGenerator(0))

state.todos.unshift("Another one") // wakes todoList and the h1
```

- **Subscribing:** `for await (const s of state)` (the root) or
  `for await (const t of state.some.path)` (a sub-object/array) yields the
  current value right away, then again after every change. `getGenerator(key)`
  does the same for a single key and returns a new subscription on every call.
- **Waking:** a mutation wakes its own level and all its ancestors (upward
  only). A root subscription wakes on every mutation anywhere; a sub-object
  subscription only on mutations inside that subtree. A synchronous burst of
  mutations is delivered as one update with the latest value, and a change that
  happens while your loop body is busy (e.g. awaiting) is never lost.
- **Ending a subscription:** subscriptions never end on their own. `break` out
  of the `for await` (or call `return()` on the iterator) to close it — this also
  releases a pending wait, so nothing keeps waiting for the next change. A
  running loop keeps the state reachable, so in long-lived processes (e.g. an
  SSR server building a tree per request) scope loops to the work's lifetime,
  or skip reactive state when a tree only renders once. Async components
  rendered through `syncify` are stopped for you once they have been removed,
  at their next wake (see [Component lifecycle](#component-lifecycle)).
- **Objects keep their identity:** `state.user = { name: "Grace" }` merges into
  the existing object (missing fields are deleted), so `state.user` stays the
  same proxy and subscriptions on it stay live.
- **Arrays keep their identity too:** `state.todos = [...]` updates the
  existing array in place, so loops over `state.todos` stay live and
  `state.todos = state.todos.filter(...)` keeps the surviving items.
- **Array items follow their data:** `splice`, `sort`, `reverse`, `shift` and
  `unshift` move the item proxies. A reference to `state.todos[1]` taken
  before a `splice` still points at the same item afterwards. Assigning a plain
  object to an index creates a new item; assigning a proxy from another part of
  the state **copies** it (state values are never aliased).
- **What is reactive:** only plain objects and arrays are wrapped. Dates, Maps,
  Sets, class instances, URLs, … are stored as-is, and changes inside them do
  not notify; assign a new value instead. Storing a Map, Set, class instance or
  null-prototype object logs a one-time console warning.
- **Snapshots:** `state.toJSON` (a property, not a method) is a detached, fully
  plain copy — no proxies, Dates kept as Dates — and `JSON.stringify(state)`
  works.
- **Limits:**
  - `getGenerator` and `toJSON` are reserved; a state key with one of those
    names cannot be read back (a console warning tells you).
  - Symbol keys are dropped from nested objects.
  - The root state cannot be replaced; reassign its keys instead.
  - A key that changes type (array → `null` → array) gets a new proxy, and loops
    on the old one go silent. Subscribe to the parent (or use `getGenerator`)
    for values that can change type.
  - An async generator component parked inside `for await (… of state)` can
    only be ended (`return()`) after the next state change.

### syncify.js

`syncify(tree)` makes async components work: it returns a **deep copy** of the
tree where every async part (async generators, async generator functions,
promises, async functions and other functions) is replaced by its latest result,
and schedules a re-render of only the affected part of the DOM when a new result
arrives. Your original tree is not mutated.

- Functions are called and replaced by their result, except event handlers
  (`on*`), `r` and `skruvAfterCreate`.
- Async parts are `null` until their first result arrives.
- **Async sources run once:** results are cached per source value. A second
  `syncify` pass over the same tree reuses the cached results; to refresh, pass
  a new source (e.g. a fresh function) or call `reset()`.
- **`hydrationPromise`** resolves when the first batch of async work has
  produced results (results marked `skruvFinished: false` don't count). Await
  it before the first `render` to get a complete first paint — and on the
  server, a complete document.
- **One hydration lifecycle per module instance:** after `hydrationPromise`
  resolves the module stays "hydrated"; trees syncified later still update,
  just without the gated first paint. `reset()` restores the initial state
  (fresh `hydrationPromise`, empty cache), e.g. for HMR. Async work started
  before `reset()` is still in flight and can resolve the new promise early.

### css.js

`` css`...` `` (a [tagged template](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Template_literals#tagged_templates))
returns a class name; `cssTextGenerator` yields the full CSS of the app with each
stylesheet scoped to its class (`:scope` refers to the element with the class).
Styles are deduplicated, so components used in several places can declare their
styles inline. Use the returned class name rather than predicting it
(`skruv-css-scope-<hash>`, where a negative hash gives a double dash). Adapted
from <https://github.com/samthor/scoped>. See [Scoped CSS](#scoped-css).

### Generator helpers

Small async-generator utilities in `skruv/utils/generators/*.js` (default exports):

| Helper                                   | What it does                                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `addLoader(component, loader, ms = 300)` | Yields `loader` if `component()` hasn't yielded within `ms`, then `component`'s results. Give the loader `skruvFinished: false` so hydration waits for the real content. |
| `combineGens(...gens)`                   | Yields `[a, b, …]` with the latest value of each generator whenever any of them yields (not-yet-yielded positions are `undefined`).                                      |
| `combineGensSettled(...gens)`            | Like `combineGens`, but only yields once every value is truthy.                                                                                                          |
| `waitPromise(ms, value?)`                | A promise that resolves with `value` after `ms`.                                                                                                                         |
| `waitGen(ms, value)`                     | Yields `value` once after `ms`.                                                                                                                                          |
| `interval(ms, value)`                    | Yields `value` every `ms`.                                                                                                                                               |
| `fromCallback(setup)`                    | Turns a callback source into an async generator: `setup` is called once with a callback, and every value passed to it is yielded.                                        |
| `channel(url, type)`                     | Yields the JSON-parsed data of every `type` event from an `EventSource` at `url`.                                                                                        |
| `fetcher`, `router`                      | Experimental and tied to a PostgREST backend; not yet documented.                                                                                                        |

```js
import addLoader from "skruv/utils/generators/addLoader.js"

body(
  addLoader(
    async function* () {
      yield div(await loadContent())
    },
    div({ skruvFinished: false }, "Loading content"),
  ),
)
```

### minidom.js

A minimal DOM for Node, used for SSR/SSG and tests. It polyfills what skruv
needs (DOM, the CSS object model for `css.js` via cssom.js, ported from
<https://github.com/NV/CSSOM>, `Location`, `EventSource`, a minimal `FormData`
and form `reset()`) and serializes the DOM to HTML.

- **Importing it is a global side effect:** it installs the polyfills on
  `globalThis` and sets `globalThis.isSkruvSSR = true`, which makes skruv keep
  the `skruv*` helper nodes for serialization. Only import it in Node, never in
  browser code.
- Exports: the DOM classes (including a constructible `Location`:
  `globalThis.location = new Location(url)`), `toHTML(element, "", headers)`
  (serializes and collects `skruvHeader`s and the content-type into
  `headers`), `getDocumentElement()` (the root element, typed as a minidom
  element for `toHTML`), `reset()` (a fresh document) and `getContext()`
  (globals for a `node:vm` context).
- `document.querySelector`/`querySelectorAll` always return `null`/`[]`; walk
  `childNodes`/`children` instead.
- `FormData` collects the input/textarea/select descendants of a minidom form
  like a browser does: named, enabled (also not inside a disabled fieldset)
  controls, checked checkboxes/radios only (`"on"` without a `value`), no
  button-type inputs, textareas by their text content, and every selected
  option of a select (its first option when nothing is selected). Form
  `reset()` restores the same defaults. Not supported: controls associated
  through the `form` attribute, the first-`legend` exception for disabled
  fieldsets, file inputs, the submitter button, `<output>` and form-associated
  custom elements. Any other argument is passed to Node's native `FormData`.
- **Headless testing recipe** (what `tests/` uses): import `minidom.js` _first_;
  build the tree and `render(syncify(tree))`; `await hydrationPromise`, then
  drain pending work (`await new Promise((r) => setTimeout(r, 1))`); drive the
  UI with `el.dispatchEvent(new Event("click"))` (minidom elements have no
  `.click()`); assert on `document.documentElement.innerHTML`, by walking
  `childNodes`, or with `textContent`. A complete example is
  `tests/generator.test.js`.

### Other packages

- [liten](./liten) (`skruv/liten`): a much smaller (~0.5 kB) DOM abstraction in the same spirit, without async components or SSR. It ships with skruv, but is its own renderer with its own API.
- `@skruv/jsx`, `@skruv/jsx-react` and `@skruv/liten` are deprecated: they now ship with skruv (see [JSX](#jsx) and liten above). Their last versions re-export skruv's, so existing configs and imports keep working.

## Reactive apps

The flagship pattern (what the `todo` and `ssr` examples use), step by step:

1. **Create the state:** `const state = createState({ todos: [...] })`.
2. **Subscribe in the tree:** make the live parts of the tree async-generator
   children — `async function* () { for await (const s of state) { yield ol(s.todos.map(todoItem)) } }`
   — or use `state.getGenerator(key)` directly as a child for a single value.
3. **Syncify once:** `const dom = syncify(tree)`. It deep-copies the tree, runs
   every async source once and registers a re-render callback on each async child.
4. **Gate the first paint:** `await hydrationPromise`, so the first render is a
   complete document (this is also how the SSR bins work).
5. **Render once:** `render(dom)`.
6. **Then mutate freely:** every state mutation re-renders _only the affected
   subtrees, in place_ — the reconciler patches the existing DOM (keyed children
   move, unchanged keyed children are skipped), so focus and scroll position
   survive.

Caveats: the hydration state is module-global (see [syncify.js](#syncifyjs)),
and subscriptions only end when you `break` out of them (see
[state.js](#statejs)). The complete code is in `examples/ssr/index.js` (also
`examples/todo/index.js`).

**Pattern matrix** (what works with what):

| Pattern                            | Keys                                                                                  | Listener capture                                                                             | Re-render trigger                                                                               |
| ---------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| Direct `render` (manual)           | keyed children are moved; a node with an unchanged key is skipped (see [Keys](#keys)) | the same function keeps its listener, a new function rebinds (see [Attributes](#attributes)) | you call `render(tree, container)`                                                              |
| Reactive `createState` + `syncify` | same — `syncify` keeps `skruvKey` objects by reference                                | same                                                                                         | automatic, per async subtree, on state mutation                                                 |
| SSR → client hydration             | same                                                                                  | same                                                                                         | the server emits the complete document; the client patches it in place after `hydrationPromise` |

## Scoped CSS

{% include_relative examples/scopedcss/index.md %}

```js
import { elementFactory, render } from "../../skruv.js"
import { css, cssTextGenerator } from "../../utils/css.js"
import { syncify } from "../../utils/syncify.js"

const { title, html, head, meta, body, div, p, style } = elementFactory

const rootStyles = css`
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }
`

const scopedStyles = css`
  :scope { border: 1px solid #aaa; }
  p { color: #aaa; }
`

render(
  syncify(
    html(
      { lang: "en-US", class: rootStyles },
      head(
        title("scopedcss"),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(cssTextGenerator),
      ),
      body(div({ class: scopedStyles }, p("Hello")), div(p("World!"))),
    ),
  ),
)
```

## JSX

{% include_relative examples/jsx/index.md %}

skruv ships two JSX runtimes; pick one with `jsxImportSource`:

| `jsxImportSource` | Attribute names                                                                 |
| ----------------- | ------------------------------------------------------------------------------- |
| `skruv`           | plain HTML/SVG/MathML names: `class`, `for`, `onclick`, `stroke-width`          |
| `skruv/react`     | React-style names: `className`, `htmlFor`, `onClick`, `strokeWidth`, `readOnly` |

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "skruv" } }
```

- Both are typed from skruv's element types: attributes and their values, and
  event handlers (`e.currentTarget` is the element). The React runtime's types
  are skruv's with every attribute renamed by the same table the runtime
  converts with. `onChange` is `oninput`, like React. Children are not checked
  in JSX yet.
- Custom elements (any tag with a dash) are typed and their attributes are
  passed through unchanged with both runtimes.
- Function components are called with `(props, children)`; with the React
  runtime their props are not converted.
- A file can pick the other runtime with a `/** @jsxImportSource skruv/react */`
  comment at the top.
- The React runtime adds its name table (about 10 kB unminified) to your bundle;
  the plain one is tiny.

Compile with the included bundler, which also handles http imports and css
template minification: `skruv-bundle index.tsx index.min.js` (React names:
`skruv-bundle-react`; this repo: `npm run build-jsx`). With plain esbuild:
`esbuild --sourcemap --bundle --minify --format=esm --jsx-import-source=skruv --jsx=automatic index.tsx --outfile=index.min.js`.
**A `jsxImportSource` in your `tsconfig.json` takes precedence over esbuild's
flag** (and over the bundlers' setting), so set it there.

Coming from `@skruv/jsx` or `@skruv/jsx-react`: change `jsxImportSource` to
`skruv` or `skruv/react` and uninstall the old package.

```tsx
import { render } from "skruv"

const styles = /* css */ `
  :root {
    color: white;
    background: #0f0f0f;
  }
`
const Component = (props: Record<string, string>) => (
  <div data-label={props.a}>{props.children}</div>
)

render(
  <html lang="en-US">
    {/* Fragments work too, but are usually not needed. */}
    <head>
      <title>jsx</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>{styles}</style>
    </head>
    <body>
      <Component a="A component attribute">
        <p>A component child</p>
      </Component>
      <div>
        <p>Hello world</p>
      </div>
    </body>
  </html>,
)
```

## SSG/SSR

The `examples/ssr` folder contains the SSR example for Node. It uses
[minidom](#minidomjs) to provide a "browser-ish" environment and to serialize
the result. Note that importing minidom is a global side effect.

Since most apps are very small (this one is under 4 kB compressed) the example
inlines its script into the HTML, but linking it normally works just as well.
Weigh the pros and cons for your use case.

For a step-by-step walkthrough of the complete flow — what the server puts on
the wire, what the browser does with it, and how each `skruv*` element behaves
on both sides — see [examples/ssr/README.md](./examples/ssr/README.md).

- `skruv-ssr ./index.min.js` starts a Node SSR server (see
  [utils/ssr.js](utils/ssr.js); it should be easy to adapt to any Node server).
- `skruv-ssr-dev ./index.ts index.min.js` does the same with automatic
  rebuilding and live reload.
- `skruv-ssg 'https://skruv.io/' index.min.js index.html` renders once to a
  file (arguments: the location to render, the app file and the output path).
- For a **long-lived server** that SSRs a _reactive_ app,
  [examples/ssr/server-vm.js](./examples/ssr/server-vm.js) runs each request in
  a fresh `node:vm` context (`node --experimental-vm-modules`), so app state,
  syncify's hydration state and the minidom document are fresh per request and
  garbage-collected after the response. The bundle must be self-contained (no
  imports). Static pages don't need this — `skruv-ssr` is already leak-free for
  them.

The `index.js` used here looks like this:

```js
import { elementFactory, render } from "../../skruv.js"
import { css, cssTextGenerator } from "../../utils/css.js"
import { createState } from "../../utils/state.js"
import { hydrationPromise, syncify } from "../../utils/syncify.js"

const {
  html,
  head,
  title,
  meta,
  link,
  body,
  main,
  h1,
  form,
  label,
  input,
  button,
  ol,
  li,
  a,
  style,
  script,
  skruvText: text,
  skruvComment: comment,
  skruvHeader: header,
} = elementFactory

const state = createState({
  todos: ["Write todos"],
})

const styles = css`
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }

  body {
    max-width: 40ch;
    margin: 0 auto;
  }

  form {
    display: flex;
    align-items: end;
  }
  label { flex: 1; }
  input { width: 100%; }
  a { color: #9b9b9b; }
`

const dom = syncify(
  html(
    { lang: "en-US", class: styles },
    head(
      title(state.todos.getGenerator(0)),
      meta({
        name: "viewport",
        content: "width=device-width, initial-scale=1",
      }),
      style(cssTextGenerator),
      link({
        rel: "icon",
        href: "/icon.svg",
        type: "image/svg+xml",
        sizes: "any",
      }),
      meta({ name: "description", content: "Skruv todo-list" }),
    ),
    body(
      main(
        h1(state.todos.getGenerator(0)),
        form(
          {
            onsubmit: (e) => {
              e.preventDefault()
              const todo = new FormData(e.currentTarget).get("todo")?.toString()
              if (todo) {
                state.todos.unshift(todo)
              }
              e.currentTarget.reset()
            },
          },
          label(
            "What do you need to do?",
            input({
              type: "text",
              name: "todo",
            }),
          ),
          button("New!"),
        ),
        async function* () {
          for await (const currentState of state) {
            yield ol(
              currentState.todos.map((todo, i) =>
                li(
                  `${todo} `,
                  a(
                    {
                      href: "#",
                      onclick: (e) => {
                        e.preventDefault()
                        currentState.todos.splice(i, 1)
                      },
                    },
                    "x",
                  ),
                ),
              ),
            )
          }
        },
      ),
      text("test"),
      comment("test"),
      header({
        name: "x-test",
        value: "test",
      }),
      !!globalThis.skruvSSRScript &&
        script({ type: "module" }, globalThis.skruvSSRScript),
    ),
  ),
)

const doRender = async () => {
  await hydrationPromise
  render(dom)
}

doRender()

export default doRender
```

The important parts are:

- `doRender` waits for syncify's `hydrationPromise` before rendering. All
  async work has finished, so the server outputs a complete document, and the
  client doesn't overwrite the server's document with an incomplete one.
- The `script` containing `globalThis.skruvSSRScript`, which inlines the app's
  JS. It is only set on the server.

The result can be seen [here](./examples/ssr/) and a non-built version is
[here](./examples/ssr/index-nobuild.html) for comparison. In mobile lighthouse
testing the SSR:ed version gets a 100 and the nobuild version a 90.

## Contributing

`npm run pre-release` is the gate: it cleans, builds the examples, runs the
tests, lint-fixes, typechecks and prints the bundle sizes. CI runs it and fails
if it changed any files, so commit the regenerated `*.d.ts`, `*.min.js`,
`*.map` and `examples/ssr/index.html` together with your change. Open issues,
plans and ideas are in [CONTRIBUTING.md](./CONTRIBUTING.md).
