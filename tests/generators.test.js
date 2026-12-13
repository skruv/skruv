import "../utils/minidom.js"
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import combineGens from "../utils/generators/combineGens.js"
import combineGensSettled from "../utils/generators/combineGensSettled.js"
import follow from "../utils/generators/follow.js"
import fromCallback from "../utils/generators/fromCallback.js"
import interval from "../utils/generators/interval.js"
import untilAborted from "../utils/generators/untilAborted.js"
import waitGen from "../utils/generators/waitGen.js"
import { createState } from "../utils/state.js"

const tick = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Collects every value of `iterable` until it ends.
 * @template T
 * @param {AsyncIterable<T>} iterable
 */
const collect = async (iterable) => {
  /** @type {T[]} */
  const values = []
  for await (const value of iterable) {
    values.push(value)
  }
  return values
}

/**
 * A source that yields the given values one tick apart (forever, if `forever`)
 * and counts how often it is closed.
 * @param {unknown[]} values
 * @param {boolean} [forever]
 */
const source = (values, forever = false) => {
  const counts = { closed: 0 }
  const iterable = (async function* () {
    try {
      for (const value of values) {
        await tick()
        yield value
      }
      while (forever) {
        await tick()
        yield values.at(-1)
      }
    } finally {
      counts.closed++
    }
  })()
  return { iterable, counts }
}

