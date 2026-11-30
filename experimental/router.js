// Experimental: not part of skruv's API and not published to npm. See README.md.
import { fetchGenerator } from "./fetcher.js"

/**
 * A matched route, as returned by `rpc/route_match` (`{ data }` rows), plus
 * the path arguments and query parameters of the current URL.
 * @typedef {{ path: string, arguments?: Record<string, string>, query?: Record<string, string> }} RouteState
 */
/**
 * @param {{url: string, getGenerator: (arg: string) => string}} state
 */
export default async function* router(state) {
  globalThis.addEventListener("popstate", () => {
    state.url = globalThis.location?.toString?.()
  })
  const route = async function* () {
    for await (const url of state.getGenerator("url")) {
      yield {
        where: { q: url },
        table: "rpc/route_match",
      }
    }
  }

  for await (const res of fetchGenerator(route())) {
    if (res instanceof Error || !Array.isArray(res.body)) {
      yield res
      continue
    }
    const queryUrl = new URL(res.request.url, state.url)
    const url = new URL(queryUrl.searchParams.get("q") || "")
    // Rows from the route table: trusted to have the RouteState shape
    const routeState = /** @type {RouteState} */ (
      /** @type {{ data: unknown }} */ (res.body[0]).data
    )

    // Handle routing arguments in path
    const pathsplit = url.pathname.split("/")
    routeState.arguments = routeState.path.split("/").reduce(
      /**
       * @param {Record<string, string>} p
       * @param {string} c
       * @param {number} i
       * @returns {Record<string, string>}
       */
      (p, c, i) => {
        // Match everything witin curly braces
        const match = c.match(/\{([^}]*)\}/)
        if (match?.[1]) {
          p[match[1]] = pathsplit[i]
        }
        return p
      },
      {},
    )

    /** @type {Record<string, string>} */
    const query = {}
    url.searchParams.forEach((value, key) => {
      query[key] = value
    })
    routeState.query = query

    yield routeState
  }
}
