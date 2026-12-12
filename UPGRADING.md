# Upgrading skruv

What to change when moving to a new version of skruv, newest first. For every
change, see [CHANGELOG.md](./CHANGELOG.md).

## Upgrading from 0.10.2

- **An attribute starting with `on` must hold a function** (or `null`,
  `undefined`, `false`). A string, number or `true` there (`only: "yes"`)
  now throws a `TypeError`, on the server too. Such pages already threw in
  the browser, so working apps only see it if they render such a key on
  the server alone. Rename the attribute (`data-only`).
- If your app declared `isSkruvSSR` or `skruvSSRScript` itself, remove the
  declaration, or match skruv's (`boolean | undefined`,
  `string | undefined`): TypeScript rejects two different types for the
  same global.

## Upgrading from 0.9.1

[CHANGELOG.md](./CHANGELOG.md) lists every change in 0.10.0. The ones that
can need code changes, most important first:

- **`skruvText` is no longer escaped. Check every use.** It now writes its
  text as it is, as the docs always said. That is what you want for raw HTML
  fragments, JSON and robots.txt, but text from users or other outside
  sources in a `skruvText` is now an HTML injection. Put such text in a
  normal text child instead, or escape it yourself.
- **`skruv-ssr` and `skruv-ssr-dev` ignore the `Host` header.** Pages are
  rendered for `--origin`, which defaults to `http://localhost:$PORT`. If
  your pages use `location` for absolute URLs (links, canonical tags,
  `fetch(new URL(path, location))` during SSR), pass your public address:
  `skruv-ssr --origin=https://example.com`. A request whose target is not a
  path (`GET http://other/ …`) now gets a 400.
- **The SSR servers listen on every interface unless `$HOST` is set**, and
  print `listening on <address>, rendering pages for <origin>` once they
  listen. Scripts that wait for the old `listening on http://127.0.0.1:…`
  line need the new text. Set `HOST=127.0.0.1` to keep the server local.
  A port in use now exits with code 1.
- **Own servers using `renderBundle`:** `headers` no longer contains
  `status`. Read the status code from `status`, which is returned next to
  `headers`. If you spread `headers` into the response, the stray `status:`
  header is gone with no change.
- **Custom elements: functions passed as attributes stay functions.** Under
  `syncify`, a function attribute on a custom element (a callback prop like
  `onSelect: item => …`) is passed to the element as a property. It was
  called as a component, and its source code was written as an attribute.
  If you relied on that call, call the function yourself and pass the
  result. Promises and async iterables given directly are still resolved.
- **Custom elements: objects and arrays are compared by identity.** A new
  object now reaches the element (before, every object looked like
  `"[object Object]"` and the element kept the first one). Mutating the same
  object and rendering again does not set it again: pass a new object.
- **Tests that compare HTML or count updates** may see small differences:
  - SSR and minidom escape `&` in text, so `a & b` is serialized as
    `a &amp; b`.
  - `getGenerator(key)` no longer yields a primitive value again when
    another key changed. Objects and arrays are still yielded on every
    change.
  - When an async child yields, its unchanged siblings are not diffed
    again. Changes made by hand to the DOM inside such a sibling stay until
    that part renders again.
  - Rendering a promise or function without `syncify` throws
    `cannot render … syncify the tree first` instead of an unrelated
    `TypeError`. Update tests that matched the old message.

New and optional:

