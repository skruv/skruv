/**
 * Server-side rendering of an app bundle in a fresh `node:vm` context per
 * render, shared by `skruv-ssr`, `skruv-ssr-dev` and `skruv-ssg`.
 *
 * Each render gets a fresh realm: its own copy of the app and of skruv (state,
 * syncify's hydration state, a minidom document, `location`), so nothing is
 * shared between concurrent requests. Once the page is serialized, the
 * render's timers are cleared and the context becomes garbage.
 *
 * - The bundle must be self-contained (built with `skruv-bundle`): a static
 *   import is an error.
 * - Dynamic imports (`import()`) are not run on the server. They fail with an
 *   error marked `skruvSSRSkipped`; syncify leaves such a lazy part empty and
 *   does not wait for it, and the browser loads it after hydration. Code that
 *   awaits a dynamic import itself can check `globalThis.isSkruvSSR` first.
 * - Completion: the bundle's `default` export is awaited (a function is
 *   called first), e.g. `export default doRender` where `doRender` awaits
 *   `hydrationPromise` and renders.
 * - Top-level await is not supported in the bundle (the bundle is run as a
 *   classic script, whose contexts can be garbage collected; a context that
 *   ran a `vm.SourceTextModule` stays in memory in Node 26).
 * - Needs `esbuild-wasm` (an optional peer dependency of skruv), used once per
 *   bundle to turn it into a script.
 */
import vm from "node:vm";
export type CompiledBundle = {
    source: string;
    script: vm.Script;
};
/**
 * Turn an ESM bundle into a classic script, once: dynamic imports become
 * calls to `require`, which each render defines; static imports are errors.
 * @param {string} source the bundle's source (also inlined in the page as
 *   `globalThis.skruvSSRScript`)
 * @param {string} [name] the bundle's file name, for error messages
 * @returns {Promise<CompiledBundle>}
 */
export declare const compileBundle: (source: string, name?: string) => Promise<CompiledBundle>;
/**
 * Render a compiled bundle for one URL in a fresh `node:vm` context.
 * @param {CompiledBundle} bundle
 * @param {string | URL} url the page's location
 * @returns {Promise<{ body: string, status: number, headers: Record<string, string> }>}
 */
export declare const renderBundle: (bundle: CompiledBundle, url: string | URL) => Promise<{
    body: string;
    status: number;
    headers: Record<string, string>;
}>;
