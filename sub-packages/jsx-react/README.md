# @skruv/jsx-react (deprecated)

The JSX runtime with React-style attribute names now ships with
[skruv](https://github.com/skruv/skruv) itself (from skruv 0.8.0). This package
only re-exports it, so existing configs keep working.

To migrate, uninstall this package and set the import source to skruv's:

```json
{ "compilerOptions": { "jsx": "react-jsx", "jsxImportSource": "skruv/react" } }
```

For esbuild: `--jsx-import-source=skruv/react` (a `jsxImportSource` in your
`tsconfig.json` takes precedence over the flag).
