import { budgetPdfRows } from './budgetPdf.js'
import { RECEIVED, receivedSummary, receivedValue } from './received.js'

export const TREYDER_FORMATS = {
  simplificado: 'Simplificado por estancia',
  detallado: 'Detallado por mediciones',
}

export function treyderRows(budget, format) {
  if (budget.kind === RECEIVED) {
    const { cents: total, ready } = receivedSummary(budget)
    if (!ready) throw new Error('Revisa las partidas incluidas antes de exportar.')
    const rows = budget.lines.filter(({ included }) => included).flatMap((line) => {
      const { cents, quantity, price, items } = receivedValue(line)
      const concept = line.concept.trim()
      if (format === 'simplificado') return [[1, concept, 1, cents / 100]]
      return items ? items.map((item) => [1, `${concept} - ${item.name}`, item.quantity, item.price])
        : [[1, concept, quantity, price]]
    })
    return { rows, total, firstRow: 2, lastRow: rows.length + 1 }
  }
  const { rooms, total } = budgetPdfRows(budget)
  const rows = rooms.flatMap(({ label, description, items, cents }) => {
    const room = label || 'Estancia'
    if (format === 'simplificado') {
      return [[1, [room, description].filter(Boolean).join(' - '), 1, cents / 100]]
    }
    const walls = items.find(({ key }) => key === 'walls')
    const ceiling = items.find(({ key }) => key === 'ceiling')
    const parts = walls && ceiling && walls.rate === ceiling.rate
      ? [{
          description: walls.description === 'Paredes' && ceiling.description === 'Techo'
            ? 'Paredes y techo'
            : [...new Set([walls.description, ceiling.description])].join(' y '),
          quantity: walls.quantity + ceiling.quantity,
          rate: walls.rate,
        }, ...items.filter(({ key }) => key !== 'walls' && key !== 'ceiling')]
      : items
    // Drop binary floating-point noise without rounding to the displayed measurement precision.
    return parts.map((part) => [1, `${room} - ${part.description}`, Number(part.quantity.toPrecision(15)), part.rate])
  })
  const importedCents = rows.reduce((sum, [, , quantity, rate]) =>
    sum + Math.round(quantity * rate * 100 + 1e-7), 0)
  if (!rows.length) throw new Error('No hay partidas incluidas para exportar.')
  if (importedCents !== total) {
    throw new Error('El redondeo por partida del detallado no coincide con el presupuesto. Usa el formato simplificado para conservar el importe exacto.')
  }
  return { rows, total, firstRow: 2, lastRow: rows.length + 1 }
}

export async function treyderFile(budget, format, date = new Date()) {
  const result = treyderRows(budget, format)
  if (result.lastRow > 65536) throw new Error('El presupuesto supera el límite de filas del formato .xls.')
  const { utils, write } = await import('xlsx')
  const sheet = utils.aoa_to_sheet([[], ...result.rows])
  sheet['!ref'] = `A1:D${result.lastRow}`
  const book = utils.book_new()
  utils.book_append_sheet(book, sheet, 'Hoja1')
  const client = String(budget.client ?? '').replace(/[<>:"/\\|?*\p{Cc}]/gu, '-').trim().slice(0, 100) || 'Cliente'
  const timestamp = date.toISOString().replaceAll(':', '-').replace('.', '-')
  return {
    ...result,
    filename: `${client}_${timestamp}_Treyder_${format}.xls`,
    bytes: write(book, { type: 'array', bookType: 'biff8' }),
  }
}

export async function exportTreyder(budget, format) {
  const result = await treyderFile(budget, format)
  const url = URL.createObjectURL(new Blob([result.bytes], { type: 'application/vnd.ms-excel' }))
  const link = document.createElement('a')
  link.href = url
  link.download = result.filename
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return result
}
