export type RouteState = {
    path: string;
    arguments?: Record<string, string>;
    query?: Record<string, string>;
};
/**
 * A matched route, as returned by `rpc/route_match` (`{ data }` rows), plus
 * the path arguments and query parameters of the current URL.
 * @typedef {{ path: string, arguments?: Record<string, string>, query?: Record<string, string> }} RouteState
 */
/**
 * @param {{url: string, getGenerator: (arg: string) => string}} state
 */
export default function router(state: {
    url: string;
    getGenerator: (arg: string) => string;
}): AsyncGenerator<Error | RouteState | import("./fetcher.js").SkruvResponse, void, unknown>;
