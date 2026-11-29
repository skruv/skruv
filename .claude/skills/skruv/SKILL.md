---
name: skruv
description: Working on the skruv repo (the no-build JS view library) or writing apps with it. Use when editing skruv.js, utilityTypes.ts, anything in utils/ (state, syncify, minidom, css, generators, ssr/ssg), examples/ or tests/, when running or fixing `npm run pre-release`, or when answering how skruv rendering, state, syncify, keys, SSR or typing behave.
---

# skruv

skruv is a small, dependency-free view library. `render(tree, node?)` reconciles
a vnode tree (built with `elementFactory`) into the DOM. Everything else is
optional, in `utils/`. The source is plain JS with JSDoc types, checked by `tsc`.
Only `utilityTypes.ts` is TypeScript.

For API behaviour (state identity, waking, keys, syncify, SSR, minidom), read
[reference.md](reference.md) before writing or explaining code that relies on it.
User-facing docs are `README.md` (also the skruv.io site, via Jekyll
`{% include_relative %}`) and `examples/ssr/README.md`. Open issues and TODOs
live in `CONTRIBUTING.md`. The tests are the final word on behaviour.

## Repo map

| Path                                                 | What it is                                                                                                                                                                                  |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `skruv.js`                                           | `render`, `elementFactory`. The whole core. Size matters (see below).                                                                                                                       |
| `utilityTypes.ts`                                    | All vnode/attribute/children types, `ElementMap`, `CustomElements`, `Syncified<T>`. Largely generated-looking, ~6k lines. Edit with scripts, not by hand-scrolling.                         |
| `utils/state.js` + `utils/stateTypes.js`             | `createState`, `setState`, the `State<T>` type. (`utilityTypes.ts` re-exports them.)                                                                                  |
| `utils/syncify.js`                                   | Turns async children (generators, promises, functions) into a live, re-rendering copy of the tree; `hydrationPromise`, `reset`.                                                             |
| `utils/minidom.js`                                   | Node-only DOM/CSSOM/Location/FormData/EventSource polyfill, `toHTML`, `getDocumentElement`, `reset`. Importing it is a global side effect.                                                  |
| `utils/css.js`                                       | Scoped CSS: `css` tag + `cssTextGenerator`.                                                                                                                                                 |
| `utils/generators/`                                  | Helpers: `addLoader`, `combineGens(Settled)`, `waitGen`, `waitPromise`, `fromCallback`, `channel`, `fetcher`, `router`, `interval`. Mostly undocumented; `fetcher`/`router` are unfinished. |
| `utils/ssr.js`, `ssr-dev.js`, `ssg.js`, `bundle*.js` | The `skruv-*` bins.                                                                                                                                                                         |
| `utils/cssom.js`, `tests/cssom.test.js`              | Vendored third-party code. `@ts-nocheck`, excluded from Biome. Don't touch.                                                                                                                 |
| `examples/*`                                         | Real apps; `todo` runs unbundled via an import map, `ssr` is the SSR reference. Their `*.min.js`, `*.map` and `ssr/index.html` are build outputs.                                           |
| `types/global.d.ts`                                  | Declares the `CSSOM`, `isSkruvSSR` and `skruvSSRScript` globals.                                                                                                                            |

## Commands

- `npm test`: `node --test` with coverage. It only picks up `*.test.js` files.
  A file named `*.text.js` or similar silently never runs.
- `npm run typecheck`: `tsc`. tsconfig has `emitDeclarationOnly`, so it **writes
  `.d.ts` files next to every source file**.
- `npm run lint`: `biome ci`. `npm run lint-fix` rewrites files.
- `npm run pre-release`: the full gate. It runs cleanup, build, test, lint-fix,
  typecheck and the size report. **CI runs this and fails if any file changed
  afterwards**, so the regenerated `.d.ts`, `*.min.js`, `*.map` and
  `examples/ssr/index.html` must be committed with the change.

### Gotchas when running them

- **TS5055 "Cannot write file … would overwrite input file"** means stale
  `.d.ts` files from an earlier `tsc` run. Run `npm run cleanup` and then `tsc`
  again. Always run `npm run cleanup` before an ad-hoc `npx tsc`.
- `npm test` right after `cleanup` fails `tests/jsx.test.js`, because
  `examples/jsx/index.min.js` was deleted. Run `npm run build` (or the full
  pre-release) first. That failure is not caused by your change.
- `pre-release` stops at the first failing step. Re-run it after each fix
  until it exits 0.
