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

- [ ] Swapping between two elements with the same tag reuses the DOM element, so
      an async component that rendered into it is not seen as removed: it is not
      cleaned up, and its next yield re-renders stale content over the new
      content. Liveness is checked per DOM node, not per vnode. Workaround: a
      `skruvKey` on the component's element (see README, Component lifecycle).
- [ ] Teardown is lazy (on the component's next wake) and never happens under
      minidom (no `isConnected`). Possible fix: a `skruvOnRemove` hook in
      `render` plus an `AbortSignal` passed to async components, and a helper
      that closes a state subscription when the signal aborts.

- [ ] JSX expressions are typed `any` (there is no `JSX.Element`), and children
      are not checked in JSX (skruv's function API does check them).

## TODO

- [ ] Add template repo
  - [ ] One basic
  - [ ] One with postgrest backend, nginx frontend and SSR
- [ ] SSR/SSG fetcher cache example
- [ ] Automated tests with all MDN examples
- [ ] Docs:
  - [ ] Using alternate DOM implementations (jsDOM, etc.)
- [ ] Testing:
  - [ ] Proper HTTP testing of the SSR stuff, including performance
- [ ] Generalize, finish and document:
  - [ ] Channel (SSE helper)
  - [ ] Router
    - Local (via regex) (see example repo)
    - Remote (via postgrest)
  - [ ] Fetcher
- [ ] Canvas loader example (sketch below)

### Canvas loader sketch

A loader for `addLoader` that draws an animation on a canvas until it is removed:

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
    skruvFinished: false,
    skruvAfterCreate: (c) => {
      const x = c?.getContext?.("2d")
      if (!x) return
      const S = Math.sin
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
        if (c.isConnected) requestAnimationFrame(loopFunc)
      }
      requestAnimationFrame(loopFunc)
    },
  },
  "Loading content",
)
```
