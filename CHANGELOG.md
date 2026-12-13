# Changelog

## 0.10.3

### Added

- `shallow(value)` (`utils/state.js`): a subscription to a state object's or
  array's own changes only (items added, removed or moved), not to changes
  inside its items.
- `follow(source, build)` (`utils/generators/follow.js`): shows
  `build(value)` for every value of `source`, and is closed with it when its
  element is removed. With `shallow`, each row of a long list follows its
  own item, and a toggle renders that row only: 10 ms instead of 37 ms with
  `memo` alone at 10,000 rows in Chromium. The README shows the pattern
  ("Rows that update themselves").
- Plain objects at the start of an element's children are all attributes,
  merged in order (later ones win); before, a second one was an error. An
  async child can so set attributes of its element: `li({ skruvKey: todo },
  follow(todo, (t) => [{ class: t.done && "done" }, t.text]))`. The types
  allow it and check those attributes like the element's own.
- Attribute values from a promise, an async iterable or an async function
  (under `syncify`) are documented and typed: `div({ "data-filter":
  state.getGenerator("filter") })`. The attribute follows the source, and
  the types check its values like plain ones. The skill's "Very long lists"
  app now type-checks as written.
- A state subscription or `follow` gives syncify its first value at once
  (`Symbol.for("skruv.takeCurrent")` on the iterator), and syncify shows it
  in the same walk. A row that follows its todo is then complete, its own
  attributes included, when it first renders, instead of rendering again a
  moment later. Creating 10,000 such rows took 7 % longer than `memo` rows
  in Chromium, against 14 % when each row waited for its first value. A
  `getGenerator` child shows its value in the first render too.
- `memo(build, { follows: true })`: for rows that show their item's changes
  themselves; only the row's other arguments build it again.
- The skill has a "Very long lists" version of its app pattern: rows follow
  their todos, the filter is CSS, the counter is kept by the actions, and
  saving waits a second. A toggle at 10,000 rows takes 25 ms instead of
  about 70 ms in Chromium.
- `memo` rows with async components are skipped too: their components keep
  running and update the row in place. A row removed and shown again starts
  its components anew.

### Changed

- `npm run sizes` (`scripts/sizes.js`, run by `pre-release`) prints what the
  core and the usual combinations of modules cost an app, minified, gzip and
  brotli, and fails when one is over its limit: 2,600 B brotli for the core,
  6,300 B for core + state + syncify + memo, 6,700 B with scoped CSS and
  `follow`. `pre-release` no longer needs the `gzip`, `brotli` and `du`
  commands.
- `skruv-ssg` checks its arguments: a location that is not an http(s) URL
  (as when the arguments are swapped) or a bundle it cannot read stops it
  with a one-line message and the usage, instead of a stack trace.
- The skill's testing section mocks the clock for apps that wait (a save a
  second after a change): its `tick` uses `setImmediate`, which keeps
  working under `mock.timers`.
- `skruv-bundle` and `skruv-bundle-react` take their esbuild options from
  `utils/esbuildBundleOptions.js`, so code that bundles in the same process
  builds exactly what the commands build. The tests use it, and run their
  independent child processes at the same time: `npm test` takes about
  6.5 s instead of about 9 s on a 12-core machine.

- Copying vnodes and arrays in `syncify` skips the checks for async parts
  that they cannot have; creating a 10,000-row `memo` list is about 20 %
  faster in Node.
- `untilAborted` is an iterator object instead of an async generator, and
  passes values of skruv's own sources (state subscriptions, `fromCallback`,
  `interval`) straight through. Each value costs less, and no reaction is
  left on the abort promise for every value.
- A stopped component's signal aborts with one shared `AbortError`, and
  sources that are not functions (which never see a signal) get no
  `AbortController`.
- syncify keeps what it knows about a source in one record instead of six
  maps, and stops a removed row's state subscription without waking it just
  to end. With `follow`, clearing 10,000 rows that update themselves takes
  159 ms in Chromium, against 251 ms with a generator per row before these
  changes (137 ms for `memo` rows without a subscription).
