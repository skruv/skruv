import '../utils/minidom.js'

import assert from 'node:assert'
import test from 'node:test'

import { elementFactory, render } from '../skruv.js'

const { div, input, select, option } = elementFactory

const findAll = (root, name) => {
  const out = []
  for (const c of root.childNodes) {
    if (c.nodeName === name) { out.push(c) }
    out.push(...findAll(c, name))
  }
  return out
}
const $$ = n => findAll(document.documentElement, n)

test('checked/selected/value: omit-then-re-add with the same value restores the attribute', () => {
  let step = 1
  const makeTree = () => (step === 2 ? div(
    input({ id: 'cb', type: 'checkbox' }),
    input({ id: 'tx', type: 'text' }),
    select({ id: 'sel' }, option({ value: '1' }), option({ value: '2' }))
  ) : div(
    input({ id: 'cb', type: 'checkbox', checked: 'true' }),
    input({ id: 'tx', type: 'text', value: 'x' }),
    select({ id: 'sel' }, option({ value: '1', selected: 'true' }), option({ value: '2' }))
  ))
  render(makeTree())
  let cb = $$('input')[0]
  let tx = $$('input')[1]
  let opt1 = $$('option')[0]
  assert.strictEqual(cb.getAttribute('checked'), 'true')
  assert.strictEqual(tx.getAttribute('value'), 'x')
  assert.strictEqual(opt1.getAttribute('selected'), 'true')
  // omit all three (minidom's getAttribute returns undefined for missing attributes)
  step = 2
  render(makeTree())
  assert.strictEqual(cb.getAttribute('checked'), undefined)
  assert.strictEqual(tx.getAttribute('value'), undefined)
  assert.strictEqual(opt1.getAttribute('selected'), undefined)
  // re-add the same values
  step = 3
  render(makeTree())
  assert.strictEqual(cb, $$('input')[0])
  assert.strictEqual(cb.getAttribute('checked'), 'true')
  assert.strictEqual(tx.getAttribute('value'), 'x')
  assert.strictEqual(opt1.getAttribute('selected'), 'true')
})
