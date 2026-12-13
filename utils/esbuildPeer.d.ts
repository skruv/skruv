/**
 * esbuild-wasm, the optional peer dependency that bundling and SSR need.
 * Loaded here, not imported by each tool, so that a missing package fails
 * with how to install it instead of a bare ERR_MODULE_NOT_FOUND.
 * @type {typeof import("esbuild-wasm")}
 */
declare let esbuild: typeof import("esbuild-wasm");
export default esbuild;
