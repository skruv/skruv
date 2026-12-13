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
- The site (GitHub Pages, from this repository with Jekyll and `_config.yml`)
  is `README.md`, with the examples included. CI builds it the way Pages does
  (the `pages` job in `.github/workflows/test.yml`) and fails if the build
  fails or the site lacks the index page or the examples. Files that are not
  part of the site, such as the agent skill, are listed under `exclude` in
  `_config.yml`.
- The workflows pin everything they depend on: each action to a full commit
  SHA, with its version in a comment (`@<sha> # v7.0.1`), Node.js to an exact
  version, and the runner to an Ubuntu release instead of `ubuntu-latest`. A
  tag can be moved to other code; a commit can't. To update an action, look up
  the commit of its new tag with
  `git ls-remote https://github.com/actions/checkout.git 'refs/tags/v7.0.2^{}' 'refs/tags/v7.0.2'`
  (the `^{}` line, when there is one, is the commit) and change the SHA and the
  comment together, in every workflow that uses it.
- `npm run typecheck` runs `tsc`. It emits `.d.ts` files next to the sources; run
  `npm run cleanup` first if it complains that it would overwrite input files.
- `npm run lint` checks with Biome, `npm run lint-fix` applies fixes.
- Biome, tsc and esbuild all run from their WebAssembly builds
  (`scripts/biome.js`, `scripts/tsc.js` and `esbuild-wasm`), so there are no
  native binaries to install. See [WebAssembly tooling](#webassembly-tooling).
- `npm run pre-release` is the gate: cleanup, build, test, lint-fix, typecheck and
  the size check (`npm run sizes`). CI runs it and fails if any file changed afterwards, so
  commit the regenerated `*.d.ts`, `*.min.js`, `*.map` and `examples/ssr/index.html`
  with your change.
- The agent skill in `skills/skruv/SKILL.md` is part of the package: update it
  with any change to the public API or documented behaviour.
  `tests/skill.test.js` runs its code examples as written. See
  [AGENTS.md](./AGENTS.md).
- Keep skruv small: `npm run sizes` (`scripts/sizes.js`, part of
  `pre-release`) prints what the core and the usual combinations of modules
  cost an app (minified, gzip and brotli) and fails when one is over its
  limit. Mention the before/after size when changing `skruv.js` or a module
  most apps use. If a change needs more, raise the limit in the same change
  and say why in the changelog.
- Keep `npm test` fast:
  - Every process that bundles or server-renders starts its own esbuild,
    which costs 2–3 seconds of CPU, and the suite runs on every core at once.
    Run a command (`skruv-bundle`, `skruv-ssr`, …) as a child process only in
    tests about that command. To get a bundle for another test, use
    `bundleApp` from `tests/server.js`: it builds what `skruv-bundle` builds,
    in the test's own process, sharing the esbuild that `renderBundle` uses.
  - Do not sleep for an app's delays: mock the clock with `mock.timers` and
    flush with `setImmediate` (see the skill's testing section).
  - Tests that start child processes of their own and share no state can
    run at the same time (`describe(name, { concurrency: true }, …)`).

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
