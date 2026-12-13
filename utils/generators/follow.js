/**
 * Marks iterators whose `return()` also ends a `next()` that is waiting (see
 * untilAborted).
 */
const endsOnReturn = Symbol.for("skruv.endsOnReturn")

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
 * Each use starts a new iteration of `source`, so one `follow` value can be
 * shown in several places. If `build` throws, the error goes to the nearest
 * `skruvOnError`, as from a component.
 *
 * @template T, R
 * @param {AsyncIterable<T>} source
 * @param {(value: T) => R} build
 * @returns {AsyncIterable<R>}
 */
const follow = (source, build) => ({
  [Symbol.asyncIterator]: () => {
    const iterator = source[Symbol.asyncIterator]()
    /** @type {AsyncIterator<R> & { [endsOnReturn]?: true }} */
    const mapped = {
      next: () =>
        iterator
          .next()
          .then((result) =>
            result.done ? result : { done: false, value: build(result.value) },
          ),
      return: async (value) => {
        await iterator.return?.()
        return { done: true, value }
      },
    }
    if (endsOnReturn in iterator) {
      mapped[endsOnReturn] = true
    }
    return mapped
  },
})

export default follow
