# Contributing to skruv

## Workflow

- `npm test` runs the tests (`node --test`; only files named `*.test.js` are picked up).
- `npm run test-browser` loads every example in a headless Chrome
  (`scripts/browser-check.js`, no dependencies; set `CHROME` if it is not
  `google-chrome`, `chromium` or `chromium-browser` on the PATH) and checks it
  renders, still responds, and logs no errors. It then runs
  `tests/browser/checks.js`: behaviour only a real browser shows, such as focus
  through keyed moves, and teardown of removed elements and async components.
  A test there marked `known` is an open issue: it is reported with ⚠ and does
  not fail the run. CI runs `test-browser` after `pre-release`.
- `npm run typecheck` runs `tsc`. It emits `.d.ts` files next to the sources; run
  `npm run cleanup` first if it complains that it would overwrite input files.
- `npm run lint` checks with Biome, `npm run lint-fix` applies fixes.
- Biome, tsc and esbuild all run from their WebAssembly builds
  (`scripts/biome.js`, `scripts/tsc.js` and `esbuild-wasm`), so there are no
  native binaries to install. See [WebAssembly tooling](#webassembly-tooling).
- `npm run pre-release` is the gate: cleanup, build, test, lint-fix, typecheck and
  the bundle size report. CI runs it and fails if any file changed afterwards, so
  commit the regenerated `*.d.ts`, `*.min.js`, `*.map` and `examples/ssr/index.html`
  with your change.
- The agent skill in `skills/skruv/SKILL.md` is part of the package: update it
  with any change to the public API or documented behaviour.
  `tests/skill.test.js` runs its code examples as written. See
  [AGENTS.md](./AGENTS.md).
- Keep the core small: `pre-release` prints the size of `skruv.min.js`
  (raw, gzip and brotli). Mention the before/after size when changing `skruv.js`.

## WebAssembly tooling

Biome and TypeScript don't publish a WebAssembly command-line tool yet, so two
small shims in `scripts/` fill the gap:

- `scripts/biome.js` drives `@biomejs/wasm-nodejs` (the Biome workspace API)
  to do what `biome ci` and `biome check --write` do. It covers only what
  `lint` and `lint-fix` use, and it reports unformatted files without a diff.
- `scripts/tsc.js` runs `tsc.wasm` from `@typescript/typescript-wasip1-wasm`
  under `node:wasi`. That package is experimental and only published as
  nightlies.

Both shims use internal APIs that change in patch releases (Biome 2.6.11
made `ignoreKind` required in `fileFeatures`), so every devDependency is
pinned to an exact version, and an install without the lockfile gets the
same tools as CI. Bump them deliberately and check that `pre-release` still
leaves the tree unchanged.

The shims are meant to be temporary. Now and then (for example when bumping
these packages, or before a release) check whether upstream has caught up, and
remove a shim once it has:

- **Biome**: an official WebAssembly build of the `biome` CLI, or a
  `@biomejs/js-api` that can check and fix a whole project. Then point `lint`
  and `lint-fix` back at `biome ci` and `biome check --write`, delete
  `scripts/biome.js`, and set `$schema` in `biome.json` to the versioned URL
  again.
- **TypeScript**: a stable (non-nightly) `@typescript/typescript-wasip1-wasm`
  matching a `typescript` release, and a `tsc` command that runs it (the
  `typescript` package's `tsc` currently only runs the native binary; its
  `typescript/wasm` host is an API, not a CLI). Then use that release, point
  `typecheck` at it, and delete `scripts/tsc.js`.

When a shim is gone, also drop `scripts` from `exclude` in `tsconfig.json` if
the folder is empty.

## JSX runtimes

`utils/jsx-runtime.ts` and `utils/jsx-react-runtime.ts` are skruv's two JSX
runtimes (`"jsxImportSource": "skruv"` and `"skruv/react"`, via the `exports` map).
They are TypeScript because the `JSX` namespace has to be: `build-jsx-runtimes`
strips the types with esbuild, `tsc` emits their `.d.ts`, and Biome lints the
`.ts` source. The React runtime's types are derived from the plain one's through
its `reactMappings` table, so new skruv element types reach both. Tests:
`tests/jsx.test.js` (runtime) and `tests/jsx*.types.tsx` (types).

## liten

`liten/` is a separate, tiny renderer exported as `skruv/liten` (and the minified
`skruv/liten/index.min.js`, built by `build-liten`). It is plain JS with JSDoc
types, checked by the root `tsc`. `tests/liten.test.js` covers `e`; `r()` needs a
real DOM, which minidom does not provide.

## TODO

- [ ] Add template repo
  - [ ] One basic
  - [ ] One with postgrest backend, nginx frontend and SSR
- [ ] Generalize, finish and document:
  - [ ] Channel (SSE helper)
  - [ ] Router
    - Local (via regex) (see example repo)
    - Remote (via postgrest)
  - [ ] Fetcher
