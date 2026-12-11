# SSR → hydration: the full flow, end to end

This folder is a complete, working example of the one flow that actually matters for
skruv SSR: **the server emits a complete HTML document, the browser executes the same
app code, and the reconciler patches the existing DOM into the live app** — no
framework runtime on the server beyond minidom, no double render, no flash.

Everything below was verified against the real artifacts (the built `index.min.js`
bundle served by `skruv-ssr`, then loaded in a browser). See the "Verified behavior"
section at the bottom.

## What you get

- A complete HTML document on the wire (doctype, head, body, styles, content) —
  crawlable, fast first paint.
- The app becomes fully interactive when the inlined script executes: listeners are
  attached and state subscriptions wake and patch the existing DOM in place.
- The `skruv*` helper elements are invisible in the final page: they are serialized
  away on the server and pruned from the DOM on the client.

## The three moving parts

1. **The app** (`index.js`) — ordinary skruv code: a tree built from `elementFactory`
   elements, wrapped in `syncify`, rendered with `render`. Two additions make it
   SSR-capable:
   - `!!globalThis.skruvSSRScript && script({ type: 'module' }, globalThis.skruvSSRScript)`
     in the tree. On the server the server sets `globalThis.skruvSSRScript` to the
     bundle source, so the document carries the app inlined. In the browser it is
     `undefined`, so the script is _not_ part of the client tree (the reconciler
     prunes the inlined element — it already executed).
   - A `doRender` that `await`s `hydrationPromise` before `render(dom)`, and
     `export default doRender`. Awaiting the promise means the server serializes a
     _complete_ document (all async work finished), and the client does not overwrite
     the existing document with an _incomplete_ tree.
2. **The bundle** (`index.min.js`) — the app plus skruv, self-contained, built with
   `skruv-bundle` (`npm run build-ssr` in this repo). The server reads it as a string;
   the browser executes it as an inline module.
3. **The server** — anything that can run the bundle in a minidom environment and
   respond with the serialized document:
   - `skruv-ssr ./index.min.js` (node, `utils/ssr.js`) — per request: a **fresh
     `node:vm` context** with a minidom document, `location` (the request's
     path on `--origin`, default `http://localhost:$PORT`; never the `Host`
     header) and
     `skruvSSRScript`; the bundle runs in it, the exported `doRender` is
     awaited, and `toHTML` of that document is the response. See "Fresh realm
     per request" below.
   - `skruv-ssr-dev ./index.ts index.min.js` — same, plus rebuild-on-change and
     live reload.
   - `skruv-ssg 'https://skruv.io/' index.min.js index.html` — no server at all:
     render once to a static file (this is how the checked-in `index.html` was
     produced).

## The flow, step by step

**Server side** (`minidom` imported → `globalThis.isSkruvSSR = true`):

1. The module runs: `createState` builds the state, the tree is created, `syncify`
   starts all async children, `doRender` waits for `hydrationPromise` (every async
   child has produced its first result).
2. `render(dom)` writes the tree into minidom's document. With `isSkruvSSR` set,
   `skruv*` nodes are **kept** in the tree (on the client they would be filtered out
   — see below).
3. `toHTML` serializes. The `skruv*` elements are _transformed_, not emitted as tags:

   | element                                                       | in the wire format                                                                                                                   | on the client                                                                                                        |
   | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
   | `skruvText`                                                   | **raw output** of its text children (no tag, not escaped) — for JSON, robots.txt, raw HTML fragments. Never put untrusted text in it | pruned from the DOM (it is filtered out of the client tree, so the leftover text node is removed as an excess child) |
   | `skruvComment`                                                | an HTML comment `<!--…-->`                                                                                                           | pruned (filtered out of the tree, removed as an excess child)                                                        |
   | `skruvHeader` (`name`/`value`; `status` sets the HTTP status) | an HTTP response header; nothing in the markup                                                                                       | pruned (filtered out of the tree, removed as an excess child)                                                        |
   | `skruvWaitForNotEmpty` / `skruvFinished` / `skruvKey` / …     | plain attributes (skruv-prefixed attributes are never serialized)                                                                    | inert — skipped by the attribute loop                                                                                |
   | the injected `script`                                         | an inline `<script type="module">` with the bundle                                                                                   | pruned (the child is `false` in the client tree, since `globalThis.skruvSSRScript` is undefined in the browser)      |

   The document root also selects the preamble: `html` → `<!DOCTYPE html>` +
   `content-type: text/html; charset=utf-8`; `svg`/`math`/`feed`/`urlset` → XML
   prologues + the matching content types.

**Client side** (browser, the inlined module executes):

4. The app module runs again from scratch: new state (same initial values), the same
   tree, `syncify` re-runs the async children.
5. `doRender` awaits `hydrationPromise`, then `render(dom)` reconciles **against the
   document that is already there**: matching elements are updated in place
   (attributes synced, event listeners attached), children are keyed/reordered as
   needed, and the skruv* artifacts + the inlined script are pruned as excess
   children. Nothing is re-created that already matches.
