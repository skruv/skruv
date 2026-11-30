export default _default;
/**
 * Yields the JSON-parsed data of every `type` event on the EventSource at `url`.
 * All subscribers to a url share one EventSource. Ending the iteration
 * (`break`, `return()`, `untilAborted`) removes its listener, and the last
 * subscriber to leave closes the EventSource.
 * @param {string|URL} url
 * @param {string} type
 * @returns {AsyncGenerator<unknown>}
 */
declare function _default(url: string | URL, type: string): AsyncGenerator<unknown>;
