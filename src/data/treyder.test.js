import assert from 'node:assert/strict'
import test from 'node:test'
import { inflateSync } from 'node:zlib'
import { read } from 'xlsx'
import { treyderFile, treyderRows } from './treyder.js'
import { budgetPdfRows, buildBudgetPdf } from './budgetPdf.js'

const room = { included: true, mode: 'shared', width: '2', length: '3', height: '2.5' }
const tenorFleta = {
  client: 'Cliente de prueba', rate: '6', lines: [
    { ...room, label: 'Habitación', width: '2', length: '4.7', height: '2.4', wallDeduction: '1.68' },
    { ...room, label: 'Salón', width: '4', length: '4.08', height: '2.6', wallDeduction: '0.516' },
  ],
}

test('Tenor Fleta: ambos formatos sobreviven a la escritura BIFF8 con tipos y filas correctos', async () => {
  for (const [format, expected] of Object.entries({
    simplificado: [[1, 'Habitación - Paredes\nTecho', 1, 239.28], [1, 'Salón - Paredes\nTecho', 1, 346.92]],
    detallado: [[1, 'Habitación - Paredes y techo', 39.88, 6], [1, 'Salón - Paredes y techo', 57.82, 6]],
  })) {
    const result = await treyderFile(tenorFleta, format, new Date('2026-12-03T19:00:00Z'))
    assert.equal(result.total, 58620)
    assert.equal(result.firstRow, 2)
    assert.equal(result.lastRow, 3)
    assert.match(result.filename, new RegExp(`^Cliente de prueba_2026-12-03.*_${format}\\.xls$`))
    assert.deepEqual([...new Uint8Array(result.bytes).slice(0, 8)], [208, 207, 17, 224, 161, 177, 26, 225])
    const workbook = read(result.bytes)
    assert.deepEqual(workbook.SheetNames, ['Hoja1'])
    const sheet = workbook.Sheets.Hoja1
    assert.deepEqual(Object.keys(sheet).filter((key) => /^[A-Z]/.test(key)).sort(),
      ['A2', 'A3', 'B2', 'B3', 'C2', 'C3', 'D2', 'D3'])
    for (const [index, row] of expected.entries()) {
      for (const [column, value] of row.entries()) {
        const cell = sheet[`ABCD`[column] + (index + 2)]
        assert.equal(cell.v, value)
        assert.equal(cell.t, column === 1 ? 's' : 'n')
        assert.equal(cell.f, undefined)
      }
    }
  }
})

test('desglosa precios diferentes, horas y un importe directo, y excluye estancias desmarcadas', () => {
  const budget = { rate: '6', lines: [
    { ...room, label: 'Sala', mode: 'separate', wallRate: '8', addHours: true, hours: '2', hourlyRate: '15',
      workDescriptions: { walls: 'Pintura plástica' } },
    { ...room, label: 'Fachada', geometry: 'vertical', mode: 'direct', directAmount: '45,90' },
    { ...room, label: 'Excluida', included: false },
  ] }
  assert.deepEqual(treyderRows(budget, 'detallado').rows, [
    [1, 'Sala - Pintura plástica', 25, 8], [1, 'Sala - Techo', 6, 6],
    [1, 'Sala - Horas de trabajo', 2, 15], [1, 'Fachada - Importe directo', 1, 45.9],
  ])
  for (const format of ['simplificado', 'detallado']) assert.equal(treyderRows(budget, format).total, 31190)
  budget.lines[0].wallRate = '6'
  assert.deepEqual(treyderRows(budget, 'detallado').rows[0], [1, 'Sala - Pintura plástica y Techo', 31, 6])
})

test('detecta diferencias por redondeo de partidas sin ajustar precios o cantidades', () => {
  const budget = { rate: '0.001', lines: [{ ...room, label: 'Sala', mode: 'separate', wallRate: '0.0002' }] }
  assert.equal(treyderRows(budget, 'simplificado').total, 1)
  assert.throws(() => treyderRows(budget, 'detallado'), /redondeo/)
})

test('el importe directo conserva el total y aparece en los tres PDF de presupuesto y albarán', () => {
  const direct = { ...room, label: 'Remate', mode: 'direct', directAmount: '45,90',
    addHours: true, hours: '3', hourlyRate: '20', workDescriptions: { direct: 'Remate de pintura' } }
  const budget = { ...tenorFleta, lines: [...tenorFleta.lines, direct] }
  const original = structuredClone(budget)
  const legacy = budgetPdfRows(tenorFleta)
  const mixed = budgetPdfRows(budget)
  assert.deepEqual(mixed.rooms.slice(0, 2), legacy.rooms)
  assert.equal(legacy.total, 58620)
  assert.equal(mixed.total, 63210)
  assert.deepEqual(mixed.rooms[2].items.map(({ quantity, rate, description }) =>
    [quantity, rate, description]), [[1, 45.9, 'Remate de pintura']])
  for (const type of ['budget', 'deliveryNote']) {
    for (const format of ['simple', 'detailed', 'grouped']) {
      const pdf = buildBudgetPdf(budget, new Date('2026-12-03'), format, undefined, type).output()
      assert.match(pdf, /^%PDF-/)
      const start = pdf.indexOf('\nstream\n') + '\nstream\n'.length
      const content = inflateSync(Buffer.from(pdf.slice(start, pdf.indexOf('\nendstream', start)), 'latin1')).toString('latin1')
      assert.match(content, /Remate de pintura/)
      assert.match(content, /632,10/)
    }
  }
  assert.deepEqual(budget, original)
})
