// Experimental: not part of skruv's API and not published to npm. See README.md.
import fromCallback from "../utils/generators/fromCallback.js"

/** @type {Record<string, EventSource?>} */
const channels = {}
/** @type {Record<string, [string, (evt: MessageEvent) => void][]>} */
const subs = {}

globalThis.addEventListener("beforeunload", () => {
  Object.entries(channels).forEach(([_url, channel]) => {
    if (channel) {
      channel.close()
    }
  })
})

globalThis.addEventListener("new_cookie_state", () => {
  Object.entries(channels).forEach(([url, channel]) => {
    if (channel) {
      channel.close()
    }
    setup(url)
  })
})
/**
 * @param {string} url
 */
const setup = (url) => {
  if (channels[url]?.readyState === EventSource.CLOSED) {
    if (channels[url]) {
      channels[url]?.close()
    }
    channels[url] = null
  }
  if (!subs[url]) {
    subs[url] = []
  }
  if (!channels[url]) {
    channels[url] = new EventSource(url)

    channels[url]?.addEventListener("error", () => {
      // Reconnect, unless every subscriber has left in the meantime
      setTimeout(() => subs[url]?.length && setup(url), 1000)
    })

    subs[url].map(([type, callback]) =>
      channels[url]?.addEventListener(type, callback),
    )
  }
}

/**
 * Yields the JSON-parsed data of every `type` event on the EventSource at `url`.
 * All subscribers to a url share one EventSource. Ending the iteration
 * (`break`, `return()`, `untilAborted`) removes its listener, and the last
 * subscriber to leave closes the EventSource.
 * @param {string|URL} url
 * @param {string} type
 * @returns {AsyncGenerator<unknown>}
 */
export default (url, type) =>
  fromCallback((/** @type {(data: unknown) => void} */ resolver) => {
    const key = url.toString()
    setup(key)
    const callback = (/** @type {MessageEvent} */ evt) => {
      if (evt.data) {
        resolver(JSON.parse(evt.data))
      }
    }
    /** @type {[string, (evt: MessageEvent) => void]} */
    const sub = [type, callback]
    subs[key].push(sub)
    channels[key]?.addEventListener(type, callback)
    return () => {
      subs[key] = subs[key].filter((s) => s !== sub)
      channels[key]?.removeEventListener(type, callback)
      if (!subs[key].length) {
        channels[key]?.close()
        channels[key] = null
      }
    }
  })
