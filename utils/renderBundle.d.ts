import vm from "node:vm";
/** The default render timeout, in milliseconds. */
export declare const defaultRenderTimeout = 10000;
/**
 * Parse a duration such as `500ms`, `10s` or `2m` into milliseconds. `0`
 * means no timeout (Infinity).
 * @param {string} value
 * @returns {number}
 */
export declare const parseRenderTimeout: (value: string) => number;
/**
 * The command line of the SSR commands: positional arguments, plus
 * `--render-timeout=<duration>`. Prints `usage` and exits on bad input.
 * @param {string[]} args usually `process.argv.slice(2)`
 * @param {string} usage
 * @param {number} count the number of positional arguments
 * @returns {{ positionals: string[], renderTimeout: number }}
 */
export declare const parseCommandLine: (args: string[], usage: string, count: number) => {
    positionals: string[];
    renderTimeout: number;
};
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
 * @param {{ timeout?: number }} [options] `timeout`: milliseconds until the
 *   render fails (default 10 s; Infinity for none)
 * @returns {Promise<{ body: string, status: number, headers: Record<string, string> }>}
 */
export declare const renderBundle: (bundle: CompiledBundle, url: string | URL, { timeout }?: {
    timeout?: number;
}) => Promise<{
    body: string;
    status: number;
    headers: Record<string, string>;
}>;
