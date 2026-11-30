/** @import { Element } from "../utils/minidom.js" */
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

/**
 * A node as it is under test: lib.dom types `document` as a browser
 * document, but the tests run against minidom.
 * @param {unknown} node
 */
export const mini = (node) => /** @type {Element} */ (node)

/**
 * The descendants of `root` with the given node name, in document order.
 * @param {unknown} root
 * @param {string} name
 * @returns {Element[]}
 */
export const findAll = (root, name) =>
  mini(root).childNodes.flatMap((c) => [
    ...(c.nodeName === name ? [c] : []),
    ...findAll(c, name),
  ])
