// Compile-time checks for the plain JSX runtime (`"jsxImportSource": "skruv"`, see tsconfig.json).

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
