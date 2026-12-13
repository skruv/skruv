import httpPlugin from "./esbuildHttpPlugin.js"
import inlineFile from "./esbuildInlineFile.js"
import minifyCssLiteral from "./esbuildMinifyCssLiteral.js"

/**
 * The esbuild options of `skruv-bundle` and `skruv-bundle-react`, so that
 * code bundling in the same process (tests, build scripts) builds exactly
 * what the commands build.
 * @param {string} input the entry file
 * @param {string} output the bundle to write
 * @param {"skruv" | "skruv/react"} [jsxImportSource] where JSX comes from
 * @returns {import("esbuild-wasm").BuildOptions}
 */
export const bundleOptions = (input, output, jsxImportSource = "skruv") => ({
  bundle: true,
  minify: true,
  format: "esm",
  sourcemap: "linked",
  entryPoints: [input],
  jsx: "automatic",
  jsxImportSource,
  define: {
    ...JSON.parse(globalThis.process?.env?.BUILD_DEFINES || "{}"),
  },
  plugins: [inlineFile, httpPlugin, minifyCssLiteral],
  outfile: output,
})
