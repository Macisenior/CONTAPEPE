import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizeDecimal, normalizeRoom } from './decimals.js'

test('acepta coma, punto, cero y las dimensiones omitidas', () => {
  assert.deepEqual(normalizeRoom({ width: '', length: '2,85', height: '0', hours: '.5' }),
    { width: '', length: '2.85', height: '0', hours: '0.5' })
})

test('rechaza signos negativos, números no finitos y formatos ambiguos', () => {
  for (const invalid of ['-2', 'Infinity', '1e3', '3,2.4', 'abc', '9'.repeat(400)]) {
    assert.equal(normalizeDecimal(invalid), null)
  }
})
