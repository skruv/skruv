/**
 * @template T
 * @param  {...AsyncGenerator<T>} gens
 * @returns {AsyncGenerator<T[]>}
 */
declare const combineGensSettled: <T>(...gens: AsyncGenerator<T>[]) => AsyncGenerator<T[]>;
export default combineGensSettled;
