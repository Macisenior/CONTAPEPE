import assert from 'node:assert/strict'
import test from 'node:test'
import 'fake-indexeddb/auto'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { jsPDF } from 'jspdf'
import { read } from 'xlsx'
import { inflateSync } from 'node:zlib'
import { openLocalStore } from './cloudWorks.js'
import { extractReceivedPdf } from './receivedPdf.js'
import { changeReceivedMode, newMeasurement, newReceivedBudget, newReceivedLine, portableReceived,
  receivedSummary, receivedValue } from './received.js'
import { budgetPdfRows, buildBudgetPdf } from './budgetPdf.js'
import { treyderFile } from './treyder.js'

function fixture({ missing = false, mismatch = false, ambiguous = false } = {}) {
  const pdf = new jsPDF()
  function row(y, ...cells) { for (const [x, text] of cells) pdf.text(text, x, y) }
  row(12, [12, 'VIVIENDA UNIFAMILIAR DE PRUEBA'])
  row(22, [12, 'CÓDIGO'], [42, 'DESCRIPCIÓN'], [123, 'PARCIALES'], [169, 'CANTIDAD'])
  row(32, [42, 'CAPÍTULO 17 PINTURAS'])
  row(42, [12, '17.01'], [42, 'm2 Pintura plástica'])
  row(52, [42, 'Descripción completa de pintura.'])
  row(57, [42, 'Solo dimensión'], [97, '450,00'])
  row(62, [42, 'P.08.01'], [128, '648,12'])
  row(72, [42, 'Deducir: alicatados'], [128, '-54,97'])
  if (!missing) row(82, [174, mismatch ? '590,00' : '593,15'])
  if (ambiguous) row(86, [174, '90,00'])
  row(92, [12, '17.02'], [42, 'm2 Esmalte satinado'])
  row(102, [42, 'Descripción completa de esmalte.'])
  row(112, [42, 'P.10.02'], [128, '23,58'])
  row(122, [174, '23,58'])
  return new Uint8Array(pdf.output('arraybuffer'))
}

async function extract(bytes) {
  const task = getDocument({ data: bytes.slice(), standardFontDataUrl: 'node_modules/pdfjs-dist/standard_fonts/' })
  try { return await extractReceivedPdf(await task.promise) }
  finally { await task.destroy() }
}

test('flujo recibido: extrae un PDF, edita y valora, guarda y recupera original, PDF y XLS', async () => {
  const bytes = fixture()
  const parsed = await extract(bytes)
  assert.equal(parsed.client, '')
  assert.equal(parsed.address, 'VIVIENDA UNIFAMILIAR DE PRUEBA')
  assert.deepEqual(parsed.lines.map(({ code, quantity, unit, review }) => [code, quantity, unit, review]),
    [['17.01', '593,15', 'm²', false], ['17.02', '23,58', 'm²', false]])
  assert.match(parsed.lines[0].source.text, /-54,97/)
  const budget = { ...newReceivedBudget(), ...parsed, client: 'Constructora ficticia',
    pdf: { name: 'mediciones.pdf', dataUrl: 'data:application/pdf;base64,' + Buffer.from(bytes).toString('base64') } }
  assert.equal(receivedSummary(budget).ready, false)
  budget.lines[0] = { ...budget.lines[0], price: '6', description: 'Descripción de pintura revisada.' }
  budget.lines[1].price = '10'
  budget.lines.push(newReceivedLine({ concept: 'Repaso', quantity: '2', unit: 'h', price: '12', included: false }))
  assert.deepEqual(receivedSummary(budget), { ready: true, cents: 379470 })
  const store = openLocalStore('received-test', 'budgets')
  await store.commit(() => ({ remote: [{ ...budget, revision: 'local-revision' }], queue: [] }))
  const [saved] = (await openLocalStore('received-test', 'budgets').get('budgets')).remote
  assert.deepEqual(portableReceived([saved]), [budget])
  assert.equal(budgetPdfRows(saved).total, 379470)
  assert.equal(budgetPdfRows(saved).rooms[0].description, 'Descripción de pintura revisada.')
  for (const format of ['simple', 'detailed']) for (const type of ['budget', 'deliveryNote']) {
    assert.match(buildBudgetPdf(saved, new Date(), format, undefined, type).output(), /^%PDF-/)
  }
  for (const [format, expected] of [['simplificado', [1, 3558.9]], ['detallado', [593.15, 6]]]) {
    const result = await treyderFile(saved, format)
    const sheet = read(result.bytes).Sheets.Hoja1
    assert.equal(sheet.A1, undefined)
    assert.equal(sheet.A2.v, 1)
    assert.equal(sheet.B2.v, 'Pintura plástica')
    assert.deepEqual([sheet.C2.v, sheet.D2.v], expected)
    assert.equal(sheet.A4, undefined)
    assert.equal(result.total, 379470)
  }
})

