/** @type {IteratorReturnResult<undefined>} */
const DONE = { done: true, value: undefined }
/**
 * Closes an iterator without settling a `next()` that waits: only for a
 * consumer that will never look at it again. syncify uses it to stop a source
 * it alone iterates (a removed row), which saves waking it just to end.
 */
const detach = Symbol.for("skruv.detach")
/**
 * Marks iterators whose `return()` also ends a `next()` that is waiting (see
 * untilAborted).
 */
const endsOnReturn = Symbol.for("skruv.endsOnReturn")
/**
 * Hands out the value `next()` would give right away, or undefined when it
 * would wait (see state.js). A state item has its value at once, so syncify
 * builds the row's first content while it first walks the row, and the row is
 * complete when it first renders.
 */
const takeCurrent = Symbol.for("skruv.takeCurrent")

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
const follow = (source, build) => ({
  [Symbol.asyncIterator]: () => {
    const iterator = source[Symbol.asyncIterator]()
    /** @type {AsyncIterator<R> & { [endsOnReturn]?: true, [detach]?: () => void, [takeCurrent]?: () => { value: R } | undefined }} */
    const mapped = {
      next: () =>
        iterator
          .next()
          .then((result) =>
            result.done ? result : { done: false, value: build(result.value) },
          ),
      return: () => {
        const closing = iterator.return?.()
        return closing ? closing.then(() => DONE) : Promise.resolve(DONE)
      },
    }
    if (endsOnReturn in iterator) {
      mapped[endsOnReturn] = true
    }
    const inner =
      /** @type {{ [detach]?: () => void, [takeCurrent]?: () => { value: T } | undefined }} */ (
        iterator
      )
    if (inner[detach]) {
      mapped[detach] = () => inner[detach]?.()
    }
    if (inner[takeCurrent]) {
      mapped[takeCurrent] = () => {
        const result = inner[takeCurrent]?.()
        return result && { value: build(result.value) }
      }
    }
    return mapped
  },
})

export default follow
