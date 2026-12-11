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
declare const addLoader: <T, L>(component: (signal: AbortSignal) => AsyncGenerator<T>, loader: L, waitTime?: number, signal?: AbortSignal) => AsyncGenerator<T | L>;
export default addLoader;
