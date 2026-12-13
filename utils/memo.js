import { versionOf } from "./state.js"
import { reuseCopy } from "./syncify.js"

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
 * // in the list: state.todos.map((todo) => row(todo))
 * ```
 *
 * - `item` must be a `createState` object or array. A change at or below it
 *   builds the row again; any other value is built on every call.
 * - Anything else the row depends on is passed as more arguments
 *   (`row(todo, state.editing === todo)`), which are compared with `===`.
 *   `build` should not read state through anything but its arguments.
 * - The row's event handlers come from the build that made it, so read
 *   state through the item in them (`todo.done`), not from values copied
 *   when the row was built.
 * - A row with async parts (generators, promises, function components) still
 *   works, but it is copied and diffed again each time, as without memo.
 *
 * Each `memo` call keeps its own cache, so the same item can have different
 * rows in different lists.
 *
 * @template {object} I
 * @template {unknown[]} A
 * @template V
 * @param {(item: I, ...args: A) => V} build
 * @returns {(item: I, ...args: A) => V}
 */
export const memo = (build) => {
  /** @type {WeakMap<object, { version: number, args: A, vnode: V }>} */
  const cache = new WeakMap()
  return (item, ...args) => {
    const version = versionOf(item)
    if (version === undefined) {
      return build(item, ...args)
    }
    const hit = cache.get(item)
    if (
      hit &&
      hit.version === version &&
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
    cache.set(item, { version, args, vnode })
    return vnode
  }
}

export default memo
