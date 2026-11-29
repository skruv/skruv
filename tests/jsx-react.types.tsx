/** @jsxImportSource skruv/react */
// Compile-time checks for the React-style runtime (checked by `npm run typecheck`).

export const valid = [
  <label className="l" htmlFor="i" onClick={(e) => e.currentTarget.htmlFor}>
    text
  </label>,
  <input readOnly tabIndex={1} onChange={(e) => e.currentTarget.value} />,
  <svg viewBox="0 0 10 10">
    <circle strokeWidth={2} onClick={(e) => e.currentTarget.r} />
  </svg>,
  <div data-x="1" aria-hidden />,
  <my-element className="kept-as-is" />,
]

export const rejected = [
  // @ts-expect-error: the HTML name is not valid with React names
  <label for="i" />,
  // @ts-expect-error: the HTML name is not valid with React names
  <div class="c" />,
  // @ts-expect-error: lowercase handlers are not React names
  <div onclick={() => {}} />,
  // @ts-expect-error: event types still apply
  <div onClick={(e) => e.nope} />,
  // @ts-expect-error: attribute value types still apply
  <circle strokeWidth={{}} />,
]

export const reactChildren = [
  <div>{["text", 1, null, <p />]}</div>,
  // @ts-expect-error: plain objects are not renderable children
  <div>{{ a: 1 }}</div>,
]
