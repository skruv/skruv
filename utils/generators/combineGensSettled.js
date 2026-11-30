import { combine } from "./combineGens.js"

/** @import { YieldTypes } from "./combineGens.js" */
/**
 * Like `combineGens`, but only yields once every generator has yielded at
 * least once (any value, including `0`, `""`, `false` and `undefined`).
 * @template {AsyncIterable<unknown>[]} G
 * @param {G} gens
 * @returns {AsyncGenerator<YieldTypes<G>>}
 */
const combineGensSettled = (...gens) =>
  /** @type {AsyncGenerator<YieldTypes<G>>} */ (combine(gens, true))

export default combineGensSettled