- `examples/ssr-data/`: a server-rendered page that sends the state it
  loaded to the browser, as JSON in the page, so the browser does not load
  the data again. The agent skill shows the same in its SSR section, tested
  by `tests/skill.test.js`.
- `memo` (`utils/memo.js`) wraps a row function so a row is built again
  only when its `createState` item or its extra arguments changed. syncify
  reuses its copy of an unchanged row and render skips it, so changing one
  item of a long list no longer diffs every row: toggling one row of
  10,000 took 25 ms instead of 293 ms in Chromium in a plain list, and
  69 ms instead of 414 ms in a todo app with filters and a counter. A row function can be
  passed to `map` directly (`todos.map(row)`): the index and array that
  `map` adds are not compared, so they do not rebuild every row. The
  agent skill's app pattern and the todo example use it.
- `versionOf(value)` (`utils/state.js`): how many times a state object or
  anything in it has changed.
- A `style` attribute given an object (`style: { color: "red" }`) logs a
  console warning, once per page, that `style` takes CSS text. It is still
  written as `"[object Object]"`, as before, but no longer silently.
- The README and the skill say that skruv must own the DOM it renders
  into: nodes added by other code are removed at the next render, and
  unkeyed elements after them are recreated. Only the inside of a
  `skruvRenderOnce` element (and `skruvExternalChildren`) is left alone.
- minidom lowercases attribute names on HTML elements in `setAttribute`,
  `getAttribute` and `removeAttribute`, as a browser does. A camelCase
  attribute (`tabIndex: 0`) is now dropped in server-rendered HTML too,
  instead of being written on the server and removed in the browser.
- `skruv-bundle`, `skruv-ssr` and the other tools, and
  `utils/renderBundle.js`, say how to install `esbuild-wasm` when it is
  missing, instead of failing with `ERR_MODULE_NOT_FOUND`.
- An attribute key starting with `on` whose value is a string, number or
  `true` (`only: "yes"`, `one: 1`) now throws a `TypeError` that names the
  key and explains that `on…` keys are event listeners. Before, the browser
  threw an opaque error from `addEventListener`, and the server dropped the
  attribute silently. Functions, listener objects, `null`, `undefined` and
  `false` work as before.
- Free-text attributes are typed `string | number` everywhere. Before, some
  accepted numbers (`width`) and others did not (`height`, `rows`, `size`),
  although every value is written as text.
- The package publishes only what apps use (a `files` list): 210 kB packed,
  down from 382 kB, and 98 files, down from 174. Gone: the repository's CI
  and site files, the test suite (except the `render`, `syncify` and `keys`
  tests that the docs point to), source maps of the examples, the `.ts`
  sources next to their `.d.ts` files, and the lint and typecheck scripts.

### Fixed

- Docs: state holds copies, not references, of other state objects
  (`state.editing = todo` stores a copy, so `state.editing === todo` is
  false). The README and the skill now say so, and their `memo` examples,
  which compared such a reference, compare an id instead.
- The agent skill: its app pattern types the state restored with
  `JSON.parse` (which made the whole state `any` under `checkJs`), and it
  lists `memo`, `versionOf` and how to type a row's state item.
- TypeScript: `isSkruvSSR` and `skruvSSRScript` were declared only inside
  this repository, so `globalThis.isSkruvSSR` failed to type-check in apps.
  The declarations are now published and referenced from
  `skruv/utilityTypes`.
- The agent skill did not say that the server-rendered page needs the app's
  `script` (`globalThis.skruvSSRScript`). An app built from it was served
  complete but never became interactive. The SSR section now has a full
  example, tested by `tests/skill.test.js`, and the README says the same.
- Development: `npm run lint` and `npm run typecheck` failed on an install
  without the lockfile, which picked up `@biomejs/wasm-nodejs` 2.6.11. Its
  `fileFeatures` needs `ignoreKind`. `scripts/biome.js` now passes it, and
  every devDependency is pinned to an exact version.

## 0.10.2 (2026-12-12)

