/**
 * @template T
 * @param  {...AsyncGenerator<T>} gens
 * @returns {AsyncGenerator<T[]>}
 */
declare const combineGens: <T>(...gens: AsyncGenerator<T>[]) => AsyncGenerator<T[]>;
export default combineGens;
