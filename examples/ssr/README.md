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
   - `skruv-ssr ./index.min.js` (node, `utils/ssr.js`) — per request: fresh module
     instance, `globalThis.location` + `globalThis.skruvSSRScript` set, await the
     exported `doRender`, `toHTML(document.documentElement)` → response.
   - `server-vm.js` (node, this folder) — like `skruv-ssr`, but each request
     runs in a **fresh `node:vm` context**, so the entire module graph is
     fresh per request and garbage-collected after the response. Use it for
     a long-lived server serving a reactive app — see below.
   - `skruv-ssr-dev ./index.ts index.min.js` — same, plus rebuild-on-change and
     live reload.
   - `deno-ssr.js` — the deno equivalent (Deno.serve + the same steps).
   - `skruv-ssg 'https://skruv.io/' index.min.js index.html` — no server at all:
     render once to a static file (this is how the checked-in `index.html` was
     produced).

## The flow, step by step

**Server side** (node/deno, `minidom` imported → `globalThis.isSkruvSSR = true`):

1. The module runs: `createState` builds the state, the tree is created, `syncify`
   starts all async children, `doRender` waits for `hydrationPromise` (every async
   child has produced its first result).
2. `render(dom)` writes the tree into minidom's document. With `isSkruvSSR` set,
   `skruv*` nodes are **kept** in the tree (on the client they would be filtered out
   — see below).
3. `toHTML` serializes. The `skruv*` elements are _transformed_, not emitted as tags:

   | element                                                       | in the wire format                                                                 | on the client                                                                                                        |
   | ------------------------------------------------------------- | ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
   | `skruvText`                                                   | **raw output** of its children (no tag) — for JSON, robots.txt, raw HTML fragments | pruned from the DOM (it is filtered out of the client tree, so the leftover text node is removed as an excess child) |
   | `skruvComment`                                                | an HTML comment `<!--…-->`                                                         | pruned (filtered out of the tree, removed as an excess child)                                                        |
   | `skruvHeader` (`name`/`value`; `status` sets the HTTP status) | an HTTP response header; nothing in the markup                                     | pruned (filtered out of the tree, removed as an excess child)                                                        |
   | `skruvWaitForNotEmpty` / `skruvFinished` / `skruvKey` / …     | plain attributes (skruv-prefixed attributes are never serialized)                  | inert — skipped by the attribute loop                                                                                |
   | the injected `script`                                         | an inline `<script type="module">` with the bundle                                 | pruned (the child is `false` in the client tree, since `globalThis.skruvSSRScript` is undefined in the browser)      |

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
**replaced** by the rendered content (e.g. a bare text node). Use this for raw
documents (robots.txt-style SSG output, where the server serializes the same root to
a plain text file — no doctype, no content-type header); don't mix it with a
document root.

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
- SSG raw root: `render(skruvText('User-agent: *\n…'))` + `toHTML` produces exactly
  `User-agent: *\n…` — no doctype, no content-type header.

## Long-lived servers: fresh realm per request

`skruv-ssr` (utils/ssr.js) re-imports the _bundle_ per request, so the app's
module-scope state is fresh — but skruv's own modules (`syncify`'s
`hydrationPromise`, waiting generators, result cache) resolve to the same
cached instance, so they are **shared across concurrent requests**. And a
reactive app's subscriptions never end (core design), so whatever they
capture stays alive for the whole process.

`server-vm.js` removes that entire class of problem: every request runs the
bundle in a **fresh `node:vm` context** — a fresh copy of the whole module
graph (app state, syncify, minidom document via `getContext()`). After the
response the context is unreachable and the GC reclaims everything: no
manual teardown, nothing leaks between requests. Verified against this
folder's reactive bundle: back-to-back requests each render the pristine
initial state, in ~2–3 ms per request.

- Run: `PORT=8080 node --experimental-vm-modules server-vm.js ./index.min.js`
  — `vm.SourceTextModule` is still an experimental API, hence the flag. The
  bundle is compiled once at startup and reused per request via
  `cachedData`.
- The bundle must be **self-contained** (no import statements): the server's
  linker throws on any import. `index.min.js` (built with `skruv-bundle`,
  `npm run build-ssr`) satisfies this.
- Node only — deno has no `node:vm`.
- If the page only ever renders once (no reactive state), `skruv-ssr` is
  already leak-free for it: the per-request re-import is enough and there is
  no subscription to leak.

## Adapting it

- Not inlining the bundle? Link the script normally (`script({ type: 'module',
  src: '/index.min.js' })`) and drop the `globalThis.skruvSSRScript` child — the
  reconciler will keep the linked script element (it is in the client tree too).
- Container-scoped apps (an element in a host page) work the same way: render into
  the container server-side and pass the same container on the client.
- If the page only ever renders once, you can skip reactive state entirely — see the
  state.js "Tearing down a subscription" note in the main README.
