import test from 'node:test'
import assert from 'node:assert/strict'
import { budgetPdfRows, buildBudgetPdf, documentType } from './budgetPdf.js'

test('los tres formatos conservan los céntimos y agrupan por descripción, unidad y tarifa', () => {
  const line = { included: true, label: 'Estancia', type: 'Fachada', width: '1', height: '1',
    mode: 'shared', workDescriptions: { walls: 'Pintura\nDos manos', hours: 'Pintura\nDos manos' } }
  const budget = { client: 'Ejemplo', rate: '2,335', lines: [
    line, { ...line, addHours: true, hours: '1', hourlyRate: '2,335' },
    { ...line, wallRate: '3' }, { ...line, workDescriptions: { walls: 'Otro tratamiento' } },
    { ...line, included: false, wallRate: '99' },
  ] }
  const { rooms, groups, total } = budgetPdfRows(budget)
  assert.equal(rooms.length, 4)
  assert.equal(groups.length, 4)
  assert.equal(groups[0].quantity, 2)
  assert.equal(groups[0].description, 'Pintura\nDos manos')
  assert.equal(groups.reduce((sum, item) => sum + item.cents, 0), total)
  assert.equal(rooms.flatMap((room) => room.items).reduce((sum, item) => sum + item.cents, 0), total)
  for (const format of ['simple', 'detailed', 'grouped']) {
    assert.match(buildBudgetPdf(budget, new Date(), format).output(), /^%PDF-/)
  }
})

test('genera un PDF A4 paginado sin cambiar el borrador', () => {
  const line = { included: true, label: 'Fachada', type: 'Fachada', width: '25', height: '10', mode: 'shared' }
  const budget = { client: 'Cliente ficticio', address: 'Dirección de prueba', rate: '10',
    lines: Array.from({ length: 40 }, () => ({ ...line })) }
  const original = structuredClone(budget)
  const pdf = buildBudgetPdf(budget, new Date('2026-11-29T12:00:00Z'))
  assert.ok(pdf.getNumberOfPages() > 1)
  assert.equal(Math.round(pdf.internal.pageSize.getWidth()), 210)
  assert.equal(Math.round(pdf.internal.pageSize.getHeight()), 297)
  assert.match(pdf.output(), /^%PDF-/)
  assert.deepEqual(budget, original)
})

test('genera presupuesto y albarán en los tres formatos sin alterar cálculos ni datos', () => {
  const budget = { client: 'Cliente ficticio', address: 'Obra de prueba', rate: '12,50', lines: [{
    included: true, label: 'Salón', type: 'Habitación', width: '4', length: '3', height: '2,5',
    mode: 'shared', addHours: true, hours: '2', hourlyRate: '20', description: 'Pintura completa',
  }] }
  const original = structuredClone(budget)
  const expectedRows = budgetPdfRows(budget)
  for (const type of ['budget', 'deliveryNote']) {
    for (const format of ['simple', 'detailed', 'grouped']) {
      const pdf = buildBudgetPdf(budget, new Date('2026-11-30T12:00:00Z'), format, undefined, type)
      assert.match(pdf.output(), /^%PDF-/)
      assert.ok(pdf.output().includes(`/Title (${documentType(type).pdfTitle})`))
      assert.deepEqual(budgetPdfRows(budget), expectedRows)
      assert.deepEqual(budget, original)
    }
  }
  assert.equal(documentType('budget').filename, 'presupuesto-hiz.pdf')
  assert.equal(documentType('deliveryNote').filename, 'albaran-venta-hiz.pdf')
  assert.equal(documentType('unknown'), documentType('budget'))
})
