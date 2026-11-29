import type { YieldTypes } from "./combineGens.js";
/** @import { YieldTypes } from "./combineGens.js" */
/**
 * Like `combineGens`, but only yields once every generator has yielded a
 * (truthy) value.
 * @template {AsyncIterable<unknown>[]} G
 * @param {G} gens
 * @returns {AsyncGenerator<YieldTypes<G>>}
 */
declare const combineGensSettled: <G extends AsyncIterable<unknown>[]>(...gens: G) => AsyncGenerator<YieldTypes<G>>;
export default combineGensSettled;