describe("fromCallback", () => {
  test("values that arrive at once are all yielded, in order", async () => {
    const iterator = fromCallback((push, done) => {
      push(1)
      push(2)
      push(3)
      done()
    })
    assert.deepEqual(await collect(iterator), [1, 2, 3])
  })

  test("values that arrive while the consumer is busy are queued", async () => {
    /** @type {(value: number) => void} */
    let push = () => {}
    const iterator = fromCallback((p) => {
      push = p
    })
    assert.equal(await Promise.race([iterator.next(), tick(5)]), undefined)
    push(1) // settles the parked next()
    push(2)
    push(3)
    assert.deepEqual(await iterator.next(), { done: false, value: 2 })
    assert.deepEqual(await iterator.next(), { done: false, value: 3 })
    await iterator.return(undefined)
  })

  test("setup runs on the first next(), and not at all if closed first", async () => {
    let setups = 0
    const iterator = fromCallback(() => {
      setups++
    })
    assert.equal(setups, 0)
    iterator.next()
    assert.equal(setups, 1)
    await iterator.return(undefined)

    const unused = fromCallback(() => {
      setups++
    })
    await unused.return(undefined)
    assert.deepEqual(await unused.next(), { done: true, value: undefined })
    assert.equal(setups, 1)
  })

  test("return() settles a parked next() at once and runs cleanup once", async () => {
    let cleanups = 0
    /** @type {(value: string) => void} */
    let push = () => {}
    const iterator = fromCallback((p) => {
      push = p
      return () => cleanups++
    })
    const parked = iterator.next()
    await iterator.return(undefined)
    assert.deepEqual(await parked, { done: true, value: undefined })
    await iterator.return(undefined)
    push("late") // ignored
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
    assert.equal(cleanups, 1)
  })

  test("done() ends after the queued values are read, then runs cleanup", async () => {
    let cleanups = 0
    const iterator = fromCallback((push, done) => {
      push("a")
      done()
      push("ignored after done")
      return () => cleanups++
    })
    assert.deepEqual(await collect(iterator), ["a"])
    assert.equal(cleanups, 1)
  })

  test("done() during setup with nothing queued still runs cleanup", async () => {
    let cleanups = 0
    const iterator = fromCallback((_push, done) => {
      done()
      return () => cleanups++
    })
    assert.deepEqual(await collect(iterator), [])
    assert.equal(cleanups, 1)
  })

  test("break in for await runs cleanup", async () => {
    let cleanups = 0
    const iterator = fromCallback((push) => {
      push(1)
      push(2)
      return () => cleanups++
    })
    for await (const _ of iterator) {
      break
    }
    assert.equal(cleanups, 1)
  })

  test("the signal aborts when the iteration ends, removing listeners added with it", async () => {
    const target = new EventTarget()
    /** @type {AbortSignal | undefined} */
    let setupSignal
    const iterator = fromCallback((push, _done, signal) => {
      setupSignal = signal
      target.addEventListener("ping", () => push("ping"), { signal })
    })
    const first = iterator.next()
    assert.equal(setupSignal?.aborted, false)
    target.dispatchEvent(new Event("ping"))
    assert.deepEqual(await first, { done: false, value: "ping" })
    await iterator.return(undefined)
    assert.equal(setupSignal?.aborted, true)
    target.dispatchEvent(new Event("ping")) // the listener is gone
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("done() also aborts the signal", async () => {
    /** @type {AbortSignal | undefined} */
    let setupSignal
    const iterator = fromCallback((push, done, signal) => {
      setupSignal = signal
      push(1)
      done()
    })
    assert.deepEqual(await collect(iterator), [1])
    assert.equal(setupSignal?.aborted, true)
  })

  test("done(error) throws the error after the queued values", async () => {
    let cleanups = 0
    const iterator = fromCallback((push, done) => {
      push(1)
      push(2)
      done(new Error("source failed"))
      return () => cleanups++
    })
    /** @type {unknown[]} */
    const values = []
    await assert.rejects(async () => {
      for await (const value of iterator) {
        values.push(value)
      }
    }, /source failed/)
    assert.deepEqual(values, [1, 2])
    assert.equal(cleanups, 1)
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("done(error) rejects a parked next(); later calls are done", async () => {
    /** @type {(error?: unknown) => void} */
    let done = () => {}
    const iterator = fromCallback((_push, d) => {
      done = d
    })
    const parked = iterator.next()
    const alsoParked = iterator.next()
    done(new Error("later failure"))
    await assert.rejects(parked, /later failure/)
    assert.deepEqual(await alsoParked, { done: true, value: undefined })
  })

  test("return() after done(error) discards the error", async () => {
    const iterator = fromCallback((push, done) => {
      push(1)
      done(new Error("unread"))
    })
    assert.deepEqual(await iterator.next(), { done: false, value: 1 })
    await iterator.return(undefined)
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("an error in setup rejects next(), and the iterator is then done", async () => {
    const iterator = fromCallback(() => {
      throw new Error("setup failed")
    })
    await assert.rejects(iterator.next(), /setup failed/)
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("throw() closes it and rejects with the error", async () => {
    let cleanups = 0
    const iterator = fromCallback((push) => {
      push(1)
      return () => cleanups++
    })
    await iterator.next()
    await assert.rejects(iterator.throw(new Error("stop")), /stop/)
    assert.equal(cleanups, 1)
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("untilAborted ends a parked loop at once and runs cleanup", async () => {
    let cleanups = 0
    const controller = new AbortController()
    const iterator = fromCallback(() => () => cleanups++)
    const loop = collect(untilAborted(iterator, controller.signal))
    await tick()
    controller.abort()
    assert.deepEqual(await loop, [])
    assert.equal(cleanups, 1)
  })
})

describe("combineGens", () => {
  test("yields the latest value of each, undefined until its first", async () => {
    const values = await collect(
      combineGens(source(["a1"]).iterable, source([]).iterable),
    )
    assert.deepEqual(values, [["a1", undefined]])
    const both = await collect(
      combineGens(
        (async function* () {
          yield "a"
          await tick(20)
          yield "b"
        })(),
        (async function* () {
          await tick(10)
          yield 1
        })(),
      ),
    )
    assert.deepEqual(both, [
      ["a", undefined],
      ["a", 1],
      ["b", 1],
    ])
  })

  test("each yielded array is a new one", async () => {
    const values = await collect(
      combineGens(source([1, 2]).iterable, source(["x"]).iterable),
    )
    assert.equal(new Set(values).size, values.length)
  })

  test("ends when every source has ended, and with no sources", async () => {
    const a = source([1, 2])
    const b = source([3])
    assert.equal((await collect(combineGens(a.iterable, b.iterable))).length, 3)
    assert.equal(a.counts.closed + b.counts.closed, 2)
    assert.deepEqual(await collect(combineGens()), [])
  })

  test("a source that throws closes the others and the error reaches the consumer", async () => {
    const other = source([1], true)
    const failing = (async function* () {
      yield "first"
      await tick(5)
      throw new Error("source failed")
    })()
    /** @type {unknown[]} */
    const values = []
    await assert.rejects(async () => {
      for await (const value of combineGens(failing, other.iterable)) {
        values.push(value)
      }
    }, /source failed/)
    assert.deepEqual(values[0], ["first", undefined])
    await tick(5)
    assert.equal(other.counts.closed, 1)
  })

  test("break closes every source that is still open", async () => {
    const a = source([1], true)
    const b = source([2], true)
    for await (const _ of combineGens(a.iterable, b.iterable)) {
      break
    }
    await tick(5)
    assert.deepEqual([a.counts.closed, b.counts.closed], [1, 1])
  })

  test("an aborted component releases its state subscriptions at once", async () => {
    const state = createState({ a: { n: 1 }, b: { n: 2 } })
    const controller = new AbortController()
    /** @type {unknown[]} */
    const seen = []
    const loop = (async () => {
      for await (const [a, b] of untilAborted(
        combineGens(state.a, state.b),
        controller.signal,
      )) {
        seen.push([a?.n, b?.n])
      }
    })()
    await tick()
    state.a.n = 3
    await tick()
    const start = Date.now()
    controller.abort()
    await loop
    assert.ok(Date.now() - start < 50, "the loop ended at once")
    state.b.n = 4 // no subscriber left to wake
    await tick()
    assert.deepEqual(seen.at(-1), [3, 2])
  })
})

describe("combineGensSettled", () => {
  test("yields once every source has yielded, falsy values included", async () => {
    const values = await collect(
      combineGensSettled(
        (async function* () {
          yield 0
          await tick(10)
          yield "a"
        })(),
        (async function* () {
          await tick(5)
          yield "b"
        })(),
      ),
    )
    assert.deepEqual(values, [
      [0, "b"],
      ["a", "b"],
    ])
  })

  test("a source that only yields falsy values still counts", async () => {
    const values = await collect(
      combineGensSettled(source([0]).iterable, source([""]).iterable),
    )
    assert.deepEqual(values, [[0, ""]])
  })

  test("nothing is yielded if a source ends without yielding", async () => {
    const values = await collect(
      combineGensSettled(source([1, 2]).iterable, source([]).iterable),
    )
    assert.deepEqual(values, [])
  })

  test("break closes every source", async () => {
    const a = source([1], true)
    const b = source([2], true)
    for await (const _ of combineGensSettled(a.iterable, b.iterable)) {
      break
    }
    await tick(5)
    assert.deepEqual([a.counts.closed, b.counts.closed], [1, 1])
  })
})

describe("waitGen", () => {
  test("yields the value once after the wait, then ends", async () => {
    const start = Date.now()
    assert.deepEqual(await collect(waitGen(20, "x")), ["x"])
    assert.ok(Date.now() - start >= 15)
  })

  test("return() before the wait is over ends it at once", async () => {
    const iterator = waitGen(10_000, "x")
    const parked = iterator.next()
    await iterator.return(undefined)
    assert.deepEqual(await parked, { done: true, value: undefined })
  })
})

describe("interval", () => {
  test("yields the value repeatedly, counted from each next()", async () => {
    const iterator = interval(5, "tick")
    assert.deepEqual(await iterator.next(), { done: false, value: "tick" })
    await tick(30) // a slow consumer: no backlog builds up
    const start = Date.now()
    assert.deepEqual(await iterator.next(), { done: false, value: "tick" })
    assert.ok(Date.now() - start >= 3, "waited for a new tick")
    await iterator.return(undefined)
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("untilAborted ends it at once instead of after the next tick", async () => {
    const controller = new AbortController()
    const loop = collect(untilAborted(interval(10_000, 1), controller.signal))
    await tick()
    const start = Date.now()
    controller.abort()
    assert.deepEqual(await loop, [])
    assert.ok(Date.now() - start < 50)
  })
})

describe("follow", () => {
  test("shows build(value) for every value and ends with its source", async () => {
    const values = await collect(
      follow(source([1, 2, 3]).iterable, (n) => /** @type {number} */ (n) * 10),
    )
    assert.deepEqual(values, [10, 20, 30])
  })

  test("return() closes a state subscription while a next() waits", async () => {
    const state = createState({ n: 1 })
    const iterator = follow(state, (s) => s.n)[Symbol.asyncIterator]()
    assert.deepEqual(await iterator.next(), { done: false, value: 1 })
    const waiting = iterator.next()
    await iterator.return?.()
    assert.deepEqual(await waiting, { done: true, value: undefined })
    state.n = 2
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("each iteration starts its own run of the source", async () => {
    const state = createState({ n: 1 })
    const shown = follow(state, (s) => s.n)
    const a = shown[Symbol.asyncIterator]()
    const b = shown[Symbol.asyncIterator]()
    assert.equal((await a.next()).value, 1)
    await a.return?.()
    assert.equal((await b.next()).value, 1)
    await b.return?.()
  })

  test("an error from build rejects next()", async () => {
    const state = createState({ n: 1 })
    const iterator = follow(state, () => {
      throw new Error("bad row")
    })[Symbol.asyncIterator]()
    await assert.rejects(iterator.next(), /bad row/)
    await iterator.return?.()
  })
})

describe("untilAborted", () => {
  test("ends at once on abort for a source that only stops between values", async () => {
    let closed = false
    const never = (async function* () {
      try {
        await new Promise(() => {})
        yield 1
      } finally {
        closed = true
      }
    })()
    const controller = new AbortController()
    const loop = collect(untilAborted(never, controller.signal))
    await tick()
    controller.abort()
    assert.deepEqual(await loop, [])
    // An async generator in the middle of an await closes only after it
    assert.equal(closed, false)
  })

  test("passes values on until the abort, and none after it", async () => {
    const state = createState({ n: 0 })
    const controller = new AbortController()
    const iterator = untilAborted(state.getGenerator("n"), controller.signal)
    assert.deepEqual(await iterator.next(), { done: false, value: 0 })
    state.n = 1
    assert.deepEqual(await iterator.next(), { done: false, value: 1 })
    controller.abort()
    state.n = 2
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("passes on the values of any source, and its end and its errors", async () => {
    const signal = new AbortController().signal
    // An async generator has no mark: its values are raced against the abort
    assert.deepEqual(
      await collect(untilAborted(source([1, 2]).iterable, signal)),
      [1, 2],
    )
    const failing = (async function* () {
      yield 1
      throw new Error("source failed")
    })()
    const iterator = untilAborted(failing, signal)
    assert.deepEqual(await iterator.next(), { done: false, value: 1 })
    await assert.rejects(iterator.next(), /source failed/)
  })

  test("a value that arrives after the abort is not passed on", async () => {
    const controller = new AbortController()
    /** @type {(value: IteratorResult<number>) => void} */
    let deliver = () => {}
    /** @type {AsyncIterable<number>} */
    const late = {
      [Symbol.asyncIterator]: () => ({
        next: () => new Promise((resolve) => (deliver = resolve)),
      }),
    }
    const iterator = untilAborted(late, controller.signal)
    const waiting = iterator.next()
    controller.abort()
    deliver({ done: false, value: 1 })
    assert.deepEqual(await waiting, { done: true, value: undefined })
    assert.deepEqual(await iterator.next(), { done: true, value: undefined })
  })

  test("await using closes it", async () => {
    let closes = 0
    {
      await using iterator = untilAborted(
        fromCallback(() => () => {
          closes++
        }),
        new AbortController().signal,
      )
      iterator.next()
      await tick()
    }
    assert.equal(closes, 1)
  })

  test("return() and throw() close the source", async () => {
    let closes = 0
    const make = () =>
      fromCallback(() => () => {
        closes++
      })
    const signal = new AbortController().signal
    const a = untilAborted(make(), signal)
    const waiting = a.next()
    await tick()
    assert.deepEqual(await a.return(undefined), {
      done: true,
      value: undefined,
    })
    assert.deepEqual(await waiting, { done: true, value: undefined })
    const b = untilAborted(make(), signal)
    b.next()
    await tick()
    await assert.rejects(b.throw(new Error("stop")), /stop/)
    assert.equal(closes, 2)
  })
})
