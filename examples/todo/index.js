import { elementFactory, render } from "skruv"
import { css, cssTextGenerator } from "skruv/utils/css.js"
import { memo } from "skruv/utils/memo.js"
import { createState } from "skruv/utils/state.js"
import { syncify } from "skruv/utils/syncify.js"

const {
  html,
  head,
  title,
  meta,
  style,
  body,
  main,
  h1,
  form,
  input,
  button,
  ol,
  li,
  a,
} = elementFactory

const state = createState({ todos: [{ text: "Write todos" }] })

// The first todo, shown in the title and the heading. One component used in
// two places runs once and updates both
const firstTodo = async function* () {
  for await (const todos of state.todos) {
    yield todos[0]?.text ?? ""
  }
}

// A row is built again only when its todo changed; the others are skipped.
// Keyed by the todo, so a row keeps its element when others are added
const row = memo(
  /** @param {import("skruv/utilityTypes").State<{ text: string }>} todo */
  (todo) =>
    li(
      { skruvKey: todo },
      `${todo.text} `,
      a(
        {
          href: "#",
          onclick: (e) => {
            e.preventDefault()
            state.todos.splice(state.todos.indexOf(todo), 1)
          },
        },
        "x",
      ),
    ),
)

const styles = css`
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }

  body {
    max-width: 40ch;
    margin: 0 auto;
  }

  form { display: flex; }
  input { flex: 1; }
  a { color: #9b9b9b; }
`

render(
  syncify(
    html(
      { lang: "en-US", class: styles },
      head(
        title(firstTodo),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(cssTextGenerator),
      ),
      body(
        main(
          h1(firstTodo),
          form(
            {
              onsubmit: (e) => {
                e.preventDefault()
                const todo = new FormData(e.currentTarget)
                  .get("todo")
                  ?.toString()
                if (todo !== undefined) {
                  state.todos.unshift({ text: todo })
                }
                e.currentTarget.reset()
              },
            },
            input({ name: "todo" }),
            button("New!"),
          ),
          ol(async function* () {
            for await (const todos of state.todos) {
              yield todos.map(row)
            }
          }),
        ),
      ),
    ),
  ),
)
