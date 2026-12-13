// A server-rendered page that loads data, and sends that data to the browser
// in the page, so the browser does not load it again.
//
// - The server loads the todos in a component and keeps them in state.
// - Once the page is complete, it adds the state as JSON in a
//   <script type="application/json">.
// - The browser starts from that state, so its first render matches the
//   server's HTML (the nodes are kept) and the component sees there is
//   nothing to load.
//
// Bundle and serve it with `skruv-bundle index.js index.min.js` and
// `skruv-ssr index.min.js`, with the API at API_ORIGIN (see README.md).
import { elementFactory, render } from "skruv"
import addLoader from "skruv/utils/generators/addLoader.js"
import untilAborted from "skruv/utils/generators/untilAborted.js"
import { memo } from "skruv/utils/memo.js"
import { createState } from "skruv/utils/state.js"
import { hydrationPromise, syncify } from "skruv/utils/syncify.js"

const { html, head, title, body, main, h1, p, ul, li, label, input, script } =
  elementFactory

/** @typedef {{ text: string, done: boolean }} Todo */
/** @typedef {{ todos: Todo[], loaded: boolean }} AppState */

// Where the server asks for data. The browser asks its own origin (behind
// the same reverse proxy); the server asks the API directly
const API_ORIGIN = "http://127.0.0.1:3000"
const api = globalThis.isSkruvSSR ? API_ORIGIN : globalThis.location?.origin

// 1. The state the server sent, if the page has it. On the server (and in
//    tests, where minidom sets isSkruvSSR) there is none: start empty
const sent = globalThis.isSkruvSSR
  ? undefined
  : globalThis.document?.getElementById("skruv-state")?.textContent
/** @type {AppState} */
const initial = sent ? JSON.parse(sent) : { todos: [], loaded: false }
export const state = createState(initial)

// 2. Load only what the state does not have yet: on the server, or in a
//    browser that got a page without the state
const Todos = async function* (/** @type {AbortSignal} */ signal) {
  if (!state.loaded) {
    const res = await fetch(new URL("/api/todos.json", api), { signal })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    state.todos = await res.json()
    state.loaded = true
  }
  for await (const s of untilAborted(state, signal)) {
    yield ul(s.todos.map(row))
  }
}
const LoadedTodos = async function* (/** @type {AbortSignal} */ signal) {
  yield* addLoader(Todos, p({ skruvFinished: false }, "Loading…"), 300, signal)
}

const row = memo(
  /** @param {import("skruv/utilityTypes").State<Todo>} todo */
  (todo) =>
    li(
      { skruvKey: todo },
      label(
        input({
          type: "checkbox",
          checked: todo.done,
          onchange: () => {
            todo.done = !todo.done
          },
        }),
        ` ${todo.text}`,
      ),
    ),
)

// 3. Server only: the state as JSON in the page. It yields nothing first, so
//    hydration does not wait for it; once every part has loaded (the
//    hydrationPromise), it yields the script. It resumes only after skruv
//    has put that script in the page, and then resolves stateSent, which
//    doRender waits for before the server sends the page
/** @type {(value?: unknown) => void} */
let markSent = () => {}
const stateSent = new Promise((resolve) => {
  markSent = resolve
})
const stateScript = async function* () {
  yield null
  await hydrationPromise
  // JSON in a script is safe: the server writes `</script` and `<!--` in
  // script text so that they cannot end it
  yield script(
    { type: "application/json", id: "skruv-state" },
    JSON.stringify(state),
  )
  markSent()
}

const tree = html(
  { lang: "en" },
  head(title("Todos")),
  body(
    main(
      {
        // An Error from the server's own fetch belongs to the server's
        // realm, so instanceof fails there: it is shown as text
        skruvOnError: (error) =>
          p(
            { role: "alert" },
            `Could not load: ${error instanceof Error ? error.message : error}`,
          ),
      },
      h1("Todos"),
      LoadedTodos,
    ),
    // In the browser these are false: the first render removes both scripts
    // (they have already been read and run)
    globalThis.isSkruvSSR && stateScript,
    !!globalThis.skruvSSRScript &&
      script({ type: "module" }, globalThis.skruvSSRScript),
  ),
)

const dom = syncify(tree)
const doRender = async () => {
  await hydrationPromise
  render(dom)
  if (globalThis.isSkruvSSR) await stateSent
}
doRender()
export default doRender