- `[skruv/state] A URL was stored in state…` in the test output is expected:
  a test does this on purpose.

## Code conventions and traps

- **No semicolons (Biome `asNeeded`).** Biome puts a `;` in front of any
  statement that starts with `(`. That breaks a statement-leading JSDoc cast
  such as `/** @type {X} */ (foo).bar = 1`, because the cast no longer binds.
  Assign the cast to a local first:
  `const x = /** @type {X} */ (foo); x.bar = 1`.
  The same rule mangles imports placed before a `;(async () => …)()` line:
  keep a blank line, then the `;(` statement.
- **Lint wants `?.` instead of `a && a.b`.** TypeScript rejects `?.` on a
  value that can be `false`, so use `null`, not `false`, for "no value".
- **Prefer narrowing over `any` and `@ts-expect-error`.** Accepted remaining
  directives:
  - tests that pass wrong types on purpose (`key-error`, `FormData("garbage")`)
  - vendored cssom
  - `tests/state.test.js`, which deliberately writes raw values

  Don't add new ones without a reason in the comment.
- **DOM vs minidom types.** `skruv.js` and `utilityTypes.ts` are typed against
  the real DOM (`ChildNode`, `Element`, `HTMLElement` …), because that is what
  callers pass. Never import minidom classes into `utilityTypes.ts`: they hide
  the DOM types and make every event's `currentTarget` a minidom element.
  - In Node code, import `Location` from `utils/minidom.js`; the DOM global is
    typed as not constructible.
  - Use `getDocumentElement()` (not `document.documentElement`) when you need
    a minidom-typed root, for example for `toHTML`.
  - minidom installs its globals with `Object.assign(globalThis, …)` on
    purpose.
- **State writes are typed asymmetrically.** Reads give you `State<T[K]>`. A
  plain `state.key = {…}` or `state.key = […]` is a type error for
  object/array-valued keys, so use `setState(state, "key", value)`.
  Primitive keys can be assigned directly. Declare keys you add later as
  optional in the initial state's type.
- **TypeScript keeps narrowing across `render()` calls.** In tests, a
  `assert(x === undefined)` followed by a re-render makes `x` `never` later
  on. Assert on something that doesn't narrow (for example `.length`).
- **Size budget.** `skruv.min.js` is about 3.8 kB, about 1.5 kB brotli, and
  `pre-release` prints the sizes. Report the before/after size for any change
  to `skruv.js`, and avoid adding helpers or abstractions to the core unless
  they pay for themselves.

## Tests

- Headless tests import `../utils/minidom.js` **first**, then build a tree,
  `render(syncify(tree))`, `await hydrationPromise`, drain with
  `await new Promise(r => setTimeout(r, 1))`, and assert with
  `document.documentElement.innerHTML` or by walking `childNodes`.
- minidom has no `querySelector` (it returns `null`/`[]`) and no `.click()`.
  Dispatch events with `el.dispatchEvent(new Event("click"))`.
- `minidom.reset()` gives you a fresh document. Tests share the module-level
  syncify and minidom state within one file.
- To check what a type really is, write a throwaway file under `tests/` and
  run `npx tsc --noEmit`. That needs no cleanup and doesn't touch artifacts.
  (`npm run cleanup` also deletes the **committed** `*.min.js` and `.d.ts`
  files; restore them with `git checkout` or a full `pre-release`.)
  - Probe by **using** the value: `e.nonexistentProp`, or pass it to a
    function taking `number`. The error names the type, and no error means
    `any`.
  - Don't rely on a `/** @type {null} */ const x = expr` annotation inside an
    arrow or function. tsgo silently skips reporting those, which looks
    exactly like `any`. Annotated top-level `export const`s are reliable.
  - Delete the probe files afterwards.
- Attribute types must stay "weak" (all-optional, no `{}` or index-signature
  members that apply to everything). TypeScript's weak-type check is what
  stops non-attribute values (generators, Maps, …) from matching the
  attributes slot. An empty `{}` member once switched that check off and hid
  several real child-type bugs.

## Before you finish

1. `npm run pre-release` exits 0.
2. `git status` shows the regenerated artifacts. Mention them, and tell the
   user to commit them with the source change.
3. If behaviour changed, update `README.md` / `examples/ssr/README.md` and
   [reference.md](reference.md). README code blocks mirror the files in
   `examples/`, so keep them in sync.
4. Event handlers are typed from the DOM event maps plus `SkruvCustomEventMap`
   (custom events are declared by augmenting it; see
   `tests/custom-events.types.ts`). Don't annotate handler params as `any`.