### Fixed

- A number input bound to a number (`value: n` with
  `oninput: (e) => { n = e.currentTarget.valueAsNumber }`) could not be
  typed into: since 0.10.1 every render wrote the number back, so typing
  `1.05` gave `15`. A number `value` is now compared with the field by
  number (`"1.0"` shows `1`; an empty or partial field is `NaN`), and the
  field is left alone when it already shows the value.
- SSR: `<!--` followed by `<script` in a `script`'s text kept the element
  open, so the rest of the page became script text. One string from a user
  in an inline JSON `script` broke the page (no script ran). `<!--` in
  script text is now written as `<!--`, which reads the same in JSON
  and JS strings.

## 0.10.1 (2026-12-12)

### Fixed

- SSR: text inside `<script>` and `<style>` could end its element when it
  held a closing tag in another case (`</SCRIPT>`, `</Style >`). Only
  `</script>` and `</style>` in lowercase were escaped, so user data in an
  inline JSON `script` could inject HTML and run script (XSS) in pages from
  `skruv-ssr`, `skruv-ssg` and `renderBundle`. Every `</script` and `</style`
  is now written as `<\/script` and `<\/style`, whatever its case and
  whatever follows it; `<\/` reads as `</` in JSON and JS strings, so the
  data does not change. The browser was not affected. Upgrade if a page
  puts text from users in a `script` or `style`.
- SSR: attribute names were written as given, so a name such as
  `x onmouseover=alert(1) y` (from an attributes object with keys from
  users) added attributes in server-rendered pages, while a browser throws on
  it. minidom's `setAttribute` now throws an `InvalidCharacterError` for a
  name that is empty or has ASCII whitespace, NUL, `/`, `=` or `>`, as
  browsers do, so such a render fails on the server too.

### Changed

- `value`, `checked`, `selected` and `muted` reset what the user changed on
  every render, not only when the given value changed. Before, if the user
  typed into `input({ value: "" })` and the next render passed `""` again,
  the typed text stayed, so clearing an input after submit did not work.
  The property is written only when it differs, and `null`/`undefined`
  still leave it alone. An app that passes a fixed `value` and relies on the
  user's text surviving a re-render must keep that text in state
  (`oninput`) or leave the key out.

### Documentation

- Known limits, now documented in the README and the skill: a `skruvKey` must
  be unique in the whole page (rendered in two places, the first loses its
  node); attribute names on HTML elements must be lowercase (`tabIndex` is
  silently removed); element names starting with `skruv` are reserved and
  dropped in the browser.

## 0.10.0 (2026-12-12)

Migration checklist: [Upgrading from 0.9.1](./UPGRADING.md#upgrading-from-091).
Check every `skruvText` before upgrading: its text is no longer escaped, so
text from users in one is now an HTML injection (see Fixed).

### Added

- An agent skill in `skills/skruv/SKILL.md`, published with the package. It
  teaches coding agents how to build, test and server-render skruv apps for
  this version. `tests/skill.test.js` runs its examples, so they stay
  correct. See README "AI coding agents".

- `skruvOnError: (error) => content`: the nearest element around a failed
  async component (a generator that throws, a promise that rejects) with
  this attribute handles the error, and what it returns is shown in place of
  the component. A source shown in several places shows the fallback in
  every place that has a handler; if a place has none, or a handler throws,
  the error is thrown as an unhandled rejection. A failed source never holds
  up `hydrationPromise`. See README "Errors in async components".
- `addLoader(component, loader, ms, signal)`: the component is called with
  an `AbortSignal`, which aborts when the loader ends or when the optional
  `signal` aborts. It was called with no arguments, so a component that
  used its signal (e.g. `untilAborted(state, signal)`) threw.

### Changed

- `skruv-ssr` and `skruv-ssr-dev` render pages for `--origin` (default
  `http://localhost:$PORT`), not for the request's `Host` header. Before, a
  client could set `Host: evil.example` and the page's `location` (and so
  its links, and `fetch(new URL(path, location))` during SSR) pointed there.
  A request target that is not a path (`GET http://other/ …`) is a 400.
  Deployments that relied on the Host header for absolute URLs must pass
  `--origin=https://their.site`.
