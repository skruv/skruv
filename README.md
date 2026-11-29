![skruv](./icon.svg)

# skruv

No-dependency, no-build, small JS view-library/framework-ish-thing.

[Features](#features) • [Examples](#examples) • [Docs](#docs) • [Contributing](#contributing)

[Github](https://github.com/skruv/skruv) • [NPM](https://npmjs.com/skruv)

- The core (`skruv.js`) is one file of about 370 lines: 4.4 kB minified, 1.7 kB
  with brotli.
- Optional modules, imported only if you use them:
  - reactive state (`utils/state.js`)
  - async generators and promises as components (`utils/syncify.js`)
  - server-side rendering without jsdom (`utils/minidom.js` and the
    `skruv-ssr`/`skruv-ssg` commands)
  - scoped CSS (`utils/css.js`)
  - JSX (`skruv/jsx-runtime`, `skruv/react/jsx-runtime`)
  - a bundler (`skruv-bundle`, needs esbuild)
- TypeScript types (from JSDoc) check element attributes, allowed children and
  event handlers.

## Quick start

`npm i skruv`

```js
import { elementFactory, render } from "skruv"
import { createState } from "skruv/utils/state.js"
import { hydrationPromise, syncify } from "skruv/utils/syncify.js"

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

const dom = syncify(tree) // resolves async parts and wires up re-rendering
await hydrationPromise // wait for the first results
render(dom) // renders into document.documentElement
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

{% include_relative examples/todo/index.md %}

### The same app with only the core — [source](./examples/todo-core/index.js)

A plain object as state and a `doRender()` call after each change, instead of
`createState` and `syncify`.

{% include_relative examples/todo-core/index.md %}

### Scoped CSS — [source](./examples/scopedcss/index.js)

{% include_relative examples/scopedcss/index.md %}

### JSX — [source](./examples/jsx/index.tsx)

{% include_relative examples/jsx/index.md %}

### Loader — [source](./examples/loader/index.js)

`addLoader` with deliberately slow content: a canvas animation is shown until
the content arrives.

{% include_relative examples/loader/index.md %}

### Server-side rendering — [source](./examples/ssr/index.js)

The [SSR walkthrough](./examples/ssr/README.md) explains what the server sends
and how the browser takes over. The [rendered result](./examples/ssr/) and an
[unbuilt version](./examples/ssr/index-nobuild.html) are in the same folder.

## Rendering

`render(tree, container = document.documentElement)` writes the tree into the
DOM. Later calls update the existing DOM in place.

- The tree's root element is the container, so their tags must match (otherwise
  the container is replaced). The container must have a parent node.
- With the default container, skruv owns the whole document and removes nodes
  that are not in the tree. To use skruv inside a page it does not own, pass an
  element: `render(div(...), document.getElementById("app"))`.

## Elements

`elementFactory` returns an element function for any name:
`const { div, p, "my-widget": myWidget } = elementFactory`. If the first
argument is a plain object it holds the attributes; everything else is a child.

- Children: strings and numbers (including `0` and `""`) become text;
  booleans, `null` and `undefined` render nothing, so `cond && el` works for
  boolean conditions; arrays are flattened. With `syncify`, children can also be async generators, promises
  and functions.
- `svg`, `math`, `feed`, `urlset` and `sitemapindex` switch the namespace of
  their content; `foreignObject` switches back to HTML. Names that exist in
  several namespaces have a prefix: `svgA`, `svgScript`, `svgStyle`, `svgTitle`,
  `atomTitle`, `atomLink`, `atomSummary`, `atomSource`.
- **Custom elements** (any name with a dash): every attribute except `on*`
  handlers is set as a property as well as an attribute, so they can receive
  objects and arrays.
- **SSR helpers:** `skruvComment` (an HTML comment), `skruvText` (raw output,
  e.g. for a `robots.txt`) and `skruvHeader({ name, value })` (an HTTP response
  header; the name `status` sets the status code) are written out by the server
  and skipped in the browser. See the [SSR walkthrough](./examples/ssr/README.md).

## Attributes

- **Event handlers** (`onclick`, …) are compared by function identity: the same
  function keeps its listener, a new function replaces it, and a removed key
  removes it. A handler written inline is a new function on every render. Any
  `on<name>` listens for `<name>`, so custom events work too.
- **Boolean attributes** (`disabled`, `checked`, `open`, …): `true` adds the
  attribute and `false` removes it. Any other value also adds it, because in
  HTML a boolean attribute is on whenever it is present, even as
  `disabled="false"`. Attributes where `"false"` is a real value (`aria-*`,
  `spellcheck`, `draggable`, `data-*`, …) get `false` as the text `"false"`.
- **`checked`, `selected`, `value`, `muted`** are also set as DOM properties,
  because the attribute only holds the initial value. Leaving the key out keeps
  what the user changed. `value: undefined` sets the text `"undefined"`; use
  `""` to clear a value.
- **skruv attributes:**
  - `skruvKey`, `skruvKeyForce`: see [Keys](#keys).
  - `skruvAfterCreate: (element) => {}`: called after the element is created,
    for example to attach another library.
  - `skruvWaitForNotEmpty: true`: keep the old children until new ones are
    ready (avoids flicker when an async child is replaced).
  - `skruvFinished: false`: marks an async result as incomplete (e.g. a loading
    message), so `hydrationPromise` waits for the next result.

## Keys

`skruvKey` must be an object or array; it identifies a child across renders.

- A child whose key matches a previous key reuses that DOM node (it is moved,
  not recreated), so focus and scroll position are kept. Use keys on list items
  that can be reordered or filtered.
- If the key is the same object as last time and none of its fields changed,
  the node is skipped. Anything rendered that can change must therefore be a
  field of the key. `skruvKeyForce: true` re-renders it anyway.

## Component lifecycle

There is no mount/unmount API.

- For setup, use `skruvAfterCreate`. For cleanup, an async generator component
  can use `try { … } finally { … }`: it is stopped at its next update after its
  element has been removed or replaced by other content. A generator that is
  never updated again is not stopped. Under minidom (SSR, tests) only
  replacement is detected, not removal.
- For exact connect/disconnect callbacks, use a custom element
  (`connectedCallback`/`disconnectedCallback`).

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
- Subscriptions run until you `break` out of the loop. In a long-running server,
  don't start them per request (see [SSR](#server-side-rendering)).
- Assigning an object or array to a key updates the existing one in place, so
  existing subscriptions keep working. Array items keep their identity when the
  array is reordered (`splice`, `sort`, …).
- Only plain objects and arrays are reactive. Other values (Dates, Maps, Sets,
  class instances, …) are stored as they are, and changes inside them are not
  noticed; assign a new value instead. Storing a Map, Set or class instance logs
  a console warning.
- `state.toJSON` is a plain copy, and `JSON.stringify(state)` works.
- Limits: `getGenerator` and `toJSON` can't be used as keys, symbol keys are
  dropped from nested objects, the root object can't be replaced, and a key that
  changes type (e.g. array → `null` → array) breaks subscriptions to it.
- In TypeScript, assign objects and arrays with `setState(state, "key", value)`;
  plain `=` only type-checks for primitive values.

## Async components (`utils/syncify.js`)

`syncify(tree)` returns a copy of the tree in which async generators, promises
and functions are replaced by their latest result (`null` until the first one).
When a new result arrives, only that part of the page is re-rendered.

- Event handlers and `skruvAfterCreate` are kept as functions.
- Each async source runs once; syncifying the same tree again reuses the
  results.
- `hydrationPromise` resolves when the first results are in. Await it before
  the first `render` to avoid rendering an incomplete page (and, on the server,
  to send a complete one). It resolves once per page load; `reset()` starts over.

## Scoped CSS (`utils/css.js`)

`` css`...` `` returns a class name; `cssTextGenerator` yields the CSS of all
such stylesheets, each wrapped in a native `@scope` rule for elements with its
class (`:scope` is the element itself). Put `style(cssTextGenerator)` in the
head and the class on an element. Needs `@scope` support: Chrome/Edge 118,
Safari 17.4, Firefox 146.

## Generator helpers (`utils/generators/`)

| Helper                                      | Description                                                                                                                                             |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `addLoader(component, loader, ms = 300)`    | Shows `loader` if `component` has not yielded after `ms`. Give the loader `skruvFinished: false`. See the [loader example](./examples/loader/index.js). |
| `combineGens(...gens)`                      | Yields the latest value of every generator whenever one of them yields.                                                                                 |
| `combineGensSettled(...gens)`               | Like `combineGens`, but only once every value is truthy.                                                                                                |
| `waitPromise(ms, value?)`                   | A promise that resolves with `value` after `ms`.                                                                                                        |
| `waitGen(ms, value)`, `interval(ms, value)` | Yield `value` once after `ms`, or every `ms`.                                                                                                           |
| `fromCallback(setup)`                       | Turns a callback-based source into an async generator.                                                                                                  |
| `channel(url, type)`                        | Yields the parsed JSON of each `type` event from an `EventSource`.                                                                                      |
| `fetcher`, `router`                         | Experimental, for a PostgREST backend.                                                                                                                  |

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
- `@skruv/jsx` and `@skruv/jsx-react` are deprecated: switch `jsxImportSource`
  to `skruv` or `skruv/react`.

## Server-side rendering

- `skruv-ssr app.min.js` runs an HTTP server that renders the app for each
  request; `skruv-ssr-dev app.ts app.min.js` also rebuilds on changes and
  reloads the page.
- `skruv-ssg https://example.com/ app.min.js index.html` renders one page to a
  file.
- The app must `await hydrationPromise` before `render` and
  `export default` a function that does so. See
  [examples/ssr/index.js](./examples/ssr/index.js) and the
  [SSR walkthrough](./examples/ssr/README.md).
- For a long-running server with reactive state,
  [examples/ssr/server-vm.js](./examples/ssr/server-vm.js) runs each request in
  a new `node:vm` context so that nothing is shared between requests.

### minidom (`utils/minidom.js`)

The DOM used for SSR and for tests in Node. Importing it installs its globals
(`document`, `Element`, `FormData`, …) and sets `globalThis.isSkruvSSR`, so only
import it in Node.

- Exports `toHTML(element, "", headers)` to serialize (headers from
  `skruvHeader` are collected in `headers`), `getDocumentElement()`, `reset()`
  for a new document and `Location`.
- It is minimal: `querySelector` always returns `null`, elements have no
  `.click()` (use `dispatchEvent`, which passes the event itself to handlers
  and always bubbles), and `FormData` and form `reset()` cover inputs,
  textareas and selects only.
- Tests in this repo show the pattern: import minidom first,
  `render(syncify(tree))`, `await hydrationPromise`, then check
  `document.documentElement.innerHTML` (e.g. `tests/generator.test.js`).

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

## liten (`skruv/liten`)

A separate, smaller (about 0.5 kB) renderer with its own API and no async
components or SSR. See [liten/README.md](./liten/README.md). It was previously
published as `@skruv/liten`, which is now deprecated.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md). `npm run pre-release` builds, tests,
lints and type-checks everything; commit the files it regenerates.
