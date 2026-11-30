import fromCallback from "./fromCallback.js"

/**
 * Yields `value` once, `time` ms after the first `next()`, then ends. Ending it
 * early clears the timer.
 * @template T
 * @param {number} time
 * @param {T} value
 * @returns {AsyncGenerator<T>}
 */
const waitGen = (time, value) =>
  fromCallback((push, done) => {
    const timer = setTimeout(() => {
      push(value)
      done()
    }, time)
    return () => clearTimeout(timer)
  })

export default waitGen
