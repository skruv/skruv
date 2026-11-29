import assert from "node:assert"
import test from "node:test"
import { Location } from "../utils/minidom.js"

test("minidom", async () => {
  globalThis.location = new Location("http://127.0.0.1:8000/")
  const frontend = await import("../examples/ssr/index.js")
  await frontend.default()
  assert.strictEqual(
    document.documentElement.innerHTML,
    '<!DOCTYPE html><html lang="en-US" class="skruv-css-scope-853650928"><head><title>Write todos</title><meta name="viewport" content="width=device-width, initial-scale=1"/><style>@scope (.skruv-css-scope-853650928) {\n  :scope {\n    color: #f1f1f1;\n    background: #0f0f0f;\n  }\n\n  body {\n    max-width: 40ch;\n    margin: 0 auto;\n  }\n\n  form {\n    display: flex;\n    align-items: end;\n  }\n  label { flex: 1; }\n  input { width: 100%; }\n  a { color: #9b9b9b; }\n}</style><link rel="icon" href="/icon.svg" type="image/svg+xml" sizes="any"/><meta name="description" content="Skruv todo-list"/></head><body><main><h1>Write todos</h1><form><label>What do you need to do?<input type="text" name="todo"/></label><button>New!</button></form><ol><li>Write todos <a href="#">x</a></li></ol></main>test<!--test--></body></html>',
  )
})
