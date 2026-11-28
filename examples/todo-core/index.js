import { elementFactory, render } from "../../skruv.js"

const {
  html,
  head,
  title,
  meta,
  body,
  main,
  h1,
  form,
  input,
  button,
  ol,
  li,
  a,
  style,
} = elementFactory

const state = {
  todos: ["Write todos"],
}

const styles = /* css */ `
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

const doRender = () =>
  render(
    html(
      { lang: "en-US" },
      head(
        title(state.todos[0]),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(styles),
      ),
      body(
        main(
          h1(state.todos[0]),
          form(
            {
              /** @param {any} e */
              onsubmit: (e) => {
                e.preventDefault()
                const todo = new FormData(e.currentTarget)
                  .get("todo")
                  ?.toString()
                if (todo) {
                  state.todos.unshift(todo)
                }
                e.currentTarget.reset()
                doRender()
              },
            },
            input({
              name: "todo",
            }),
            button("New!"),
          ),
          ol(
            state.todos.map((todo, i) =>
              li(
                `${todo} `,
                a(
                  {
                    href: "#",
                    /** @param {any} e */
                    onclick: (e) => {
                      e.preventDefault()
                      state.todos.splice(i, 1)
                      doRender()
                    },
                  },
                  "x",
                ),
              ),
            ),
          ),
        ),
      ),
    ),
  )
doRender()
