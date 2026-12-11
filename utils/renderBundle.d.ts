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
 * Parse the `--origin` of the SSR servers: an http(s) URL with nothing after
 * the host and port, e.g. `https://example.com`.
 * @param {string} value
 * @returns {string} the origin, e.g. "https://example.com"
 */
export declare const parseOrigin: (value: string) => string;
/**
 * The command line of the SSR commands: positional arguments, plus
 * `--render-timeout=<duration>`, and `--origin=<url>` when `withOrigin` is
 * set (the servers). Prints `usage` and exits on bad input.
 * @param {string[]} args usually `process.argv.slice(2)`
 * @param {string} usage
 * @param {number} count the number of positional arguments
 * @param {{ withOrigin?: boolean }} [options]
 * @returns {{ positionals: string[], renderTimeout: number, origin: string | undefined }}
 */
export declare const parseCommandLine: (args: string[], usage: string, count: number, { withOrigin }?: {
    withOrigin?: boolean;
}) => {
    positionals: string[];
    renderTimeout: number;
    origin: string | undefined;
};
/**
 * The port the SSR servers listen on: `$PORT`, default 8000.
 * @returns {number}
 */
export declare const serverPort: () => number;
/**
 * The page URL for a request: its path and query on `origin`. The Host
 * header is never used: the client controls it, and pages (links, and
 * `fetch(new URL(path, location))` on the server) are built from `location`.
 * Returns undefined for a request target that is not a path (an absolute
 * URL, `*`).
 * @param {string | undefined} target the request target (`req.url`)
 * @param {string} origin
 * @returns {URL | undefined}
 */
export declare const requestURL: (target: string | undefined, origin: string) => URL | undefined;
/**
 * Render `bundle` for a request and send the result: the status and the
 * headers set with skruvHeader, then the page. An invalid request target is
 * a 400, a failed render a 500.
 * @param {import("node:http").IncomingMessage} req
 * @param {import("node:http").ServerResponse} res
 * @param {CompiledBundle | Promise<CompiledBundle>} bundle
 * @param {{ origin: string, timeout: number }} options
 */
export declare const respond: (req: import("node:http").IncomingMessage, res: import("node:http").ServerResponse, bundle: CompiledBundle | Promise<CompiledBundle>, { origin, timeout }: {
    origin: string;
    timeout: number;
}) => Promise<void>;
/**
 * Start `server` on `$PORT` (default 8000) and `$HOST` (default: every
 * interface), and print where it listens once it does. Exits with a message
 * if it cannot listen (e.g. the port is in use).
 * @param {import("node:http").Server} server
 * @param {string} name the command, for messages
 * @param {number} port
 * @param {string} origin the origin pages are rendered for
 */
export declare const listen: (server: import("node:http").Server, name: string, port: number, origin: string) => void;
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
