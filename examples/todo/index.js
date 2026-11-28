import { elementFactory, render } from "skruv"
import { css, cssTextGenerator } from "skruv/utils/css.js"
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

const state = createState({ todos: ["Write todos"] })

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
        title(state.todos.getGenerator(0)),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(cssTextGenerator),
      ),
      body(
        main(
          h1(state.todos.getGenerator(0)),
          form(
            {
              onsubmit: (e) => {
                e.preventDefault()
                const todo = new FormData(e.currentTarget)
                  .get("todo")
                  ?.toString()
                if (todo !== undefined) {
                  state.todos.unshift(todo)
                }
                e.currentTarget.reset()
              },
            },
            input({ name: "todo" }),
            button("New!"),
          ),
          ol(async function* () {
            for await (const todos of state.todos) {
              yield todos.map((todo, i) =>
                li(
                  `${todo} `,
                  a(
                    {
                      href: "#",
                      onclick: (e) => {
                        e.preventDefault()
                        todos.splice(i, 1)
                      },
                    },
                    "x",
                  ),
                ),
              )
            }
          }),
        ),
      ),
    ),
  ),
)
