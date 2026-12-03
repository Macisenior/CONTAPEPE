import { normalizeDecimal } from './decimals.js'
import { createId } from './works.js'

export const RECEIVED = 'received'
export const INDIVIDUAL = 'individual'
export const MAX_PDF_BYTES = 10 * 1024 * 1024
export const newReceivedLine = (fields = {}) => ({
  id: createId(), code: '', chapter: '', concept: '', description: '', unit: '', quantity: '',
  price: '', included: true, review: false, ...fields,
})

export function newReceivedBudget() {
  const id = 'received-' + createId()
  return { id, workId: id, kind: RECEIVED, client: '', address: '', lines: [], updatedAt: new Date().toISOString() }
}

export function receivedValue(line) {
  if (line.mode === INDIVIDUAL) {
    const items = (line.measurements ?? []).filter(({ included }) => included).map((measurement) => ({
      ...measurementValue(measurement), name: measurement.name.trim(), unit: measurement.unit.trim(),
    }))
    const cents = items.reduce((sum, item) => sum + item.cents, 0)
    return { valid: Boolean(line.concept.trim() && items.length && Number.isSafeInteger(cents) && items.every(({ valid }) => valid)), cents, items }
  }
  const quantity = normalizeDecimal(line.quantity)
  const price = normalizeDecimal(line.price)
  const cents = Math.round(Number(quantity) * Number(price) * 100 + 1e-7)
  const valid = Boolean(quantity && price && Number.isSafeInteger(cents) && line.concept.trim() && line.unit.trim())
  return { valid, cents: valid ? cents : 0, quantity: Number(quantity), price: Number(price) }
}

export function newMeasurement(fields = {}) {
  return { id: createId(), name: '', quantity: '', unit: '', price: '', included: true, ...fields }
}

export function measurementValue(measurement) {
  const raw = measurement.quantity.trim()
  const negative = raw.startsWith('-')
  const quantity = normalizeDecimal(negative ? raw.slice(1) : raw)
  const price = normalizeDecimal(measurement.price)
  const cents = (negative ? -1 : 1) * Math.round(Number(quantity) * Number(price) * 100 + 1e-7)
  const valid = Boolean(quantity && price && Number.isSafeInteger(cents) && measurement.name.trim() && measurement.unit.trim())
  return { valid, cents: valid ? cents : 0, quantity: (negative ? -1 : 1) * Number(quantity), price: Number(price) }
}

export function changeReceivedMode(line, mode) {
  return { ...line, mode, ...(mode === INDIVIDUAL && !line.individualStarted && {
    individualStarted: true,
    measurements: (line.measurements ?? []).map((item) => ({ ...item, price: line.price })),
  }) }
}

export function receivedSummary(budget) {
  const included = budget.lines.filter((line) => line.included)
  const cents = included.reduce((sum, line) => sum + receivedValue(line).cents, 0)
  return { cents, ready: Boolean(budget.client.trim() && budget.address.trim() && included.length &&
    Number.isSafeInteger(cents) && included.every((line) => receivedValue(line).valid && !line.review)) }
}

export function portableReceived(records) {
  if (!Array.isArray(records)) throw new Error('La copia de mediciones recibidas no es válida.')
  const isText = (value) => typeof value === 'string'
  const isId = (value) => isText(value) && /^[\w-]{1,100}$/.test(value)
  const validMeasurements = (items) => items === undefined || (Array.isArray(items) &&
    items.every((item) => item && isId(item.id) && typeof item.included === 'boolean' &&
      ['name', 'quantity', 'unit', 'price'].every((key) => isText(item[key]))) &&
    new Set(items.map(({ id }) => id)).size === items.length)
  return records.map((record) => {
    if (!record || record.kind !== RECEIVED || !isId(record.id) || !record.id.startsWith('received-') ||
      record.workId !== record.id || !isText(record.client) || !isText(record.address) ||
      !isText(record.updatedAt) || !Array.isArray(record.lines) ||
      !record.lines.every((line) => line && isId(line.id) && typeof line.included === 'boolean' &&
        typeof line.review === 'boolean' && validMeasurements(line.measurements) &&
        [undefined, 'complete', INDIVIDUAL].includes(line.mode) &&
        ['code', 'chapter', 'concept', 'description', 'unit', 'quantity', 'price']
          .every((key) => isText(line[key]))) ||
      new Set(record.lines.map(({ id }) => id)).size !== record.lines.length) {
      throw new Error('Hay un presupuesto de mediciones recibidas con formato incorrecto.')
    }
    const { id, workId, kind, client, address, updatedAt, lines, pdf } = record
    const portable = { id, workId, kind, client, address, updatedAt, lines: lines.map(({
      id, code, chapter, concept, description, unit, quantity, price, included, review, source, mode, individualStarted, measurements,
    }) => ({ id, code, chapter, concept, description, unit, quantity, price, included, review,
      ...(mode && { mode }), ...(individualStarted === true && { individualStarted }),
      ...(measurements && { measurements: measurements.map(({ id, name, quantity, unit, price, included }) =>
        ({ id, name, quantity, unit, price, included })) }),
      ...(source && Number.isSafeInteger(source.page) && isText(source.text)
        ? { source: { page: source.page, text: source.text,
          ...(isText(source.originalTotal) && { originalTotal: source.originalTotal }),
          ...(isText(source.extractedSum) && { extractedSum: source.extractedSum }),
          ...(source.partialMismatch === true && { partialMismatch: true }) } } : {}) })) }
    if (pdf) {
      if (!isText(pdf.name) || !/^data:application\/pdf;base64,JVBERi0[A-Za-z0-9+/]*={0,2}$/.test(pdf.dataUrl) ||
          pdf.dataUrl.length > Math.ceil(MAX_PDF_BYTES / 3) * 4 + 28) {
        throw new Error('Falta el PDF original o su tamaño supera los 10 MB.')
      }
      portable.pdf = { name: pdf.name, dataUrl: pdf.dataUrl }
    }
    return portable
  })
}
