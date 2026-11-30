import { before, describe } from "node:test"

import { reset as resetDom } from "../utils/minidom.js"
import { reset as resetSyncify } from "../utils/syncify.js"

/**
 * A group of tests that starts from a fresh minidom document and hydration
 * state, as if it ran in its own process.
 * @param {string} name
 * @param {() => void} fn
 */
export default (name, fn) =>
  describe(name, () => {
    before(() => {
      resetDom()
      resetSyncify()
    })
    fn()
  })
