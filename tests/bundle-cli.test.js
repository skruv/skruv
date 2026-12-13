// skruv-bundle and skruv-bundle-react, run as a user runs them: as commands, in
// a project that has skruv in node_modules
import "../utils/minidom.js"
import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { after, before, describe, test } from "node:test"
import { pathToFileURL } from "node:url"
import { promisify } from "node:util"
import { mini } from "./isolated.js"

const root = resolve(import.meta.dirname, "..")
const run = promisify(execFile)

/** @type {string} */
let project = ""
before(async () => {
  project = await mkdtemp(join(tmpdir(), "skruv-bundle-cli-"))
  await mkdir(join(project, "node_modules"))
  await symlink(root, join(project, "node_modules/skruv"), "dir")
  await writeFile(join(project, "note.txt"), "inlined text")
})
after(async () => {
  await rm(project, { recursive: true, force: true })
})

/**
 * A JSX app with the given attribute names, exporting the bundle's own
 * `render` and a `tree(onClick)`. `APP_NAME` comes from BUILD_DEFINES.
 * @param {{ className: string, htmlFor: string, onClick: string }} names
 */
const appSource = ({ className, htmlFor, onClick }) => `
import { css } from "skruv/utils/css.js"
import note from "inline:./note.txt"
export { render } from "skruv"
const scope = css\`  p  {  color :  blue ;  }  \`
export const tree = (handler) => (
  <div ${className}={scope}>
    <label ${htmlFor}="name" ${onClick}={handler}>{APP_NAME}</label>
    <p>{note}</p>
  </div>
)
`

/**
 * Bundles `source` with the command `script`, then loads the bundle.
 * @param {string} script
 * @param {string} name
 * @param {string} source
 */
const bundle = async (script, name, source) => {
  const entry = join(project, `${name}.jsx`)
  const output = join(project, `${name}.min.js`)
  await writeFile(entry, source)
  await run(process.execPath, [join(root, script), entry, output], {
    cwd: project,
    env: { ...process.env, BUILD_DEFINES: '{"APP_NAME":"\\"demo\\""}' },
  })
  const code = await readFile(output, "utf8")
  /** @type {{ render: typeof import("../skruv.js").render, tree: (onClick: () => void) => unknown }} */
  const mod = await import(pathToFileURL(output).href)
  return { code, output, mod }
}

/**
 * Renders the bundled tree, clicks the label and returns what happened.
 * @param {Awaited<ReturnType<typeof bundle>>["mod"]} mod
 */
const renderAndClick = (mod) => {
  let clicks = 0
  const container = document.createElement("div")
  document.createElement("section").appendChild(container)
  mod.render(
    mod.tree(() => clicks++),
    container,
  )
  const [label, p] = mini(container).childNodes
  label.dispatchEvent(new Event("click"))
  return { div: mini(container), label, p, clicks }
}

// Each test runs the commands in child processes, each with its own
// esbuild, on files of its own: they run at the same time
describe("skruv-bundle and skruv-bundle-react", { concurrency: true }, () => {
  for (const [script, names] of /** @type {const} */ ([
    [
      "utils/bundle.js",
      { className: "class", htmlFor: "for", onClick: "onclick" },
    ],
    [
      "utils/bundle-react.js",
      { className: "className", htmlFor: "htmlFor", onClick: "onClick" },
    ],
  ])) {
    test(`${script} bundles a JSX app with ${names.className}, ${names.htmlFor} and ${names.onClick}`, async () => {
      const name = script.includes("react") ? "react" : "html"
      const { code, output, mod } = await bundle(script, name, appSource(names))
      const { div, label, p, clicks } = renderAndClick(mod)
      assert.match(div.getAttribute("class") ?? "", /^skruv-css-scope-/)
      assert.equal(label.getAttribute("for"), "name")
      assert.equal(label.textContent, "demo") // from BUILD_DEFINES
      assert.equal(p.textContent, "inlined text") // inline: import
      assert.equal(clicks, 1)
      assert.ok(code.includes("p{color:#00f}"), "css template minified")
      assert.ok(code.includes(`sourceMappingURL=${name}.min.js.map`))
      const map = JSON.parse(await readFile(`${output}.map`, "utf8"))
      assert.ok(
        map.sources.some((/** @type {string} */ s) =>
          s.endsWith(`${name}.jsx`),
        ),
      )
    })

    test(`${script} without an input and output exits with an error`, async () => {
      await assert.rejects(
        run(process.execPath, [join(root, script), "only-input.jsx"]),
        (/** @type {{ code: number, stderr: string }} */ e) =>
          e.code === 1 &&
          e.stderr.includes("please supply one input file and one output path"),
      )
    })
  }

  test("skruv-bundle does not convert React names: only skruv-bundle-react does", async () => {
    const { mod } = await bundle(
      "utils/bundle.js",
      "html-with-react-names",
      appSource({
        className: "className",
        htmlFor: "htmlFor",
        onClick: "onclick",
      }),
    )
    const { div, label } = renderAndClick(mod)
    // Not converted, so they are camelCase names on HTML elements: dropped,
    // on the server as in a browser
    assert.equal(div.getAttribute("class"), null)
    assert.equal(div.getAttribute("className"), null)
    assert.equal(label.getAttribute("for"), null)
    assert.equal(label.getAttribute("htmlFor"), null)
  })
})

test("without esbuild-wasm installed, the tools say how to install it", async () => {
  // A copy of the loader where esbuild-wasm cannot be resolved
  const dir = await mkdtemp(join(tmpdir(), "skruv-no-esbuild-"))
  try {
    await writeFile(
      join(dir, "esbuildPeer.js"),
      await readFile(join(root, "utils/esbuildPeer.js"), "utf8"),
    )
    await writeFile(join(dir, "package.json"), '{ "type": "module" }')
    const error = await run(process.execPath, ["esbuildPeer.js"], {
      cwd: dir,
    }).then(
      () => assert.fail("loading esbuild-wasm should fail"),
      (e) => /** @type {{ code: number, stderr: string }} */ (e),
    )
    assert.equal(error.code, 1)
    assert.match(error.stderr, /npm install --save-dev esbuild-wasm/)
    assert.doesNotMatch(error.stderr, /ERR_MODULE_NOT_FOUND/)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
