# Experimental

Modules that are not part of skruv's API. They are kept in the repository but
**not published to npm** (see `.npmignore`), may change or be removed at any
time, and are only lightly tested (`tests/experimental.test.js`).

| Module       | Description                                                                                                                                          |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `channel.js` | `channel(url, type)` yields the parsed JSON of each `type` event from an `EventSource`. Subscribers to a url share one; the last to leave closes it. |
| `fetcher.js` | Cached, live-updating reads from a PostgREST backend (updates arrive through `channel`).                                                             |
| `router.js`  | Routing through a PostgREST `rpc/route_match` function, built on `fetcher`.                                                                          |

To use one, copy it into your project and change its imports of
`../utils/generators/…` to `skruv/utils/generators/…`.
