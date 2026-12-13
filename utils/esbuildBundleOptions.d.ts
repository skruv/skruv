/**
 * The esbuild options of `skruv-bundle` and `skruv-bundle-react`, so that
 * code bundling in the same process (tests, build scripts) builds exactly
 * what the commands build.
 * @param {string} input the entry file
 * @param {string} output the bundle to write
 * @param {"skruv" | "skruv/react"} [jsxImportSource] where JSX comes from
 * @returns {import("esbuild-wasm").BuildOptions}
 */
export declare const bundleOptions: (input: string, output: string, jsxImportSource?: "skruv" | "skruv/react") => import("esbuild-wasm").BuildOptions;
