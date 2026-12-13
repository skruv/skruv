export declare const root: string;
/**
 * A temporary project folder with skruv in node_modules (a link to this
 * repository), so `skruv/...` imports resolve through the package's exports.
 * @param {string} prefix
 */
export declare const makeProject: (prefix: string) => Promise<{
    dir: string;
    remove: () => Promise<void>;
}>;
/**
 * Resolves once `check()` is true, polling every 20 ms; fails after `ms`.
 * @param {() => boolean} check
 * @param {string} what
 * @param {number} [ms]
 */
export declare const until: (check: () => boolean, what: string, ms?: number) => Promise<void>;
/**
 * Starts the server command `script` with `args` in `cwd` on a free port, and
 * resolves once it listens and `ready(log)` is true.
 * @param {string} script
 * @param {string[]} args
 * @param {string} cwd
 * @param {(log: string) => boolean} [ready]
 */
export declare const startServer: (script: string, args: string[], cwd: string, ready?: (log: string) => boolean) => Promise<{
    base: string;
    /** Everything the server printed so far */
    log: () => string;
    /** @param {string} path */
    get: (path: string) => Promise<{
        status: number;
        headers: Headers;
        body: string;
    }>;
    /**
     * Sends `request` as is over a socket and returns the raw response.
     * @param {string} request
     * @returns {Promise<string>}
     */
    raw: (request: string) => Promise<string>;
    stop: () => Promise<void>;
}>;
/**
 * An app module for the SSR commands: its page shows `text`. /boom throws,
 * /hang never finishes, /missing is a 404 with an X-Test header,
 * /counter shows how often this copy of the module has rendered, and /where
 * shows the page's location.
 * @param {string} text
 */
export declare const ssrApp: (text: string) => string;
/**
 * Bundles `input` into `output` like `skruv-bundle` run in `cwd`, but in this
 * process: every esbuild-wasm process starts and warms up its own copy of
 * esbuild, which costs about a second of CPU. Tests that are not about the
 * command itself use this, and share the copy that renderBundle uses.
 * @param {string} input
 * @param {string} output
 * @param {string} cwd
 */
export declare const bundleApp: (input: string, output: string, cwd: string) => Promise<void>;
