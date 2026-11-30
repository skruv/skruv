import fromCallback from "./fromCallback.js"

/**
 * The value type yielded by each async iterable in the tuple `G`.
 * @template {AsyncIterable<unknown>[]} G
 * @typedef {{ [K in keyof G]: G[K] extends AsyncIterable<infer U> ? U : never }} YieldTypes
 */
/**
 * Like `YieldTypes`, but each entry is `undefined` until its iterable has
 * yielded for the first time.
 * @template {AsyncIterable<unknown>[]} G
 * @typedef {{ [K in keyof G]: (G[K] extends AsyncIterable<infer U> ? U : never) | undefined }} LatestValues
 */

/**
 * Iterates every iterable in `gens` at once and, each time one of them yields,
 * yields the latest value of each (as a new array). With `waitForAll`, only
 * once every iterable has yielded at least once (whatever the value, so `0`
 * and `""` count). Ends when all of them have ended. If one of them throws,
 * the others are closed and the error is thrown to the consumer after the
 * values before it. Ending early (`break`, `return()`, `untilAborted`) closes
 * every iterable that is still open, so e.g. state subscriptions are released.
 * @param {AsyncIterable<unknown>[]} gens
 * @param {boolean} waitForAll
 * @returns {AsyncGenerator<unknown[]>}
 */
export const combine = (gens, waitForAll) =>
  fromCallback((push, done) => {
    const latest = new Array(gens.length).fill(undefined)
    const yielded = new Set()
    const iterators = gens.map((gen) => gen[Symbol.asyncIterator]())
    let open = iterators.length
    let stopped = false
    const stop = () => {
      stopped = true
      for (const iterator of iterators) {
        // Not awaited: an async generator source that is busy only closes
        // once it reaches its next yield
        iterator.return?.()?.catch?.(() => {})
      }
    }
    if (!open) {
      done()
    }
    iterators.forEach(async (iterator, i) => {
      try {
        while (!stopped) {
          const result = await iterator.next()
          if (result.done || stopped) {
            return
          }
          latest[i] = result.value
          yielded.add(i)
          if (!waitForAll || yielded.size === iterators.length) {
            push([...latest])
          }
        }
      } catch (error) {
        if (!stopped) {
          stop()
          done(error)
        }
      } finally {
        if (!--open) {
          done()
        }
      }
    })
    return stop
  })

/**
 * Yields the latest value of every generator each time any of them yields.
 * Ends when all of them have ended; ending it early closes them. If one of
 * them throws, the others are closed and the error is thrown to the consumer.
 * @template {AsyncIterable<unknown>[]} G
 * @param {G} gens
 * @returns {AsyncGenerator<LatestValues<G>>}
 */
const combineGens = (...gens) =>
  /** @type {AsyncGenerator<LatestValues<G>>} */ (combine(gens, false))

export default combineGens
