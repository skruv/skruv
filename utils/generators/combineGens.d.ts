export type YieldTypes<G extends AsyncIterable<unknown>[]> = {
    [K in keyof G]: G[K] extends AsyncIterable<infer U> ? U : never;
};
export type LatestValues<G extends AsyncIterable<unknown>[]> = {
    [K in keyof G]: (G[K] extends AsyncIterable<infer U> ? U : never) | undefined;
};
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
 * Yields the latest value of every generator each time any of them yields.
 * @template {AsyncIterable<unknown>[]} G
 * @param {G} gens
 * @returns {AsyncGenerator<LatestValues<G>>}
 */
declare const combineGens: <G extends AsyncIterable<unknown>[]>(...gens: G) => AsyncGenerator<LatestValues<G>>;
export default combineGens;
