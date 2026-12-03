import { jsPDF } from 'jspdf'
import { valueLine } from './budgets.js'
import { INDIVIDUAL, RECEIVED, receivedValue } from './received.js'

const green = '#173a2d'
const muted = '#53635a'
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' })
const quantities = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 4 })
const clean = (value) => String(value ?? '').replace(/\r\n?/g, '\n').replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, ' ').trim()

export const DOCUMENT_TYPES = {
  budget: { title: 'Presupuesto', pdfTitle: 'Presupuesto HIZ', filename: 'presupuesto-hiz.pdf' },
  deliveryNote: { title: 'Albarán de venta', pdfTitle: 'Albarán de venta HIZ', filename: 'albaran-venta-hiz.pdf' },
}

export const documentType = (type) => DOCUMENT_TYPES[type] ?? DOCUMENT_TYPES.budget

export function budgetPdfRows(budget) {
  if (budget.kind === RECEIVED) {
    const rooms = budget.lines.filter(({ included }) => included).map((line) => {
      const { cents, quantity, price: rate, items } = receivedValue(line)
      const label = [clean(line.code), clean(line.concept)].filter(Boolean).join(' - ')
      const description = clean(line.description) || clean(line.concept)
      return { label, description, cents,
        ...(line.mode === INDIVIDUAL && { intro: clean(line.description) }),
        items: items ? items.map((item) => ({
          description: clean(item.name), quantity: item.quantity, unit: item.unit, rate: item.price, cents: item.cents,
        })) : [{ description, quantity, unit: line.unit, rate, cents }] }
    })
    return { rooms, groups: rooms.flatMap(({ items }) => items), total: rooms.reduce((sum, row) => sum + row.cents, 0) }
  }
  const grouped = new Map()
  const rooms = budget.lines.filter(({ included }) => included).map((line) => {
    const valuation = valueLine(line, budget.rate, true)
    let running = 0
    let rounded = 0
    const items = valuation.items.map((item) => {
      const description = clean(line.workDescriptions?.[item.key]) || item.label
      running += item.amount
      const next = Math.round(running * 100 + 1e-7)
      const entry = { ...item, description, cents: next - rounded }
      rounded = next
      const key = JSON.stringify([description, item.unit, item.rate])
      const previous = grouped.get(key)
      if (previous) {
        previous.quantity += entry.quantity
        previous.cents += entry.cents
      } else grouped.set(key, { ...entry })
      return entry
    })
    return {
      label: clean(line.label), cents: valuation.cents, items,
      description: clean(line.description) || [...new Set(items.map(({ description }) => description))].join('\n'),
    }
  })
  return { rooms, groups: [...grouped.values()], total: rooms.reduce((sum, row) => sum + row.cents, 0) }
}

