![skruv](./icon.svg)

# skruv

No-dependency, no-build, small JS view-library/framework-ish-thing.

[Features](#features) • [Examples](#examples) • [Docs](#docs)

[Github](https://github.com/skruv/skruv) • [NPM](https://npmjs.com/skruv)

## Features

- No dependencies
- Small:
  - [Smallest framework in krausest benchmarks](https://krausest.github.io/js-framework-benchmark/index.html)
  - ~200 LOC
  - ~1kb minified and compressed (1145b with brotli, 1308b with gzip, 2801b uncompressed)
- Usable without bundling/compilation/transpilation
- Supports HTML, SVG, MathML, Atom feeds and sitemaps.
  - Types to validate attributes and children
- [Plenty fast enough: faster than react and angular, comparable to svelte or preact](https://krausest.github.io/js-framework-benchmark/index.html)
- [Works with web components](https://github.com/webcomponents/custom-elements-everywhere/pull/2231)
- Optional helper utilities for
  - State management (state.js)
  - Async generators or promises as components (syncify.js)
  - SSR/SSG without jsdom/puppeteer (minidom.js)
  - CSS scoping (css.js) (will be replaced with the native <https://caniuse.com/css-cascade-scope> when browsers support it)
  - Optionally supports JSX (via `@skruv/jsx` or `@skruv/jsx-react`)
  - Bundling/minification (bundle.js, requires esbuild)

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
the JSX section below.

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

Same example using just the core library, with plain relative imports. It does
mostly the same thing, with the differences being:

- Uses a plain object as state and manually calls `doRender` after each state
  change, instead of the reactive `createState` proxy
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

The core of skruv is the render function. It takes a structure created by elementFactory and optionally which DOM node to write to. It has built in support and typings for HTML, SVG, MathML, Atom feeds ([why not RSS?](https://nullprogram.com/blog/2013/09/23/)) and sitemaps.

**Container semantics:** the second argument is the DOM node the tree is written to; the tree's root element is that node (updated in place, so its tag and attributes must match the container's). The container must be **connected** to the document — rendering to a detached element throws `No parent to render to` (the reconciler anchors on the container's parent node). When the argument is omitted the default is `document.documentElement` — a **full-document render** where the tree is the single source of truth for the whole live document: on first render, any pre-existing node that is not in the tree is removed, including the `<script>` tag that loaded the app (harmless — it already executed) but also deferred scripts, third-party snippets, or anything a host page injected. If you embed skruv into a page with content it does not own, pass a container explicitly (`render(tree, document.getElementById('app'))`) — a container-scoped render only reconciles inside that element and leaves the rest of the document untouched. Since some elements exist in multiple namespaces these elements are prefixed with their type: `svgA` `svgScript` `svgStyle` `svgTitle` `atomTitle` `atomLink` `atomSummary` `atomSource`. For usage in SSR you can also create comments using the element name `skruvComment` and raw output with `skruvText` (useful if you want to output stuff like a robots.txt or JSON at the root node or as a root node when the root node is unknown). On the server the `skruv*` elements are transformed rather than emitted (`skruvText` → raw output, `skruvComment` → an HTML comment, `skruvHeader` → an HTTP response header); as _children_ they are skipped in client-side rendering and pruned from the hydrated DOM — the one exception is a `skruvText` node that is the _root_ of a `render()` call, whose content the client renders into (replacing) the container — see the full flow in [examples/ssr/README.md](./examples/ssr/README.md). Headers can be set using the `skruvHeader` element using the attributes name and value with the special header `status` being used to set http status.

Besides the normal attributes there are the following for skruv-specific use:

- `skruvWaitForNotEmpty`: If you swap one generator for another or similar async work you might want to keep the old children until new ones are ready to prevent flicker. Tag the parent element with `skruvWaitForNotEmpty: true` and skruv will not clear the dom children until there are new children to render. Use only when you know an element should never be without children.
- `skruvKey`: an object or array that identifies an element across renders (a primitive key throws a clear error: `skruvKey must be an object or array, got <type>: <value>`). It has two effects:
  - **Matching:** on re-render, a child whose key matches a previous key patches that node in place — the same DOM node is moved, not recreated — so a key that changes slots moves with its node.
  - **Skipping:** if the key is the same object as in the previous render and all of its fields are unchanged, the node is skipped entirely (not even re-diffed). Consequence: any rendered content that can change must be a field of the key — otherwise the skip leaves stale content. Set `skruvKeyForce: true` to re-render the node in place even when the key is unchanged.
  - **External libraries:** a skipped node is untouched — to keep children that other libraries inject into the node, keep the key reference stable and its fields unchanged across re-renders (any change re-renders the node in place, pruning children that are not in the tree).
  - **With syncify:** object keys work unchanged — the deep copy preserves each `skruvKey` reference, so the matching/skipping semantics above apply to generator-yielded subtrees.
- `skruvFinished`: If you want to mark the result of a async task as incomplete (like for example a loader icon) you can give it the attribute `skruvFinished: false` and it will not be considered complete until we get a new element without that attribute.
- `skruvAfterCreate`: A function called with the element after it is created, with the element as its argument. Useful for attaching other libraries to the dom node. If you want the same thing but for removal you can set a timer in the callback and check `document.documentElement.contains()`.

**Event handlers (`on*`):** skruv diffs `on*` attributes by function identity, not by source text. The same function object keeps its listener across re-renders; a different function object rebinds the element (the old listener is removed and the new one is added); dropping the attribute detaches the listener. Two consequences: a handler defined inline in your render tree is a fresh closure on every render, so it always captures the freshest values — at the cost of being rebound on every render; a handler defined once (stable identity) keeps its listener for the life of the node, so it must capture state that is stable in identity and live in value (e.g. a `createState` proxy) — never a value frozen at definition time.

**`checked` / `selected` / `value`:** these three set the DOM property _and_ the attribute (the attribute holds the string form of the value). Omitting the key removes the attribute but leaves the property at its current value — a checkbox the user toggled or text the user typed survives a re-render that doesn't mention the key; re-adding the key re-applies it (both property and attribute). One trap: passing an explicit `undefined` also assigns the property — harmless for `checked`/`selected` (it coerces to `false`), but `value: undefined` sets the input's value to the literal string `"undefined"`. To clear a value, pass `''` or omit the key.

Utilities:

- css.js: If you want to use scoped css you can import the css [tagged template function](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Template_literals#tagged_templates) and it's corresponding cssTextGenerator. The result of the `css`\`` call is a classname and cssTextGenerator will resolve with the full css for the application, prefixed with the classname for each scope. The styles are deduplicated so you can use it in components that you might use in multiple places.
  - The scope class name is `skruv-css-scope-<hash>` where `<hash>` is a signed 32-bit hash of the stylesheet text — stylesheets that hash negative produce a class with a double dash (e.g. `skruv-css-scope--123456`). Use the classname the `css`` call returns; don't try to predict it.
  - implementation is adapted from <https://github.com/samthor/scoped>
- syncify.js: If you want to use async components you pull in the syncify function that takes care of scheduling render updates. It will only schedule a render on the specific part of the DOM that was affected by the async component, making it quite efficient.
  - `syncify(tree)` returns a **deep copy** of the tree; async results are written into the copy and the copy is what you pass to `render`. Your original tree is not mutated (async slots in it stay the raw generators/promises/functions).
  - **One hydration lifecycle per module instance:** the pending-generator tracking and the exported `hydrationPromise` are module-level state. `hydrationPromise` resolves when the first batch of async work finishes, and after that the lifecycle stays “hydrated” for the life of the page. A tree syncified _after_ hydration still works — its results apply and re-render as they arrive — but it is not gated behind a first paint. `syncify.js` also exports `reset()`, which restores the initial pre-hydration state (fresh `hydrationPromise`, empty result cache); call it if you tear the app down and rebuild it (e.g. HMR) and want the gating back. Caveat: async work started _before_ the `reset()` is still in flight within the same module instance — its late yields keep calling the module's processor, so they can resolve the new `hydrationPromise` early (and, if the old tree is still mounted, the late results are applied to it). A true module re-instantiation (HMR swap) is not affected: the old module's closures never touch the new module's state.
  - **Async sources are executed once:** results are cached per source value (the generator/promise/function you passed in). A second `syncify` pass over the same tree does not re-run the async work — it reuses the last cached result. To refresh, pass a new source (a fresh function that makes a new generator) or call `reset()`.
- state.js: If you want an easy to use state management you pull in the createState function which takes in an object and gives you a recursive generator that will listen to any changes to the state object.
  - createState takes in a object and returns a [proxy](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Proxy) which is also an [async generator](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/AsyncGenerator).
  - You modify the state by using normal methods (including things like [`delete`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/delete), [`splice`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/splice), etc.).
  - Where you want to subscribe to state changes you use [for-await-of](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/for-await...of).
  - You can subscribe to sub-objects with `for await (const bar of state.foo.bar)`.
  - As a shortcut you can call `state.getGenerator`(key) to subscribe to and output a single value.
    - `getGenerator(key)` is a **factory**: every call returns a new generator (a fresh object with its own iteration state). That generator yields the current value immediately on the first `next()`, then again on every wake of the proxy it was called on (see Waking) — and, like the async iterator, it never yields `done`; stop using it from your code when you are done.
    - This is useful to output primitive values (like strings/numbers etc.) in for example text or attributes without requiring a whole generator function
  - **Identity model:** objects keep a stable identity — reassigning `state.foo = { ... }` merges the new fields into the existing object (fields missing from the new value are deleted), and `state.foo` stays the same reference. Arrays do not merge: reassigning `state.foo = [ ... ]` creates a **new** proxy, so `state.foo` becomes a new reference.
  - **Array item identity is per-slot, not per-item:** after a `splice` (or any in-place reorder), `state.todos[1]` is the _same proxy object_ it was before the mutation — but it now reports the data of the item that moved into that slot. Never hold a reference to an item across a splice; read it through `state.todos[i]` (or via `getGenerator`/`for await` on each wake) instead.
  - **Waking:** a mutation resolves its own proxy and all ancestors (upward only). A root subscription (`for await (const s of state)`) therefore wakes on every mutation anywhere in the tree, while a subscription to a sub-object (`for await (const t of state.todos)`) wakes only on mutations inside that subtree. Both the async iterator and `getGenerator(key)` yield their value immediately once, then wait for the next wake — the generator never yields `done` (there is no unsubscribe); stop the `for await` loop from your code when you are done with it.
  - **Tearing down a subscription:** there is no framework-side end (no `done`, no unsubscribe API) — the entire cost of a subscription lives in _your_ loop. A running (or parked) loop holds the state strongly: the iterator's closure captures the proxy and its handler, so the state graph cannot be garbage-collected while the loop is alive. To release it, stop the loop from your code (`break` when you are done — the iterator has no `return()`, so breaking simply stops further wakes; there is no listener registry for the framework to clean up). In long-lived processes (e.g. an SSR server that builds a tree per request), do not start fire-and-forget subscriptions per request: scope the loop to the work's lifetime, or skip reactive state entirely when the tree only renders once.
  - **Symbol keys are dropped from sub-objects and arrays** (the proxies copy own _string_ properties); use string keys for state that must survive proxification.
  - **The root state cannot be replaced** (the proxy binding is fixed); to reset it, reassign its top-level keys.
  - `JSON.stringify(state)` works: proxies serialize through their `toJSON`.
- minidom.js: SSR/SSG examples are bundled in this repo, they use the minidom utility to polyfill what is needed to use skruv in node/deno and serialize the DOM to HTML.
  - uses cssom.js (ported from <https://github.com/NV/CSSOM>) to polyfill the CSS object model to work with css.js
  - **Importing minidom.js is a global side effect:** it installs the DOM/CSSOM/Location/EventSource/FormData polyfills on `globalThis` and sets `globalThis.isSkruvSSR = true`. skruv.js reads that flag to keep the `skruv*` helper nodes (text/comment/header) in the rendered tree for client-side hydration and to skip the client-only render pass. Only import it in node/deno (SSR or tests), never in browser code.
  - The polyfilled `document.querySelector`/`querySelectorAll` always return `null`/`[]` — in tests, walk `childNodes`/`children` to find nodes.
  - The polyfilled `FormData` understands minidom form elements (it reads the `name`/`value` of descendant input/textarea/select nodes) and delegates to the native `FormData` for any other argument; form elements also support `reset()` (controls go back to their attribute values).
  - **Headless testing recipe** (what `tests/` uses): import `minidom.js` _first_ (it installs the polyfills); build the tree and `render(syncify(tree))`; `await hydrationPromise`, then drain pending work (`await new Promise(r => setTimeout(r, 1))`); drive the UI with `dispatchEvent(new Event('click'))` — minidom elements have no `.click()`, but `Event`/`CustomEvent` are polyfilled globals; assert by walking `childNodes`/`children` or by serializing with `toHTML()`/`textContent`. A complete example is `tests/generator.test.js`.

Other packages:

- [@skruv/jsx](https://www.npmjs.com/package/@skruv/jsx): The default jsx runtime
- [@skruv/jsx-react](https://www.npmjs.com/package/@skruv/jsx-react): The default jsx runtime, but with compatability for react-style attributes like className, onClick, etc.

## Reactive apps

The flagship pattern (what the `todo` and `ssr` examples use), step by step:

1. **Create the state:** `const state = createState({ todos: [...] })`. The state is a recursive async generator: any mutation wakes the subscriptions that cover it (upward only — see the `state.js` notes).
2. **Subscribe in the tree:** make the live part of the tree an _async-generator child_: `async function* () { for await (const s of state) { yield ol(s.todos.map(todoItem)) } }` — or use `state.getGenerator(key)` directly as a child for a single primitive value.
3. **Syncify once:** `const dom = syncify(tree)`. `syncify` deep-copies the tree (your original tree is not mutated; the copy is what renders), runs every async source exactly once (results are cached per source), and registers a re-render callback on each async child.
4. **Gate the first paint:** `await hydrationPromise` — it resolves after the first batch of async work settles, so the first render is a complete document (this is also how the SSR bin works).
5. **Render once:** `render(dom)`.
6. **Then mutate freely:** every state mutation re-renders _only the affected subtrees, in place_ — the reconciler patches the existing DOM (keyed children move, unchanged children are skipped), so focus and scroll position survive.

Caveats: the hydration state is module-global (one gated first paint per page; a tree syncified _after_ hydration still updates, just ungated — `syncify.reset()` restores the pre-hydration state). Subscriptions never end on their own — see the `state.js` teardown notes. The complete code is in `examples/ssr/index.js` (also `examples/todo/index.js`).

**Pattern matrix** (what works with what):

| Pattern                            | Keys                                                                                                                                                                                                                                                     | Listener capture                                                                                          | Re-render trigger                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Direct `render` (manual)           | ✓ — keyed children are **moved** (same DOM node, so focus/scroll survive a reorder); a node is _skipped_ when its key fields are unchanged (any rendered field that can change must be a key field; `skruvKeyForce: true` re-renders it in place anyway) | any handler: the same function object keeps its listener, a new function object rebinds (see `on*` above) | you call `render(tree, container)`                                                           |
| Reactive `createState` + `syncify` | ✓ — `syncify` keeps `skruvKey` objects _by reference_ across its deep copy, so keyed children are matched and moved across yields (key objects must contain only plain identity data)                                                                    | as direct `render`                                                                                        | automatic, per async subtree, on state mutation                                              |
| SSR → client hydration             | as reactive                                                                                                                                                                                                                                              | as reactive                                                                                               | the server emits the complete document; the client patches in place after `hydrationPromise` |

Guidance: for lists that reorder or filter, put an object `skruvKey` on the list items in _any_ of the patterns — the reconciler moves the existing nodes instead of recreating them, and it behaves the same way under `syncify`.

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
Compiled with esbuild:
`esbuild --sourcemap --bundle --minify --format=esm --jsx-import-source=@skruv/jsx --jsx=automatic index.jsx --outfile=index.js` or with the included bundler script to allow for http imports and css template minification.

By default skruv JSX mimics normal HTML. If you want to use react-style attribute names (like onClick, className, etc.) you can install skruv-react and set the `--jsx-import-source` to it.

```jsx
import { render } from "skruv"

const styles = /* css */ `
  :root {
    color: white;
    background: #0f0f0f;
  }
`
// @ts-ignore
const Component = (props) => <div label={props.a}>{props.children}</div>

render(
  <html lang="en-US">
    {/* Fragments work too, but are usually not needed. */}
    <>
      <head>
        <title>jsx</title>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <style>{styles}</style>
      </head>
    </>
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

The example folder ssr contains SSR examples for both node and deno. They both use the minidom util to polyfill a "browser-ish" environment. Primarily it mimics the DOM, the CSS object model, the Location interface, EventSource, and a minimal FormData (plus form `reset()`). It also has utils to stringify the html and reset the DOM. Note the import is a global side effect (it sets `globalThis.isSkruvSSR` and the polyfill classes) — see the minidom.js notes above.

Since most resulting apps will be very small (this one is under 4kb after compression) we inline it into the html here, but there would be no problem to link the script normally. Weigh the pros and cons for your use-case.

For a step-by-step walkthrough of the complete flow — what the server puts on the wire, what the browser does with it, and how each `skruv*` element behaves on both sides — see [examples/ssr/README.md](./examples/ssr/README.md).

This is the node ssr server is started with `skruv-ssr ./index.min.js`, look in [utils/ssr.js](utils/ssr.js) to see how it works. It should be easily adaptable to any nodejs server. `skruv-ssr-dev` is a dev server that behaves similarly to skruv-ssr, but with automatic rebuilding of the source files and live reload run it with `skruv-ssr-dev ./index.ts index.min.js`.

For a **long-lived server** that SSRs a _reactive_ app, [examples/ssr/server-vm.js](./examples/ssr/server-vm.js) runs each request in a fresh `node:vm` context (`node --experimental-vm-modules`), so the entire module graph — app state, syncify's hydration state, the minidom document — is fresh per request and garbage-collected after the response: no manual teardown, no cross-request bleed. The bundle must be self-contained (no imports; the server's linker fails loudly on any import). Static pages don't need this — `skruv-ssr` is already leak-free for them.

Or to just render it to a file with `skruv-ssg 'https://skruv.io/' index.min.js index.html` where the arguments are the location to render, the app file and the output path.

The index.js used here looks like this:

```js
import { elementFactory, render } from "../../skruv.js"
import { css, cssTextGenerator } from "../../utils/css.js"
import { createState } from "../../utils/state.js"
import { hydrationPromise, syncify } from "../../utils/syncify.js"

// eslint-disable-next-line max-len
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
      // @ts-expect-error: SKRUV_1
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
        // @ts-expect-error: SKRUV_1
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
      // @ts-expect-error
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

The important parts are

- the doRender function which waits for the hydrationPromise from syncify. This makes sure that all async work has finished before rendering, so that we both get a complete document on the server, but also that we don't overwrite any existing parts of the document with incomplete parts on the client.
- the script which contains globalThis.skruvSSRScript, which injects the js for the application

The result can be seen [here](./examples/ssr/) and a non-built version is [here](./examples/ssr/index-nobuild.html) for comparison. In mobile lighthouse testing the SSR:ed version gets a 100 and the nobuild version gets a 90.

## Open issues

- [ ] SKRUV_1: Handle state typing better after <https://github.com/microsoft/TypeScript/issues/43826> is resolved

## TODO

- [ ] Add template repo
  - [ ] One basic
  - [ ] One with postgrest backend, nginx frontend and SSR
- [ ] SSR/SSG fetcher cache example
- [ ] Automated tests with all MDN examples
- [ ] Docs:
  - [ ] Loader
  - [ ] generator utils
  - [ ] Using alternate DOM implementations (jsDOM, etc.)
- [ ] Testing:
  - [ ] Proper HTTP testing of the SSR stuff, including performance
- [ ] Generalize and finish:
  - [ ] Channel (SSE helper)
  - [ ] Router
    - Local (via regex) (see example repo)
    - Remote (via postgrest)
  - [ ] Fetcher
- [ ] Loader example:

```css
.loader {
  width: 100%;
  object-fit: contain;
}
```

```js
canvas(
  {
    class: "loader",
    width: "1080",
    height: "1080",
    oncreate: (c) => {
      const x = c?.getContext?.("2d")
      if (!x) return
      const S = Math.sin
      const C = Math.cos
      const T = Math.tan
      const R = (r, g, b, a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`
      const start = Date.now()
      let t = 0
      const color = getComputedStyle(c).getPropertyValue("color")
      const loopFunc = () => {
        t = (Date.now() - start) / 1000
        let f
        // Other options:
        // https://www.dwitter.net/d/2108
        // https://www.dwitter.net/d/17835
        // https://www.dwitter.net/d/26739

        // code from dwitter https://www.dwitter.net/d/17835
        // @ts-expect-error
        c.width |= f = (X, Y, w) =>
          X * X + Y * Y <= 2e6 * S(t / 9) ** 2
            ? w > 9 &&
              f(X, Y, (w /= 2)) |
                f(X + w, Y, w) |
                f(X, Y + w, w) |
                f(X + w, Y + w, w)
            : (() => {
                x.strokeStyle = color
                x.strokeRect(X, Y, w, w)
              })()
        f((x.lineWidth = 4), 4, 1072)
        if (document.contains(c)) requestAnimationFrame(loopFunc)
      }
      const loop = requestAnimationFrame(loopFunc)
    },
  },
  "Loading content",
)
```