test('marca cantidades sin total, contradictorias o ambiguas para revisión', async () => {
  for (const flags of [{ missing: true }, { mismatch: true }, { ambiguous: true }]) {
    const { lines } = await extract(fixture(flags))
    assert.equal(lines[0].review, true)
    assert.equal(lines[0].quantity, flags.mismatch ? '590,00' : '')
    if (flags.mismatch) assert.equal(lines[0].source.partialMismatch, true)
    assert.equal(lines[1].review, false)
  }
  const blank = new jsPDF()
  assert.deepEqual((await extract(new Uint8Array(blank.output('arraybuffer')))).lines, [])
})

test('desglose opcional: usa PARCIALES, conserva deducciones y combina modos en PDF y Treyder', async () => {
  const parsed = await extract(fixture())
  let [paint, enamel] = parsed.lines
  assert.deepEqual(paint.measurements.map(({ name, quantity }) => [name, quantity]),
    [['P.08.01', '648,12'], ['Deducir: alicatados', '-54,97']])
  paint.price = '6'
  enamel.price = '10'
  assert.equal(receivedValue(paint).cents, 355890)
  paint = changeReceivedMode(paint, 'individual')
  assert.deepEqual(paint.measurements.map(({ price }) => price), ['6', '6'])
  assert.equal(receivedValue(paint).cents, 355890)
  paint.measurements[0].price = '7'
  paint.measurements.push(newMeasurement({ name: 'Repaso', quantity: '2', unit: 'm²', price: '12', included: false }))
  assert.equal(receivedValue(changeReceivedMode(paint, 'complete')).cents, 355890)
  paint = changeReceivedMode(changeReceivedMode(paint, 'complete'), 'individual')
  assert.deepEqual(paint.measurements.map(({ price }) => price), ['7', '6', '12'])
  const draft = { ...newReceivedBudget(), ...parsed, client: 'Cliente ficticio', lines: [paint, enamel] }
  assert.deepEqual(portableReceived([draft]), [draft])
  assert.deepEqual(receivedSummary(draft), { ready: true, cents: 444282 })
  const docs = budgetPdfRows(draft)
  assert.deepEqual(docs.rooms[0].items.map(({ quantity, rate }) => [quantity, rate]), [[648.12, 7], [-54.97, 6]])
  assert.equal(docs.rooms[1].items.length, 1)
  assert.equal(docs.total, 444282)
  for (const [format, rows] of Object.entries({ simplificado: [[1, 4207.02], [1, 235.8]],
    detallado: [[648.12, 7], [-54.97, 6], [23.58, 10]] })) {
    const file = await treyderFile(draft, format)
    const sheet = read(file.bytes).Sheets.Hoja1
    assert.deepEqual(rows.map((_, i) => [sheet['C' + (i + 2)].v, sheet['D' + (i + 2)].v]), rows)
    assert.ok(rows.every((_, i) => sheet['A' + (i + 2)].v === 1))
    assert.equal(file.total, docs.total)
  }
  const pdfText = (budget) => {
    const pdf = buildBudgetPdf(budget, new Date()).output()
    return inflateSync(Buffer.from(pdf.split('\nstream\n')[1].split('\nendstream')[0], 'latin1')).toString('latin1')
  }
  assert.match(pdfText(draft), /\(Partida\)/)
  assert.match(pdfText({ client: 'Cliente', lines: [] }), /\(Estancia\)/)
})

test('permite guardar y valorar una partida introducida a mano sin PDF', () => {
  const budget = { ...newReceivedBudget(), client: 'Cliente', address: 'Obra',
    lines: [newReceivedLine({ concept: 'Repaso', description: 'Repasar molduras.', unit: 'h', quantity: '2,5', price: '20' })] }
  assert.deepEqual(receivedSummary(budget), { ready: true, cents: 5000 })
  assert.deepEqual(portableReceived([budget]), [budget])
})