- `renderBundle` no longer returns `status` among the headers, so the
  servers no longer send a `status:` response header next to the status
  code.
- `skruv-ssr` and `skruv-ssr-dev` print "listening on …" once they listen,
  with the real address (every interface unless `$HOST` is set; it said
  `127.0.0.1` before). A port in use is a clear message and exit code 1
  instead of an unhandled `error` event after a "listening" line.
- When an async child yields, its parent re-renders as before, but siblings
  that did not change are no longer diffed again. Syncify only changes a
  vnode by writing a new result into it, and then re-renders that vnode
  itself, so a sibling that is the same vnode in the same element is up to
  date. With a 1,000-row list next to a counter, a counter update takes
  about 1.1 ms instead of 2.8 ms (minidom). A `render(dom)` call of your own
  still diffs the whole tree. Changes made to the DOM by hand inside such a
  sibling now stay until that part is rendered again.
- `getGenerator(key)` no longer repeats a primitive value that did not
  change: it wakes on every change of its parent, so changing another key
  yielded the same value again. Objects and arrays are still yielded on
  every change, since they may have changed inside.
- Custom elements: a function attribute (a callback prop) is passed on as
  it is under `syncify`, instead of being called as a component, and is set
  only as a property (its source is no longer written as an attribute).
  Async sources (promises, async iterables) given directly are still
  resolved; async functions are passed on like other functions.

### Fixed

- SSR: text is escaped with `&` too. Text such as `a &lt; b` was shown as
  "a < b" in server-rendered and SSG pages (until hydration fixed it).
- `skruvText` writes its text as it is, as documented. Its text was escaped,
  so raw HTML fragments showed as text and JSON with `<` or `>` was changed.
  It is not escaped now: never put untrusted text in it.
- A `skruvText` rendered as the page root (e.g. a robots.txt) now works with
  `skruv-ssg`, `skruv-ssr` and `renderBundle`. They wrote an empty
  `<html></html>`, or failed with "No parent to render to" when the app also
  rendered at load: each render's document kept pointing at the replaced
  `<html>`. Its text is written unescaped, with no doctype or content type.
- `css`: two different stylesheets whose 32-bit hashes collide got the same
  class, and only the first was emitted. A colliding stylesheet now gets a
  numbered suffix on its class (`skruv-css-scope-<hash>-1`).

- An async component that failed before its first result held up
  `hydrationPromise` forever, so a page that renders after it never
  rendered. A failed source no longer holds it up. Without a `skruvOnError`
  the error is still thrown as an unhandled rejection, and a server render
  still fails.
- Custom elements: a new object or array passed as a prop now reaches the
  element. Attribute values were compared as text, so every object looked
  like `"[object Object]"` and the element kept the first one. Objects and
  arrays are now compared by identity, like functions; strings and numbers
  are still compared as text. Mutating the same object and rendering again
  does not set the prop again: pass a new object.
- Rendering something that is not a vnode or text (usually an async
  component, promise or function given to `render` without `syncify`)
  throws `TypeError: cannot render … in <parent>: syncify the tree first`.
  It failed with an unrelated error such as "Cannot read properties of
  undefined".

## 0.9.1 (2026-12-01)

