/**
 * esbuild-wasm, the optional peer dependency that bundling and SSR need.
 * Loaded here, not imported by each tool, so that a missing package fails
 * with how to install it instead of a bare ERR_MODULE_NOT_FOUND.
 * @type {typeof import("esbuild-wasm")}
 */
let esbuild
try {
  esbuild = await import("esbuild-wasm")
} catch (error) {
  const { code, message } = /** @type {{ code?: string, message?: string }} */ (
    error
  )
  if (code === "ERR_MODULE_NOT_FOUND" && message?.includes("'esbuild-wasm'")) {
    throw new Error(
      "skruv's bundling and server rendering need esbuild-wasm, an optional peer dependency that is not installed. Install it with: npm install --save-dev esbuild-wasm",
    )
  }
  throw error
}

export default esbuild
