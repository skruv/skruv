/**
 * Turns a callback-style source into an async generator: `setupFunc` is called
 * once with a callback, and every value passed to it is yielded.
 * @template T
 * @param {(callback: (value: T) => void) => void} setupFunc
 * @returns {AsyncGenerator<T>}
 */
const fromCallback = async function* (setupFunc) {
  /** @type {(value: T) => void} */
  let _resolver
  // we use a middleman function to be able to replace the resolver
  /** @type {(value: T) => void} */
  const resolver = (value) => _resolver(value)
  /** @type {Promise<T>} */
  let promise = new Promise((resolve) => {
    _resolver = resolve
  })
  setupFunc(resolver)

  while (true) {
    const value = await promise
    promise = new Promise((resolve) => {
      _resolver = resolve
    })
    yield value
  }
}

export default fromCallback
