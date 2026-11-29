// Compile-time checks for the plain JSX runtime (`"jsxImportSource": "skruv"`, see tsconfig.json).

const Greeting = (props: { name: string }) => <p>Hello {props.name}</p>
const Clock = async function* () {
  yield <time>now</time>
}

export const components = [
  <Greeting name="world" />,
  <Clock />,
  <div>{[<p>a</p>, null, "text"]}</div>,
]

export const componentErrors = [
  // @ts-expect-error: component props are checked
  <Greeting name={1} />,
  // @ts-expect-error: JSX expressions are typed (JSX.Element), not any
  (<p />).nope,
]

export const valid = [
  <label class="l" for="i" onclick={(e) => e.currentTarget.htmlFor}>
    text
  </label>,
  <button disabled={false}>b</button>,
  <my-element some-attribute="x" />,
]

export const rejected = [
  // @ts-expect-error: React names are not valid with the plain runtime
  <div className="c" />,
  // @ts-expect-error: unknown (non-custom) elements are rejected
  <notanelement />,
  // @ts-expect-error: event types apply
  <div onclick={(e) => e.nope} />,
]

export const children = [
  <div>
    {"text"} {1} {false && <p />} {null} {undefined}
    {[<p>a</p>, ["nested", <span />]]}
    {async () => <p>later</p>}
    {Promise.resolve("later")}
    {Clock}
  </div>,
  <p>
    {[1, 2].map((n) => (
      <span>{n}</span>
    ))}
  </p>,
]

export const childErrors = [
  // @ts-expect-error: plain objects are not renderable children
  <div>{{ a: 1 }}</div>,
  // @ts-expect-error: symbols are not renderable children
  <div>{Symbol("s")}</div>,
  // @ts-expect-error: nor are objects nested in lists
  <div>{[<p />, new Date()]}</div>,
]
