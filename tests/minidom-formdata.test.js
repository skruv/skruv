/* global Location FormData */
import '../utils/minidom.js'

import assert from 'node:assert'
import test from 'node:test'

const htmlNS = 'http://www.w3.org/1999/xhtml'
const sleep = ms => new Promise(r => setTimeout(r, ms))

test('the ssr example submit path works under minidom (FormData + form reset)', async () => {
  // @ts-expect-error: minidom makes locations constructible
  globalThis.location = new Location('http://127.0.0.1:8000/')
  const frontend = await import('../examples/ssr/index.js')
  await frontend.default()

  const walk = (node, fn) => {
    fn(node)
    for (const child of node.childNodes || []) walk(child, fn)
  }
  const found = { form: null, input: null }
  walk(document.documentElement, n => {
    if (n.nodeName === 'form') found.form = n
    if (n.nodeName === 'input') found.input = n
  })
  assert.ok(found.form, 'form rendered')
  assert.ok(found.input, 'input rendered')

  found.input.value = 'Test todo'
  found.form.dispatchEvent({ type: 'submit' }) // must not throw
  await sleep(50) // let the state subscription re-render

  const text = (node) =>
    node.nodeName === '#text' ? node.data
      : (node.childNodes || []).reduce((acc, c) => acc + text(c), '')
  const ol = { n: null }
  walk(document.documentElement, n => { if (n.nodeName === 'ol') ol.n = n })
  assert.ok(text(ol.n).includes('Test todo'), 'new todo rendered')
  assert.strictEqual(found.input.value, '', 'form reset cleared the input')
})

test('FormData reads named fields from a minidom form element', () => {
  const form = document.createElementNS(htmlNS, 'form')
  const input = document.createElementNS(htmlNS, 'input')
  input.setAttribute('type', 'text')
  input.setAttribute('name', 'todo')
  input.value = 'from property' // value set as a property (what skruv does)
  form.appendChild(input)
  const input2 = document.createElementNS(htmlNS, 'input')
  input2.setAttribute('type', 'text')
  input2.setAttribute('name', 'todo')
  input2.setAttribute('value', 'from attribute') // no property: fall back to attribute
  form.appendChild(input2)

  const fd = new FormData(form)
  assert.strictEqual(fd.get('todo'), 'from property')
  assert.deepStrictEqual(fd.getAll('todo'), ['from property', 'from attribute'])
  assert.ok(fd.has('todo'))
  assert.strictEqual(fd.get('missing'), null)
})

test('form reset() restores controls from their attributes', () => {
  const form = document.createElementNS(htmlNS, 'form')
  const input = document.createElementNS(htmlNS, 'input')
  input.setAttribute('type', 'text')
  input.setAttribute('name', 'todo')
  form.appendChild(input)
  const checkbox = document.createElementNS(htmlNS, 'input')
  checkbox.setAttribute('type', 'checkbox')
  checkbox.setAttribute('name', 'flag')
  checkbox.setAttribute('checked', 'false')
  form.appendChild(checkbox)

  input.value = 'dirty'
  checkbox.checked = true
  form.reset()
  assert.strictEqual(input.value, '')
  assert.strictEqual(checkbox.checked, false)
})

test('FormData delegates to the native implementation for non-minidom arguments', () => {
  // no-arg form: empty, same as native
  const empty = new FormData()
  assert.deepStrictEqual([...empty.entries()], [])
  // node's native FormData rejects non-form-element arguments;
  // the shim must pass that through rather than mask it
  assert.throws(() => new FormData('garbage'))
})