- `skruvOnError: (error) => content` shows a fallback when an async
  component fails. See
  [Errors in async components](./README.md#errors-in-async-components).
  Without it nothing changes, except that a failed component no longer holds
  up `hydrationPromise` forever.
- `addLoader(component, loader, ms, signal)` calls the component with an
  `AbortSignal`.
- An agent skill ships in `skills/skruv/SKILL.md`. See
  [AI coding agents](./README.md#ai-coding-agents).

## Upgrading from 0.9.0

0.9.1 needs no code changes. [CHANGELOG.md](./CHANGELOG.md) lists the fixes.
What you may notice:

- **Keyed lists render correctly after removals.** A keyed item removed while
  other items moved could stay on the page in 0.9.0. Nothing to change; if
  you worked around it (e.g. by re-rendering twice, or by giving the list a
  new key), the workaround can go.
- **Fewer DOM moves.** A keyed node that only shifts because items before
  it were added or removed stays in the page, so focus, iframes and CSS
  animations in it are kept. Code that watches the DOM (a
  `MutationObserver`, a test counting removals) sees fewer removals and
  inserts for such nodes.
- **minidom returns nodes** from `appendChild`, `insertBefore`,
  `removeChild` and `replaceChild`, like a browser. Tests that worked around
  the `undefined` (e.g. appending first and looking the node up again) can
  use the return value.
- **New, optional:** `skruvRenderOnce: true` (with a `skruvKey`) skips
  diffing an element after its first render. See
  [Skipping unchanged elements](./README.md#skipping-unchanged-elements).

## Upgrading from 0.8

[CHANGELOG.md](./CHANGELOG.md) lists every change in 0.9.0. The ones that can
need code changes, most common first:

- **Remove `@skruv/jsx`, `@skruv/jsx-react` and `@skruv/liten` first.** These
  deprecated packages require skruv 0.8, so npm refuses to install skruv 0.9
  next to them (`ERESOLVE`). Use `"jsxImportSource": "skruv"` (or
  `"skruv/react"`) and `skruv/liten` instead; see
  [Upgrading from 0.7](#upgrading-from-07).
- **A key no longer skips a node.** A keyed node used to be skipped when its
  key was the same object with unchanged fields; now its attributes and
  children are always diffed, so it never shows stale content.
  - `skruvKeyForce` has no effect any more; remove it.
  - Fields that were added to a key only so its node would update can go.
  - Content another library added to a keyed element (e.g. in
    `skruvAfterCreate`) used to survive because the node was skipped. It is
    now removed on the next render unless the element has
    `skruvExternalChildren: true`.
- **`null` and `false` remove an attribute.** `class: active && "active"` now
  works (it wrote `class="false"`). For the text `"null"` or `"false"`, write
  `String(value)`. Attributes where `"false"` is a real value (`aria-*`,
  `data-*`, `contenteditable`, `draggable`, `spellcheck`,
  `writingsuggestions`, `preserveAlpha`) still get the text `"false"`.
- **Scoped CSS uses native `@scope`.**
  - It needs Chrome/Edge 118, Safari 17.4 or Firefox 146.
  - Selectors other than `:scope` no longer get the scope class's specificity,
    so a more specific global rule now wins over them.
  - Move `@keyframes`, `@font-face` and `@import` into a plain `style` element.
  - `utils/cssom.js` is removed. Class names are unchanged, and `css.js` no
    longer needs minidom to load in Node.
- **`skruvAfterCreate` runs once per element.** Code that relied on it running
  again on re-renders belongs in the render or the state logic.
- **SSR (`skruv-ssr`, `skruv-ssr-dev`, `skruv-ssg`)** renders each request in
  a fresh `node:vm` context:
  - The bundle must be self-contained (built with `skruv-bundle`) and must not
    use top-level await. All three commands need `esbuild-wasm`.
  - `examples/ssr/server-vm.js` is removed; use `skruv-ssr`, or
    `renderBundle` from `utils/renderBundle.js` in your own server.
  - Dynamic imports left in the bundle are not run on the server: a lazy part
    is left empty and loads in the browser. `skruv-bundle` inlines imports
    with a literal path, so only computed paths (or ones marked external)
    remain; inlined parts render on the server. Code that awaits one itself
    can check `globalThis.isSkruvSSR`.
  - Objects from the server's `fetch`, `TextEncoder` and other host APIs fail
    identity checks against the page's built-ins
    (`(await res.json()).constructor === Object` is `false`). Copy them first
    (`JSON.parse(JSON.stringify(data))`) where your code checks identity.
- **Generator helpers (`utils/generators/`):**
  - `combineGensSettled` yields once every generator has yielded, whatever the
    value; it used to wait until every value was truthy.
  - `combineGens` and `combineGensSettled` end once all their sources have
    ended, so a `for await` loop over them now finishes instead of waiting
    forever. An error from a source is thrown to the loop (it was an
    unhandled rejection).
  - `channel`, `fetcher` and `router` are no longer published. They are in
    the repository's [`experimental/`](./experimental/README.md) folder; copy
    them into your project to keep using them.
- **Tests with minidom:**
  - `checked`, `selected` and `muted` coerce to booleans.
  - `getAttribute` returns `null` for a missing attribute (it returned
    `undefined`).
- **TypeScript:** JSX children are type-checked. A component that passes its
  `children` prop on to an element should type it as `JSXChildren` (from
  `skruv/utilityTypes`).

Workarounds you can remove:

- **`cond ? "x" : undefined` for attributes.** `cond && "x"` works now.
- **Cleanup at a component's next update.** Async components get an
  `AbortSignal` that aborts as soon as they are removed; iterate state with
  `untilAborted(state, signal)`, and use `skruvOnRemove` for elements. See
  [Component lifecycle](./README.md#component-lifecycle).

## Upgrading from 0.7

Make the changes below, then the ones in
[Upgrading from 0.8](#upgrading-from-08). [CHANGELOG.md](./CHANGELOG.md) lists
every change and the release it shipped in. The ones from 0.8.0 that can need
code changes, most common first:

- **Boolean attributes take booleans.** `false` removes the attribute and
  `true` writes it, but any other value turns it on, so `checked: "true"` and
  `checked: "false"` are now both checked. Write `checked: todo.done`, not
  `checked: todo.done ? "true" : undefined`. Attributes where `"false"` is a
  real value (`aria-*`, `data-*`, `draggable`, `spellcheck`) still get the
  text `"false"`.
- **`0` and `""` render as text.** `count && span(count)` now shows `0` when
  `count` is `0`; write `count > 0 && span(count)`.
- **Assigning an array updates it in place, like objects.** A reference to the
  old array (`const old = state.list; state.list = [9]`) now shows the new
  contents; read `state.list.toJSON` first if you need a snapshot.
- **Array items keep their identity.** A reference to an item follows it
  through `splice`, `sort` and `reverse` (it used to show whatever moved into
  its slot). Assigning a value from another part of the state copies it.
- **JSX:** set `"jsxImportSource": "skruv"` (was `@skruv/jsx`) or
  `"skruv/react"` (was `@skruv/jsx-react`) and remove those packages. With
  `skruv/react`:
  - `onChange` listens for `input`, as in React.
  - camelCase SVG attributes (`viewBox`) are kept as written.
  - `class`, `for` and `onclick` are type errors.
- **liten:** `import { e, r } from "skruv/liten"` instead of `@skruv/liten`.
- **Event handlers are compared by function identity** (0.7 compared their
  source text). An inline handler now sees the current values on every render,
  and a handler whose key is dropped is removed.
- **Tests and SSR with minidom:**
  - `FormData` and form `reset()` follow browser rules: unchecked boxes are
    left out, a checkbox without a value submits `"on"`, and `"false"` no
    longer means unchecked.
  - `dispatchEvent` passes the event itself (with `target` and
    `currentTarget`).
  - Assertions written against the old behaviour need updating.
- **TypeScript:**
  - `checked` and `selected` accept only booleans, and `loop` no longer
    accepts numbers.
  - `syncify` returns `Syncified<T>`.
  - Handlers' `e.currentTarget` is the DOM element type.
  - Assign objects and arrays in state with `setState(state, key, value)`.

Workarounds you can remove:

- **Positional lists under `syncify`.** Object `skruvKey`s now work there; a
  `createState` item makes a good key.
- **Walking a form's children in minidom tests.** Use `new FormData(form)` and
  `form.reset()`, as in the browser.
- **Long import maps.** `"skruv/utils/": "./node_modules/skruv/utils/"` covers
  every utility (see [Quick start](./README.md#quick-start)), and Node resolves the same
  `skruv/...` imports through the package's `exports` map.