No code changes are needed to upgrade from 0.9.0; see
[Upgrading from 0.9.0](./UPGRADING.md#upgrading-from-090). Upgrade soon if
your app reorders and removes keyed items in the same render: 0.9.0 can leave
a removed item on the page (first entry under Fixed).

### Added

- `skruvRenderOnce: true`: skruv renders the element the first time and
  then leaves it, its attributes and its children as they are on later
  renders from a parent with the same `skruvKey` (its own async children
  still update it). It needs a `skruvKey`: without one it throws, since an
  element matched by position could keep another item's content. This is a
  cheap way to skip diffing list items whose content does not change, since
  0.9 diffs keyed nodes every time. Swapping two of 1,000 keyed rows takes
  about 3 ms with it instead of 11 ms (Chromium, direct `render`).

### Fixed

- Keyed lists: an item removed while other items moved could stay on the
  page (e.g. `[a, b, c]` → `[c, a]` showed `c a b`; 108 of the reorders of up
  to four items were wrong, in 0.8 and 0.9.0 alike). Nodes left over are now
  removed after every keyed node is in place.
- Keyed lists: a node that only shifts because items before it are added or
  removed is no longer taken out of the page and put back, which lost focus
  (and the caret) in an input inside it and restarted iframes and CSS
  animations. E.g. adding an item right before the one being edited, or
  deleting an item above the last one.
- minidom: `appendChild`, `insertBefore`, `removeChild` and `replaceChild`
  return a node like the DOM's (the inserted node, or the node taken out for
  `removeChild` and `replaceChild`). They returned `undefined`, so
  `const el = parent.appendChild(…)` worked in a browser but not under
  minidom.

## 0.9.0 (2026-11-30)

