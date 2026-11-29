/** @import { YieldTypes } from "./combineGens.js" */
/**
 * Like `combineGens`, but only yields once every generator has yielded a
 * (truthy) value.
 * @template {AsyncIterable<unknown>[]} G
 * @param {G} gens
 * @returns {AsyncGenerator<YieldTypes<G>>}
 */
const combineGensSettled = async function* (...gens) {
  /** @type {unknown[][]} */
  const vals = []
  /** @type {unknown[]} */
  const lastVals = new Array(gens.length)
  /** @type {(arg0: unknown[][]) => void} */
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
      vals.push(newVal)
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
      if (val && !val.some((e) => !e)) {
        // Every slot is filled: one value per generator, in order
        yield/** @type {YieldTypes<G>} */ (val)
      }
    }
  }
}

export default combineGensSettled
