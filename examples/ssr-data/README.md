# Sending the server's state to the browser

A server-rendered page that loads data ([`index.js`](./index.js)). Without
more, the browser would load the same data again after taking over the page.
Here the server sends the data along:

1. The data is kept in state (`createState`), with a `loaded` flag.
2. On the server, once every part of the page has loaded, the page gets the
   state as JSON: `<script type="application/json" id="skruv-state">`.
3. In the browser, the app reads that script before `createState` and starts
   from it. Its first render matches the server's HTML, so the server's nodes
   are kept, and the component sees `loaded` and makes no request.

Checked in Chromium: with the state in the page, the browser made no
request, kept the server's `<li>` elements and was interactive at once.
Without it (the script removed), the browser loaded the data itself.

## Running it

```sh
npx skruv-bundle index.js index.min.js
npx skruv-ssr index.min.js
```

The server asks the API at `http://127.0.0.1:3000/api/todos.json` (set in
`index.js`); the browser asks `/api/todos.json` on its own origin. Put both
behind a reverse proxy that routes `/api/` to the API and everything else
to `skruv-ssr`.

## How the server knows when to add the state

The state script is an async generator that runs only on the server:

```js
const stateScript = async function* () {
  yield null // nothing yet, so hydration does not wait for it
  await hydrationPromise // every part of the page has its data
  yield script(
    { type: "application/json", id: "skruv-state" },
    JSON.stringify(state),
  )
  markSent() // runs once skruv has put the script in the page
}
```

`doRender` waits for `stateSent` before it returns, and the server sends the
page when `doRender` returns. It waits for that promise, not for a callback
it passes in, because the server calls `doRender` twice: the module calls
it, and the server calls the exported function.

## Notes

- **Escaping:** JSON in a `script` is safe to send. The server writes
  `</script` and `<!--` inside script text so that they cannot end it, and
  the JSON still parses to the same data.
- **What gets sent:** the whole state, as it is. Keep anything the user
  must not see (tokens, other users' data) out of it, or send a filtered
  copy.
- **Failed loads:** if loading fails on the server, the page shows the
  `skruvOnError` message and sends `loaded: false`, so the browser tries
  again.
- **In the browser:** the first render removes both scripts (the state and
  the app), since the tree has `false` in their place there. They have
  already been read and run by then.