6. The app is live: state mutations wake the subscriptions and patch the DOM.

### The `skruvText` root edge case

The table above covers `skruv*` as _children_ — children are always filtered out of
the client tree. A `skruvText` vnode that is the **root** of a `render()` call takes
a different path on the client: `render` executes its first child _into_ the
container (`render(current.c[0], currentNode)`), so the container element is
**replaced** by the rendered content (e.g. a bare text node), which becomes the
document's root. Use this for raw documents: `skruv-ssg` and `skruv-ssr` write that
text as it is (no doctype, no content-type header), for example a robots.txt:

```js
const doRender = async () => {
  render(skruvText("User-agent: *\nAllow: /\n"))
}
doRender()
export default doRender
```

Don't mix it with an HTML document root.

## Verified behavior

- `skruv-ssr examples/ssr/index.min.js` served: `200`, `content-type: text/html;
  charset=utf-8`, and the `x-test: test` response header from the example's
  `skruvHeader`; the body is the complete document (doctype, head, content, inline
  module script). The wire format contains the raw `test` text and `<!--test-->`
  comment but **no `skruv*` tags**.
- Loading that exact response in a browser: after the inlined module executed,
  `<body>` contained only `<main>` (all scaffolding pruned); title/h1/list rendered
  from state; submitting the form prepended a new item and `form.reset()` cleared
  the input; clicking an item's link removed it; the `<title>` (driven by
  `getGenerator`) updated on every wake — full reactivity after hydration, with no
  console errors.
- SSG raw root: `render(skruvText('User-agent: *\n…'))` rendered by `skruv-ssg`
  (or `renderBundle`) produces exactly `User-agent: *\n…`, unescaped — no doctype,
  no content-type header.

## Fresh realm per request

`skruv-ssr`, `skruv-ssr-dev` and `skruv-ssg` (all through
`utils/renderBundle.js`) run every render in a **fresh `node:vm` context**: a
fresh copy of the app and of skruv (state, syncify's hydration state, the
minidom document from `getContext()`, `location`). Concurrent requests share
nothing, and after the response the context is garbage collected, including
a reactive app's never-ending subscriptions; timers the render left are
cleared. An error in one render (e.g. a rejected promise nobody handles)
fails that request with a 500, not the server.

- The bundle is turned into a classic script once at startup (with
  `esbuild-wasm`) and reused for every request. It must be **self-contained**
  (`skruv-bundle`, `npm run build-ssr` here): a static import is an error. It
  must not use top-level await; await in the exported `doRender` instead.
- It runs as a script rather than a `vm.SourceTextModule` because Node 26
  never frees a context that ran a `SourceTextModule` (about 330 kB per
  request), and scripts need no `--experimental-vm-modules` flag.
- **Dynamic imports left in the bundle are not run on the server.**
  `skruv-bundle` inlines every `import()` with a literal path
  (`import("./chart.js")`, `https://` URLs), so such a part is in the bundle
  and renders on the server like any other. An `import()` that remains (a
  computed path, such as `const url = "./chart.js"; import(url)`, or one marked
  external) fails with an error marked `skruvSSRSkipped`: a lazy part built on
  it, such as `div(() => import(url).then((m) => m.default()))`, renders empty
  and `hydrationPromise` does not wait for it; in the browser it loads after
  hydration. An async generator keeps what it yielded before the import. Code
  that awaits a dynamic import itself can check `globalThis.isSkruvSSR`.
- **Render timeout:** a render that has not finished after 10 s (e.g. a
  promise that never settles keeps `hydrationPromise` pending) fails, and its
  context is released. `--render-timeout=<duration>` changes it (`500ms`,
  `30s`, `2m`; `0` for none). The limit also stops a synchronous endless loop
  while the bundle evaluates. Without a timeout, `skruv-ssg` on a page that
  can never finish exits with Node's "unsettled top-level await" (code 13),
  since nothing else is left to run.
- **Globals come from the server's realm.** The context provides the server's
  own `fetch`, `Response`, `TextEncoder`, `crypto`, timers and so on (see the
  main README for the list). What they return is not from the page's realm:
  `(await res.json()).constructor === Object` and
  `new TextEncoder().encode(s) instanceof Uint8Array` are `false` on the
  server. `res instanceof Response` works, and `createState` makes such
  objects and arrays reactive like any other. Copy data into the page's realm
  (`JSON.parse(JSON.stringify(data))`) where your own code checks
  `constructor` or `instanceof`.
- Verified: back-to-back and concurrent requests each render their own
  initial state and `location`, about 1–2 ms per request, with no memory
  retained per request after GC.

## Adapting it

- Not inlining the bundle? Link the script normally (`script({ type: 'module',
  src: '/index.min.js' })`) and drop the `globalThis.skruvSSRScript` child — the
  reconciler will keep the linked script element (it is in the client tree too).
- Container-scoped apps (an element in a host page) work the same way: render into
  the container server-side and pass the same container on the client.
- If the page only ever renders once, you can skip reactive state entirely — see the
  notes on ending subscriptions in the State section of the main README.
