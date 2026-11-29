import { elementFactory, render } from "../../skruv.js"
import { css, cssTextGenerator } from "../../utils/css.js"
import addLoader from "../../utils/generators/addLoader.js"
import waitPromise from "../../utils/generators/waitPromise.js"
import { createState } from "../../utils/state.js"
import { syncify } from "../../utils/syncify.js"

const {
  html,
  head,
  title,
  meta,
  style,
  body,
  main,
  h1,
  p,
  button,
  section,
  canvas,
} = elementFactory

const styles = css`
  :scope {
    color: #f1f1f1;
    background: #0f0f0f;
  }
  main {
    max-width: 40ch;
    margin: 0 auto;
  }
  canvas {
    width: 100%;
    aspect-ratio: 1;
  }
`

/** How long the simulated content takes to load. */
const loadTime = 2500

const state = createState({ loads: 1 })

/**
 * Draw one frame: squares that are subdivided where they overlap a circle that
 * grows and shrinks around the top left corner. After https://www.dwitter.net/d/17835
 * @param {HTMLCanvasElement} element
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} t Seconds since the animation started
 */
const drawFrame = (element, ctx, t) => {
  ctx.clearRect(0, 0, element.width, element.height)
  const radiusSquared = 2e6 * Math.sin(t) ** 2
  /**
   * @param {number} x
   * @param {number} y
   * @param {number} size
   */
  const square = (x, y, size) => {
    if (x * x + y * y > radiusSquared) {
      ctx.strokeRect(x, y, size, size)
    } else if (size > 9) {
      const half = size / 2
      square(x, y, half)
      square(x + half, y, half)
      square(x, y + half, half)
      square(x + half, y + half, half)
    }
  }
  square(4, 4, 1072)
}

/**
 * A canvas that animates until it is removed from the page. `skruvFinished:
 * false` marks it as a placeholder, so `hydrationPromise` (and SSR) wait for
 * the real content.
 */
const loader = () =>
  canvas({
    width: "1080",
    height: "1080",
    skruvFinished: false,
    skruvAfterCreate: (element) => {
      const ctx = element.getContext?.("2d")
      if (!ctx) {
        return // no canvas support (e.g. minidom)
      }
      ctx.lineWidth = 4
      ctx.strokeStyle = getComputedStyle(element).color
      const start = performance.now()
      const frame = () => {
        if (!element.isConnected) {
          return // the content has replaced the loader
        }
        drawFrame(element, ctx, (performance.now() - start) / 1000)
        requestAnimationFrame(frame)
      }
      requestAnimationFrame(frame)
    },
  })

/**
 * Simulated slow content.
 * @param {number} load
 */
const content = async function* (load) {
  await waitPromise(loadTime)
  yield p(`Content loaded (load ${load}).`)
}

render(
  syncify(
    html(
      { lang: "en-US", class: styles },
      head(
        title("Skruv - loader"),
        meta({
          name: "viewport",
          content: "width=device-width, initial-scale=1",
        }),
        style(cssTextGenerator),
      ),
      body(
        main(
          h1("Loader"),
          p(
            `The content below takes ${loadTime / 1000} s to load. addLoader shows the canvas animation if it has not arrived after 300 ms.`,
          ),
          button({ onclick: () => state.loads++ }, "Load again"),
          async function* () {
            for await (const s of state) {
              // a new source on every load, so the loader shows again
              yield section(addLoader(() => content(s.loads), loader()))
            }
          },
        ),
      ),
    ),
  ),
)
