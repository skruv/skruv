# Contributing to skruv

## Workflow

- `npm test` runs the tests (`node --test`; only files named `*.test.js` are picked up).
- `npm run typecheck` runs `tsc`. It emits `.d.ts` files next to the sources; run
  `npm run cleanup` first if it complains that it would overwrite input files.
- `npm run lint` checks with Biome, `npm run lint-fix` applies fixes.
- `npm run pre-release` is the gate: cleanup, build, test, lint-fix, typecheck and
  the bundle size report. CI runs it and fails if any file changed afterwards, so
  commit the regenerated `*.d.ts`, `*.min.js`, `*.map` and `examples/ssr/index.html`
  with your change.
- Keep the core small: `pre-release` prints the size of `skruv.min.js`
  (raw, gzip and brotli). Mention the before/after size when changing `skruv.js`.

## JSX runtimes

`utils/jsx-runtime.ts` and `utils/jsx-react-runtime.ts` are skruv's two JSX
runtimes (`"jsxImportSource": "skruv"` and `"skruv/react"`, via the `exports` map).
They are TypeScript because the `JSX` namespace has to be: `build-jsx-runtimes`
strips the types with esbuild, `tsc` emits their `.d.ts`, and Biome lints the
`.ts` source. The React runtime's types are derived from the plain one's through
its `reactMappings` table, so new skruv element types reach both. Tests:
`tests/jsx-runtimes.test.js` (runtime) and `tests/jsx*.types.tsx` (types).

## liten

`liten/` is a separate, tiny renderer exported as `skruv/liten` (and the minified
`skruv/liten/index.min.js`, built by `build-liten`). It is plain JS with JSDoc
types, checked by the root `tsc`. `tests/liten.test.js` covers `e`; `r()` needs a
real DOM, which minidom does not provide.

## Sub-packages

`sub-packages/` holds `@skruv/jsx`, `@skruv/jsx-react` and `@skruv/liten`, now
deprecated one-line re-exports of `skruv/jsx-runtime`, `skruv/react/jsx-runtime`
and `skruv/liten`, so old configs and imports keep working. They are npm
workspaces; their `tsconfig.json` only type-checks the re-export (no emit,
`skipLibCheck` off), as part of `typecheck`.

Publishing: publish skruv first (they need `skruv@^0.8.0`), then each package
with `npm publish -w sub-packages/<name>` (check with `npm pack --dry-run -w
sub-packages/<name>` first). Then mark them deprecated, e.g.
`npm deprecate @skruv/jsx "Use \"jsxImportSource\": \"skruv\" (the runtime ships with skruv 0.8+)"`,
`@skruv/jsx-react` with `skruv/react` and `@skruv/liten` with `import … from "skruv/liten"`.
They should not need further releases. Publishing skruv itself (`npm publish` at
the root) leaves `sub-packages/` out (see `.npmignore`).

## Open issues

- [ ] Teardown is lazy (on the component's next wake), and under minidom (no
      `isConnected`) only replacement is detected, not removal. Possible fix: a `skruvOnRemove` hook in
      `render` plus an `AbortSignal` passed to async components, and a helper
      that closes a state subscription when the signal aborts.

- [ ] Children of HTML elements are not checked in JSX (skruv's function API
      does check them).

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
