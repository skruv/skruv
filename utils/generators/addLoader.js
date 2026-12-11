import combineGens from "./combineGens.js"
import waitGen from "./waitGen.js"

/**
 * Yields `loader` if `component` has not yielded after `waitTime` ms, then
 * the component's results. The loader can be something like
 * div({ skruvFinished: false }, "Loading content").
 *
 * The component is called with an AbortSignal, like any async component. It
 * aborts when `signal` (if given) aborts, or when the loader ends (it is
 * closed with `return()`, e.g. by syncify when its element is removed). Pass
 * the enclosing component's signal so the component stops at once:
 * `async function* (signal) { yield* addLoader(Comp, loader, 300, signal) }`.
 * @template T, L
 * @param {(signal: AbortSignal) => AsyncGenerator<T>} component
 * @param {L} loader
 * @param {number} [waitTime = 300]
 * @param {AbortSignal} [signal] aborts the component's signal too
 *
 * @returns {AsyncGenerator<T | L>}
 */
const addLoader = async function* addLoader(
  component,
  loader,
  waitTime = 300,
  signal,
) {
  const controller = new AbortController()
  const abort = () => controller.abort(signal?.reason)
  if (signal?.aborted) {
    abort()
  } else {
    signal?.addEventListener("abort", abort, { once: true })
  }
  try {
    for await (const [showLoader, loadedComponent] of combineGens(
      waitGen(waitTime, loader),
      component(controller.signal),
    )) {
      if (loadedComponent === undefined && showLoader) {
        yield loader
      } else if (loadedComponent !== undefined) {
        yield loadedComponent
      }
    }
  } finally {
    signal?.removeEventListener("abort", abort)
    controller.abort()
  }
}

export default addLoader