Migration checklist: [Upgrading from 0.8](./UPGRADING.md#upgrading-from-08).

The deprecated `@skruv/jsx`, `@skruv/jsx-react` and `@skruv/liten` packages
require skruv 0.8: remove them before upgrading, or npm refuses to install
skruv 0.9 next to them.

### Breaking changes

- **Keyed nodes are always diffed.** A `skruvKey` only decides which DOM node
  is reused; its attributes and children are then diffed like any other
  node's. Before, a node whose key was the same object with unchanged fields
  was skipped, so anything it showed that was not a field of the key could
  stay stale without any warning. `skruvKeyForce` is no longer needed and
  has no effect.
- **Children skruv did not render are removed from keyed nodes too.** An
  unchanged key used to protect content added by another library (e.g. in
  `skruvAfterCreate`). Give such elements the new `skruvExternalChildren:
  true`: skruv then manages their attributes but never their children, keyed
  or not.
- **`channel`, `fetcher` and `router`** moved from `utils/generators/` to
  `experimental/` and are no longer published to npm: they are experimental
  (`fetcher` and `router` are written for a PostgREST backend). To keep using
  them, copy them from the repository into your project.
- **`combineGensSettled`** yields once every generator has yielded at least
  once, whatever the value. Before, it waited until every value was truthy, so
  a generator yielding `0`, `""` or `false` held it back.
- **`skruv-ssr`, `skruv-ssr-dev` and `skruv-ssg`** render each page in a new
  `node:vm` context (through the new `utils/renderBundle.js`), so the app,
  skruv and the document are fresh for every request and nothing is shared
  between concurrent requests (before, e.g. `location` read after an `await`
  could be another request's). The bundle must be self-contained (built with
  `skruv-bundle`; a static import is an error) and must not use top-level
  await. `esbuild-wasm` is now needed for all three. `examples/ssr/server-vm.js`
  is removed: `skruv-ssr` does what it did, without its memory growth (a
  context that ran a `vm.SourceTextModule` is never freed in Node 26) or the
  `--experimental-vm-modules` flag.
- Dynamic imports that remain in the bundle are not run during SSR: they fail
  with an error marked `skruvSSRSkipped` (before, the commands ran them on the
  server). `skruv-bundle` inlines imports with a literal path, so those still
  run on the server; only computed paths (or ones marked external) remain.
- `null` and `false` remove an attribute, as they render nothing as
  children (before, they were written as the text `"null"` and `"false"`, so
  `class: active && "active"` gave `class="false"`). Attributes where
  `"false"` is a real value (`aria-*`, `data-*`, `contenteditable`,
  `draggable`, `spellcheck`, `writingsuggestions`, `preserveAlpha`) still get
  the text `"false"`. Write `String(value)` to keep the old output.
- **Scoped CSS (`utils/css.js`)** uses native CSS `@scope` instead of
  rewriting selectors, so it no longer parses CSS and the bundled CSSOM
  parser (`utils/cssom.js`) is removed. Requires Chrome/Edge 118, Safari 17.4
  or Firefox 146. Class names are unchanged. Differences from the rewritten
  selectors: selectors other than `:scope` no longer get the class's
  specificity (`p` was `.skruv-css-scope-… p`), so a more specific global
  rule now wins over them; between equally specific rules the closer scope
  wins; and at-rules that cannot be nested (`@keyframes`,
  `@font-face`, `@import`) are ignored inside a scoped stylesheet; put them in
  a plain `style` element.
- **`skruvAfterCreate`** runs once per element: the first time skruv renders
  it (a new element, or one taken over from server-rendered HTML). It used to
  run again whenever a render passed a different function, so an inline arrow
  ran on every render.
- **JSX children are type-checked** (TypeScript): an element's children must
  be renderable (no plain objects or symbols); they were typed `any`. A
  component that passes its `children` prop on to an element should type it
  as `JSXChildren` (new export of `skruv/utilityTypes`). Children are not
  checked against the element's content model.

### Added

- `skruvExternalChildren: true`: another library owns the element's
  children (e.g. one attached in `skruvAfterCreate`). skruv sets the
  element's attributes but never adds, changes or removes its children.
- Teardown: `skruvOnRemove: (element) => {}` is called after skruv removes
  the element or an ancestor of it. Async components (generator functions and
  async functions) get an `AbortSignal` that aborts as soon as the component
  is no longer used (removed, or its parent yields a tree without it), and
  `untilAborted(iterable, signal)` (`utils/generators/untilAborted.js`) ends
  a `for await` loop over state when it does. Before, a component stopped
  only at its next update, and under minidom only replacement was noticed.
  Async iterables given directly are closed with `return()`; a component
  removed before its first result no longer holds up `hydrationPromise`; a
  stopped function component starts again when its parent yields it again.
- `utils/renderBundle.js`: `compileBundle(source)` and
  `renderBundle(bundle, url)`, to render a bundle from your own server.
- `syncify`: an async source that fails with an error marked
  `skruvSSRSkipped` renders nothing and does not hold up `hydrationPromise`,
  so a lazy part built on a dynamic import that remains in the bundle is left
  empty on the server and loads in the browser.
- SSR: an error in one render fails that request (500) instead of stopping
  the server, and timers a render leaves are cleared.
- SSR: a render that has not finished after 10 seconds fails and releases its
  context; `--render-timeout=<duration>` (`500ms`, `30s`, `2m`, `0` for none)
  on `skruv-ssr`, `skruv-ssr-dev` and `skruv-ssg` changes it.
- State: a console warning when assigning to a key replaces an object or
  array that a `for await` loop still iterates over (directly or a value
  inside it), e.g. `state.list = null`. That loop gets no more updates.

### Changed

- The optional `esbuild-wasm` peer dependency (used by `skruv-bundle`) is
  `^0.28.2`.

### Fixed

- A keyed element whose existing children were all removed in the render
  that first gave it its key (e.g. taken over from server-rendered HTML) was
  not registered under that key, so a later reorder recreated it instead of
  moving it.
- Generator helpers (`utils/generators/`):
  - `fromCallback` dropped values that arrived while the consumer was busy
    (three calls in a row yielded only the first); they are now queued. Its
    `setup` also gets a `done` function, which ends the iteration (or, with
    an error, throws it to the consumer after the queued values), and an
    `AbortSignal` that aborts when the iteration ends. It may return a
    cleanup function, called at the same time.
  - `combineGens` and `combineGensSettled` never closed their sources, so a
    removed component built on them kept its state subscriptions. Ending them
    now closes every source, and they end once all sources have ended
    (before, they never ended). A source that throws closes the others and
    the error is thrown to the consumer (before, it was an unhandled
    rejection).
  - `fromCallback`, `combineGens`, `combineGensSettled`, `waitGen` and
    `interval` end at once on `return()`: as async generators, they only
    noticed it after their next value, so `untilAborted` over
    `interval(2000)` took up to two seconds to end.
- `syncify`: async components inside a list item that a new yield replaces,
  or inside a result no place could show, no longer keep running
  (an inline one was started again on every yield of the list, so a list of
  52 items had 1,377 running after 50 pushes) or keep that copy in memory
  (a module-level one).
- `syncify`: a component with a stable identity that a parent generator
  yields again no longer keeps every earlier copy of the parent alive until
  it produces another result (forever for a promise or async function, or
  for an async generator that has finished or is idle).
- `syncify`: a component with a stable identity (e.g. a module-level function
  or async generator function) that a parent generator yields again no longer
  freezes. Function components are called again, and an async component
  updates every place it is used.
- An attributes object made in another realm (an iframe, or JSON fetched
  during SSR, which runs in a `node:vm` context) is used as the element's
  attributes; it was taken for a child, and rendering failed.
- State: plain objects and arrays made in another realm (an iframe, or JSON
  from `fetch` during SSR, which runs in a `node:vm` context) are reactive.
  They were stored as plain values, so changes inside them did not wake
  loops; a Map or Set from another realm now gets its warning too.
- Types: an async function (or any function returning a promise) is accepted
  as a child, as it already was at runtime and in JSX, and any thenable is
  accepted where a `Promise` was required. What it resolves to is still
  checked against the element's content model.
- `cssTextGenerator` no longer loses a stylesheet registered while it is
  suspended, and several instances (e.g. two `style` elements) all update.
- `skruv-bundle`: the CSS minification of `` css`…` `` templates finds them
  with a scanner instead of a text search. Text that only looks like a tag (in
  comments, strings, regular expressions, or names like `mycss`) is ignored,
  templates with `${…}` are minified (the expressions are kept), and a
  template that is not valid CSS is left as written with a warning. Before,
  any of these stopped the minification of every template in the file.
- `skruv-bundle`: imports of JSON and other non-JS files work (they were
  parsed as TSX). JS files keep JSX support, as before.
- minidom: `getAttribute` returns `null` for a missing attribute, like a
  browser (it returned `undefined`, and the value of an inherited member for
  names such as `constructor`).
- minidom: `checked`, `selected` and `muted` coerce to booleans like in a
  browser and reflect the attribute until set.
- minidom: `contains()` and `isConnected` follow the tree (`contains` always
  returned `true`), so during SSR an async component stops when an ancestor,
  not just its parent, is removed.
- minidom: `location.assign()` and `location.replace()` threw ("Class
  constructor Location cannot be invoked without 'new'"), so an app that
  navigated with them failed during SSR. They navigate in place, resolving
  relative URLs like a browser.
- minidom: `insertBefore(node, null)` inserted the node before the last
  child; like the DOM, it now appends.

## 0.8.0 (2026-11-29)

Migration checklist: [Upgrading from 0.7](./UPGRADING.md#upgrading-from-07).

`@skruv/jsx`, `@skruv/jsx-react` and `@skruv/liten` were released as 0.8.0 at the
same time: deprecated packages that re-export skruv's `skruv/jsx-runtime`,
`skruv/react/jsx-runtime` and `skruv/liten`. The standalone liten repository is
archived.

### Breaking changes

- **State (`utils/state.js`)**
  - Assigning an array to a key (`state.list = [...]`) updates the existing
    array in place instead of creating a new one, like objects already did.
  - Array items keep their identity when the array is reordered (`splice`,
    `sort`, `reverse`, …): a reference to an item follows that item.
  - Assigning a state value from another part of the state copies it instead
    of sharing it.
  - TypeScript: reads are typed as `State<T>` (`utils/stateTypes.js`).
    Object- and array-valued keys are written with
    `setState(state, key, value)`; plain `=` only type-checks for primitive
    values.
- **Attributes**
  - Boolean attributes (`disabled`, `checked`, `open`, … and the other
    boolean attributes of the HTML standard): `false` removes the attribute
    and `true` writes it as `""`. Previously `false` was written as `"false"`,
    which turns the attribute on.
  - `muted` is also set as a DOM property, like `checked`, `selected` and
    `value`.
- **Rendering:** `0` and `""` render as text; previously they rendered nothing.
  `count && el` now renders `0` when `count` is `0`.
- **JSX:** the runtimes ship with skruv. Set `jsxImportSource` to `skruv` or
  `skruv/react`. The `@skruv/jsx` and `@skruv/jsx-react` packages are
  deprecated (their last versions re-export skruv's runtimes), and skruv no
  longer lists them as peer dependencies. `skruv-bundle`,
  `skruv-bundle-react` and `skruv-ssr-dev` use the new import sources. Unknown
  tags without a dash are type errors in both runtimes (they were typed `any`).
- **React-style JSX (`skruv/react`)**
  - The attribute types are derived from skruv's element types, so they match
    what the runtime converts. HTML names (`class`, `for`) and lowercase
    handlers (`onclick`) are type errors.
  - camelCase SVG attributes (`viewBox`, `gradientTransform`, …) are kept
    as written; they were lowercased, which browsers ignore.
  - `onChange` listens for `input`, as in React (camelCase `onChange` used to
    become `onchange`).
- **liten** is part of skruv: `import { e, r } from "skruv/liten"`.
  `@skruv/liten` is deprecated and re-exports it.
- **minidom (`utils/minidom.js`)**
  - `FormData` and form `reset()` follow browser rules: unchecked, disabled
    and button-type controls are left out, checkboxes default to `"on"`,
    textareas use their text content, selects submit every selected option,
    and the string `"false"` no longer counts as unchecked/unselected.
  - `dispatchEvent` passes the event itself to handlers (so `type`, `detail`
    etc. are available) and sets `target`/`currentTarget`; it used to pass a
    copy without them.
- **Types**
  - `render` and the element types use the browser's DOM types; minidom's
    classes no longer replace them (e.g. `e.currentTarget` in handlers is the
    DOM element).
  - `checked` and `selected` only accept booleans, `loop` no longer accepts
    numbers.
  - `syncify` returns `Syncified<T>` (async parts typed as their result or
    `null`) instead of `T`.

### Added

- Custom elements are typed: any attribute (known HTML attributes are still
  checked) and any HTML content as children.
- Custom events can be typed for every element by extending
  `SkruvCustomEventMap` in `skruv/utilityTypes`.
- `JSX.Element` and `JSX.ElementType`: JSX expressions and component props
  are type-checked.
- Missing boolean attributes in the types (`allowfullscreen`, `novalidate`,
  `switch`, `alpha`, the `shadowroot*` attributes on `template`, …), and
  `credentialless`, `disablepictureinpicture`, `disableremoteplayback`.
- State: iterators have `return()` (ending a `for await` releases a pending
  wait); console warnings when storing values that are not reactive (Map, Set,
  class instances) or using the reserved keys `getGenerator`/`toJSON`;
  `toJSON` is a detached plain snapshot.
- minidom: `getDocumentElement()`, an exported constructible `Location`, and
  `createElement`, `append`, `replaceWith`, `remove`, `hasChildNodes`,
  `lastChild`, `lastElementChild`, `localName`, `nodeValue`.
- Types for the minified builds (`skruv/skruv.min.js`,
  `skruv/liten/index.min.js`).

### Fixed

- An async component whose element was replaced by another element with the
  same tag kept running and could overwrite the new content; it now stops
  (and its `finally` block runs) on its next update.
- State: a change made while a subscriber was busy could be lost; a
  synchronous burst of changes is now delivered as one update.
- liten: rendering fewer children than before threw when the removed nodes
  were text; `checked: false`/`selected: false` now reset the property.
- Types: `select` accepts `optgroup` children, `fieldset` accepts flow
  content, `circle` accepts presentation attributes, `null`/`undefined`
  children are accepted, async iterables (such as state generators) and
  generators yielding arrays are accepted as children, and a stray
  attribute named `// is` was removed.
- `skruv-ssr`/`skruv-ssr-dev` no longer use `undefined` as the path when a
  request has no URL.
