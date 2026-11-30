// Tests for experimental/: these modules are not published to npm
import "../utils/minidom.js"
import assert from "node:assert/strict"
import { describe, test } from "node:test"
import channel from "../experimental/channel.js"

describe("channel", () => {
  /** A stand-in EventSource that records listeners and whether it is closed */
  class FakeEventSource {
    static CLOSED = 2
    /** @type {FakeEventSource[]} */
    static instances = []
    readyState = 1
    /** @type {Map<string, Set<(evt: { data: string }) => void>>} */
    listeners = new Map()
    /** @param {string} url */
    constructor(url) {
      this.url = url
      FakeEventSource.instances.push(this)
    }
    /**
     * @param {string} type
     * @param {(evt: { data: string }) => void} callback
     */
    addEventListener(type, callback) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set())
      this.listeners.get(type)?.add(callback)
    }
    /**
     * @param {string} type
     * @param {(evt: { data: string }) => void} callback
     */
    removeEventListener(type, callback) {
      this.listeners.get(type)?.delete(callback)
    }
    close() {
      this.readyState = FakeEventSource.CLOSED
    }
    /**
     * @param {string} type
     * @param {unknown} data
     */
    emit(type, data) {
      for (const callback of this.listeners.get(type) ?? []) {
        callback({ data: JSON.stringify(data) })
      }
    }
  }
  const realEventSource = globalThis.EventSource

  test("subscribers share one EventSource; the last to leave closes it", async (t) => {
    globalThis.EventSource = /** @type {typeof EventSource} */ (
      /** @type {unknown} */ (FakeEventSource)
    )
    t.after(() => {
      globalThis.EventSource = realEventSource
    })
    const first = channel("https://example.com/events", "update")
    const second = channel("https://example.com/events", "update")
    const firstNext = first.next()
    const secondNext = second.next()
    assert.equal(FakeEventSource.instances.length, 1)
    const [eventSource] = FakeEventSource.instances
    eventSource.emit("update", { n: 1 })
    eventSource.emit("update", { n: 2 }) // queued, not dropped
    eventSource.emit("other", { n: 9 }) // another type: not delivered
    assert.deepEqual((await firstNext).value, { n: 1 })
    assert.deepEqual((await secondNext).value, { n: 1 })
    assert.deepEqual((await first.next()).value, { n: 2 })

    await first.return(undefined)
    assert.equal(eventSource.listeners.get("update")?.size, 1)
    assert.equal(eventSource.readyState, 1, "still open for the second")
    await second.return(undefined)
    assert.equal(eventSource.listeners.get("update")?.size, 0)
    assert.equal(eventSource.readyState, FakeEventSource.CLOSED)
  })
})
