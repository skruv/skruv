/**
 * Show `build(value)` for every value of `source`: a lighter alternative to
 * an async generator component that loops over a subscription. It needs no
 * `untilAborted`: when its element is removed, skruv closes it, which also
 * closes `source` (a state subscription is released at once).
 *
 * Made for rows that update themselves in long lists: it costs less to
 * start and to stop than a generator with its own signal.
 *
 * ```js
 * const row = memo((todo) =>
 *   li({ skruvKey: todo }, follow(todo, (t) => span(t.text))))
 * ```
 *
 * What `build` returns may start with an attributes object, merged into the
 * element's own, so the row's own attributes follow the item too:
 * `follow(todo, (t) => [{ class: t.done && "done" }, span(t.text)])`.
 *
 * Each use starts a new iteration of `source`, so one `follow` value can be
 * shown in several places. If `build` throws, the error goes to the nearest
 * `skruvOnError`, as from a component.
 *
 * @template T
 * @template const R
 * @param {AsyncIterable<T>} source
 * @param {(value: T) => R} build
 * @returns {AsyncIterable<R>}
 */
declare const follow: <T, const R>(source: AsyncIterable<T>, build: (value: T) => R) => AsyncIterable<R>;
export default follow;