export function buildBudgetPdf(budget, date = new Date(), format = 'simple', logo, type = 'budget') {
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true })
  const document = documentType(type)
  pdf.setProperties({ title: document.pdfTitle, author: 'HIZ' })
  const { rooms, groups, total } = budgetPdfRows(budget)
  const simple = format === 'simple'
  const issued = new Intl.DateTimeFormat('es-ES', { dateStyle: 'long', timeZone: 'Europe/Madrid' }).format(date)
  let y
  function text(value, x, top, { size = 10, bold = false, color = green, align = 'left' } = {}) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal')
    pdf.setFontSize(size)
    pdf.setTextColor(color)
    pdf.text(value, x, top, { align })
  }
  function header() {
    pdf.setFillColor(green)
    pdf.rect(0, 0, 210, 25, 'F')
    if (logo) {
      const { width, height } = pdf.getImageProperties(logo)
      const scale = 18 / Math.max(width, height)
      pdf.addImage(logo, 'PNG', 16, (25 - height * scale) / 2, width * scale, height * scale, 'hiz')
    }
    text(document.title, 194, 11, { size: 17, bold: true, color: '#ffffff', align: 'right' })
    text(issued, 194, 18, { size: 9, color: '#ffffff', align: 'right' })
    y = 35
  }
  function columns() {
    pdf.setFillColor('#edf3ed')
    pdf.rect(16, y - 5, 178, 9, 'F')
    if (simple) {
      text(budget.kind === RECEIVED ? 'Partida' : 'Estancia', 19, y, { bold: true })
      text('Descripción del trabajo', 55, y, { bold: true })
    } else {
      text('Descripción del trabajo', 19, y, { bold: true })
      text('Cantidad', 125, y, { bold: true, align: 'right' })
      text('Precio unitario', 158, y, { bold: true, align: 'right' })
    }
    text('Importe', 191, y, { bold: true, align: 'right' })
    y += 9
  }
  function newTablePage() {
    pdf.addPage()
    header()
    columns()
  }
  function wrap(value, width, bold = false) {
    pdf.setFont('helvetica', bold ? 'bold' : 'normal')
    pdf.setFontSize(10)
    return pdf.splitTextToSize(value, width)
  }
  function row(description, cents, { label, quantity, rate } = {}) {
    const names = label ? wrap(label, 32, true) : []
    const descriptions = wrap(description, simple ? 98 : 81)
    const count = Math.max(1, names.length, descriptions.length)
    if (y + Math.min(count, 52) * 4.2 > 267) newTablePage()
    for (let i = 0; i < count; i++) {
      if (y > 266) newTablePage()
      if (names[i]) text(names[i], 19, y, { bold: true })
      if (descriptions[i]) text(descriptions[i], simple ? 55 : 19, y, { color: muted })
      if (i === 0) {
        if (quantity) text(quantity, 125, y, { align: 'right' })
        if (rate !== undefined) text(euros.format(rate), 158, y, { align: 'right' })
        text(euros.format(cents / 100), 191, y, { bold: simple, align: 'right' })
      }
      y += 4.2
    }
    y += 2
  }
  header()
  text('CLIENTE Y OBRA', 16, y, { bold: true, size: 9 })
  y += 7
  for (const value of [clean(budget.client), clean(budget.address)]) {
    if (!value) continue
    pdf.setFont('helvetica', 'normal')
    pdf.setFontSize(11)
    for (const part of pdf.splitTextToSize(value, 178)) {
      if (y > 260) { pdf.addPage(); header() }
      text(part, 16, y, { size: 11 })
      y += 5
    }
  }
  y += 6
  if (y > 246) { pdf.addPage(); header() }
  columns()
  const writeItem = (item) => row(item.description, item.cents, {
    quantity: `${quantities.format(item.quantity)} ${item.unit}`, rate: item.rate,
  })
  if (simple) {
    for (const room of rooms) row(room.description, room.cents, { label: room.label })
  } else if (format === 'grouped') {
    groups.forEach(writeItem)
  } else {
    for (const room of rooms) {
      const heading = wrap(room.label, 172, true)
      const block = heading.length * 4.2 + 10 + room.items.reduce((height, item) =>
        height + wrap(item.description, 81).length * 4.2 + 2, 0)
      if (y + Math.min(block, 220) > 267) newTablePage()
      for (const part of heading) {
        if (y > 262) newTablePage()
        text(part, 19, y, { bold: true })
        y += 4.2
      }
      if (room.intro) {
        for (const part of wrap(room.intro, 172)) {
          if (y > 262) newTablePage()
          text(part, 19, y)
          y += 4.2
        }
      }
      room.items.forEach(writeItem)
      if (y > 264) newTablePage()
      text('Subtotal', 158, y, { size: 9, align: 'right' })
      text(euros.format(room.cents / 100), 191, y, { bold: true, align: 'right' })
      y += 7
    }
  }
  if (y > 255) { pdf.addPage(); header() }
  pdf.setFillColor(green)
  pdf.roundedRect(16, y - 4, 178, 16, 2, 2, 'F')
  text('Total sin IVA', 20, y + 6, { bold: true, color: '#ffffff' })
  text(euros.format(total / 100), 190, y + 6, { size: 16, bold: true, color: '#ffffff', align: 'right' })
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    text(`${page} / ${pages}`, 194, 284, { color: muted, size: 8, align: 'right' })
  }
  return pdf
}
