import { newMeasurement, newReceivedLine } from './received.js'

const fold = (text) => text.normalize('NFD').replace(/\p{Mn}/gu, '').toUpperCase()
const decimal = /^-?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d+)?$/
const numeric = (text) => Number(text.replaceAll('.', '').replace(',', '.'))

function positionedRows(items) {
  const rows = []
  for (const item of items.filter((item) => item.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
    const [, , , , x, y] = item.transform
    if (!rows.length || rows.at(-1).y - y > 2.5) rows.push({ y, cells: [] })
    rows.at(-1).cells.push({ x, width: item.width ?? 0, text: item.str.trim() })
  }
  return rows.map(({ cells }) => cells.sort((a, b) => a.x - b.x))
}

export async function extractReceivedPdf(document) {
  const lines = []
  let chapter = '', address = '', client = '', current = null, columns = null
  function finish() {
    if (!current) return
    const { totals, partials, prose, text, page, ...fields } = current
    const total = totals.length === 1 ? totals[0] : ''
    const sum = partials.reduce((sum, item) => sum + numeric(item.quantity), 0)
    const partialMismatch = Boolean(total && partials.length && Math.abs(numeric(total) - sum) > 0.005)
    lines.push(newReceivedLine({
      ...fields, description: prose.join(' '),
      quantity: total.replaceAll('.', ''),
      review: !total || partialMismatch || !fields.unit || !fields.concept,
      measurements: partials.map(({ name, quantity }) => newMeasurement({
        name, quantity: quantity.replaceAll('.', ''), unit: fields.unit,
      })),
      source: { page, text: text.join('\n'), ...(total && { originalTotal: total }),
        ...(partials.length && { extractedSum: String(Number(sum.toFixed(8))).replace('.', ',') }),
        ...(partialMismatch && { partialMismatch }) },
    }))
    current = null
  }
  for (let page = 1; page <= document.numPages; page++) {
    const { items } = await (await document.getPage(page)).getTextContent()
    for (const cells of positionedRows(items)) {
      const text = cells.map((cell) => cell.text).join(' ')
      const normalized = fold(text)
      const codeHeader = cells.find((cell) => fold(cell.text) === 'CODIGO')
      const quantityHeader = cells.find((cell) => /^(CANTIDAD|MEDICION TOTAL)$/.test(fold(cell.text)))
      if (codeHeader && quantityHeader) {
        const partialHeader = cells.find((cell) => /\bPARCIALES?\b/.test(fold(cell.text)))
        const offset = partialHeader ? fold(partialHeader.text).search(/\bPARCIALES?\b/) : 0
        columns = { code: codeHeader.x, quantity: quantityHeader.x,
          partial: partialHeader ? partialHeader.x + partialHeader.width * offset / partialHeader.text.length : null }
        continue
      }
      if (!address && /^(VIVIENDA|OBRA\s*:|PROYECTO\s*:)/.test(normalized)) address = text.replace(/^(obra|proyecto)\s*:\s*/i, '')
      if (!client && /^CLIENTE\s*:/.test(normalized)) client = text.replace(/^cliente\s*:\s*/i, '')
      if (/^CAP[IÍ]TULO\s+/i.test(text)) {
        finish()
        chapter = text
        continue
      }
      if (!columns || /^PAGINA\b|^\d{1,2} DE \w+ DE \d{4}/.test(normalized)) continue
      const [first, ...rest] = cells
      if (Math.abs(first.x - columns.code) <= 12 && /^\d{1,4}(?:[.-]\d{1,5})+$/.test(first.text) && rest.length) {
        finish()
        const title = rest.map((cell) => cell.text).join(' ')
        const unit = title.match(/^(m[2²3³l]?|ud(?:s|\.)?|h|kg|l)\s+/i)
        const symbol = { m2: 'm²', m3: 'm³' }
        const rawUnit = unit?.[1].toLowerCase() ?? ''
        current = { code: first.text, chapter, concept: title.slice(unit?.[0].length ?? 0),
          unit: symbol[rawUnit] ?? rawUnit, totals: [], partials: [], prose: [], text: [text], page }
        continue
      }
      if (!current) continue
      // Only a number in the explicit total column is a candidate for import.
      const total = cells.find((cell) => cell.x >= columns.quantity - 8 && decimal.test(cell.text))
      const candidates = columns.partial === null ? [] : cells.filter((cell) =>
        cell.x + cell.width >= columns.partial && cell.x < columns.quantity - 8 && decimal.test(cell.text))
      if (total) current.totals.push(total.text)
      if (candidates.length === 1) {
        const name = cells.filter((cell) => cell.x < candidates[0].x && !decimal.test(cell.text))
          .map((cell) => cell.text).join(' ')
        current.partials.push({ name, quantity: candidates[0].text })
      } else if (!total && !cells.some((cell) => decimal.test(cell.text)) &&
          !current.partials.length && !current.totals.length) current.prose.push(text)
      current.text.push(text)
    }
  }
  finish()
  return { client, address, lines }
}
