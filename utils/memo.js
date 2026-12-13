import { versionOf } from "./state.js"
import { reuseCopy } from "./syncify.js"

/**
 * Whether `args` are what an array method passes after the item: its index
 * and the array, holding the item at that index.
 * @param {unknown} item
 * @param {unknown[]} args
 */
const isArrayCallback = (item, args) =>
  args.length === 2 &&
  typeof args[0] === "number" &&
  Array.isArray(args[1]) &&
  args[1][args[0]] === item

/**
 * Wrap a function that builds the vnode for one state item (a list row), so
 * that it builds again only when that item changed. Until then it returns the
 * vnode it built last time, syncify reuses its copy, and render skips the row
 * without diffing it. Toggling one row of a long list then costs about as
 * much as the rows that changed, not as the whole list.
 *
 * ```js
 * const row = memo((todo) =>
 *   li({ skruvKey: todo, onclick: () => { todo.done = !todo.done } },
 *     todo.done ? s(todo.text) : todo.text))
 * // in the list: state.todos.map(row)
 * ```
 *
 * - `item` must be a `createState` object or array. A change at or below it
 *   builds the row again; any other value is built on every call.
 * - Anything else the row depends on is passed as more arguments
 *   (`row(todo, state.editingId === todo.id)`), which are compared with
 *   `===`. `build` should not read state through anything but its arguments.
 * - As an array callback (`list.map(row)`), the index and the array that
 *   `map` passes are dropped: they are not the row's arguments, and the
 *   array is new on every change, so comparing them would rebuild every row.
 * - The row's event handlers come from the build that made it, so read
 *   state through the item in them (`todo.done`), not from values copied
 *   when the row was built.
 * - A row may contain async components (async generators, promises): they
 *   keep running and update the row in place, and the row is still skipped
 *   when the list renders again. A plain function component in it is called
 *   again on every render instead (the row is then copied and diffed).
 *
 * Each `memo` call keeps its own cache, so the same item can have different
 * rows in different lists.
 *
 * With `{ follows: true }`, the row shows changes of its item itself (with
 * `follow` or a component that subscribes to it), so a change to the item
 * does not build it again: only other arguments do. Building it again would
 * restart what follows the item, for nothing.
 *
 * ```js
 * const row = memo((todo) =>
 *   li({ skruvKey: todo }, follow(todo, (t) => span(t.text))), { follows: true })
 * ```
 *
 * @template [I=any] the item: a `createState` object, or anything else (built every time)
 * @template {unknown[]} [A=[]] the extra arguments
 * @template [V=unknown] what `build` returns
 * @param {(item: I, ...args: A) => V} build
 * @param {{ follows?: boolean }} [options]
 * @returns {(item: I, ...args: A) => V}
 */
export const memo = (build, { follows = false } = {}) => {
  /** @type {WeakMap<object, { version: number, args: A, vnode: V }>} */
  const cache = new WeakMap()
  return (item, ...rest) => {
    // Called by map/forEach/filter: (item, index, array). Those two change
    // with the list, not with the row
    const args = isArrayCallback(item, rest)
      ? /** @type {A} */ (/** @type {unknown} */ ([]))
      : rest
    const version = versionOf(item)
    if (version === undefined) {
      return build(item, ...args)
    }
    // Only state objects have a version
    const key = /** @type {object} */ (item)
    const hit = cache.get(key)
    if (
      hit &&
      (follows || hit.version === version) &&
      hit.args.length === args.length &&
      hit.args.every((arg, i) => arg === args[i])
    ) {
      return hit.vnode
    }
    const vnode = build(item, ...args)
    if (typeof vnode === "object" && vnode !== null) {
      reuseCopy(vnode)
    }
    // Stored under the version it was built from: a build that changes the
    // item (it should not) makes the next call build again
    cache.set(key, { version, args, vnode })
    return vnode
  }
}

export default memo
