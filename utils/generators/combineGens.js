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
const combineGens = async function* (...gens) {
  /** @type {LatestValues<G>[]} */
  const vals = []
  /** @type {unknown[]} */
  const lastVals = new Array(gens.length)
  /** @type {(arg0: LatestValues<G>[]) => void} */
  let resolver
  let promise = new Promise((resolve) => {
    resolver = resolve
  })

  gens.forEach(async (gen, i) => {
    for await (const val of gen) {
      // Clone the last one, and modify the entry and then add to the stack
      const newVal = [...lastVals]
      newVal[i] = val
      lastVals[i] = val
      // One slot per generator, in order: the tuple shape TS cannot follow here
      vals.push(/** @type {LatestValues<G>} */ (newVal))
      resolver(vals)
    }
  })

  while (true) {
    await promise
    promise = new Promise((resolve) => {
      resolver = resolve
    })
    while (vals.length) {
      const val = vals.shift()
      if (val) {
        yield val
      }
    }
  }
}

export default combineGens
