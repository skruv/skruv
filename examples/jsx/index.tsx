import { render } from "skruv"
import type { JSXChildren } from "skruv/utilityTypes"

const styles = /* css */ `
  :root {
    color: white;
    background: #0f0f0f;
  }
`
const Component = (props: { a: string; children?: JSXChildren }) => (
  <div data-label={props.a}>{props.children}</div>
)

render(
  <html lang="en-US">
    {/* Fragments work too, but are usually not needed. */}
    <head>
      <title>jsx</title>
      <meta name="viewport" content="width=device-width, initial-scale=1" />
      <style>{styles}</style>
    </head>
    <body>
      <Component a="A component attribute">
        <p>A component child</p>
      </Component>
      <div>
        <p>Hello world</p>
      </div>
    </body>
  </html>,
)
