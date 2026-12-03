import { normalizeDecimal } from './decimals.js'
import { roomLabel } from './works.js'

export const budgetId = (workId) => `work-${workId}`

export function budgetChoices(items, workId) {
  const drafts = items.filter((item) => item.workId === workId)
  const active = drafts.find((item) => item.id === budgetId(workId))
  return active ? { choices: [active], archived: drafts.filter((item) => item !== active) }
    : { choices: drafts, archived: [] }
}

export const MODES = {
  shared: 'Paredes y techo · mismo precio',
  separate: 'Paredes y techo · precios separados',
  walls: 'Solo paredes',
  ceiling: 'Solo techo',
  hours: 'Solo horas de trabajo',
  direct: 'Importe directo',
}

export const GEOMETRIES = {
  room: 'Habitación completa',
  vertical: 'Fachada o pared individual',
  ceiling: 'Techo',
}

export function lineGeometry(line) {
  return line.geometry ?? (line.type === 'Fachada' ? 'vertical' : 'room')
}

export function lineMode(line) {
  if (line.mode === 'hours' || line.mode === 'direct') return line.mode
  const geometry = lineGeometry(line)
  if (geometry === 'vertical') return 'walls'
  if (geometry === 'ceiling') return 'ceiling'
  return line.mode
}

export function createBudget(work) {
  return {
    id: budgetId(work.id), workId: work.id, client: work.client, address: work.address ?? '',
    rate: '6', updatedAt: new Date().toISOString(),
    lines: work.rooms.map((room) => ({
      id: room.id, label: roomLabel(room, work.rooms), type: room.type,
      width: room.width ?? '', length: room.length ?? '', height: room.height ?? '',
      hours: room.hours ?? '', included: true, mode: 'shared', addHours: false,
      wallDeduction: '', ceilingDeduction: '', rate: '', wallRate: '', ceilingRate: '', hourlyRate: '',
    })),
  }
}

export function valueLine(line, generalRate, includeItems = false) {
  const parse = (value) => {
    const normalized = normalizeDecimal(value)
    return normalized ? Number(normalized) : null
  }
  const width = parse(line.width)
  const length = parse(line.length)
  const height = parse(line.height)
  const footprint = width !== null && length !== null
  const geometry = lineGeometry(line)
  const mode = lineMode(line)
  if (mode === 'direct') {
    const amount = parse(line.directAmount)
    const cents = Math.round((amount ?? 0) * 100 + 1e-7)
    return {
      walls: null, ceiling: null, area: 0, hours: 0, cents,
      errors: amount === null ? ['Indica el importe directo.'] : [],
      ...(includeItems && { items: [
        { key: 'direct', label: 'Importe directo', quantity: 1, unit: 'ud', rate: cents / 100, amount: cents / 100 },
      ] }),
    }
  }
  const ceiling = geometry !== 'vertical' && footprint ? width * length : null
  const walls = geometry === 'vertical'
    ? (width !== null && height !== null ? width * height : null)
    : (geometry === 'room' && footprint && height !== null ? 2 * (width + length) * height : null)
  const hasWalls = ['shared', 'separate', 'walls'].includes(mode)
  const hasCeiling = ['shared', 'separate', 'ceiling'].includes(mode)
  const withHours = mode === 'hours' || line.addHours
  const errors = []
  function valueSurface(active, gross, deduction, rate, label) {
    if (!active) return { area: 0, amount: 0 }
    if (gross === null) errors.push(`Faltan medidas para ${label}.`)
    if (gross !== null && deduction > gross) errors.push(`El descuento supera la superficie de ${label}.`)
    const area = Math.max(0, (gross ?? 0) - deduction)
    return { area, amount: area * rate, rate }
  }
  const sharedRate = parse(line.rate) ?? parse(generalRate) ?? 0
  const wall = valueSurface(hasWalls, walls, parse(line.wallDeduction) ?? 0,
    mode === 'shared' ? sharedRate : parse(line.wallRate) ?? sharedRate,
    geometry === 'vertical' ? 'la superficie vertical' : 'paredes')
  const top = valueSurface(hasCeiling, ceiling, parse(line.ceilingDeduction) ?? 0,
    mode === 'shared' ? sharedRate : parse(line.ceilingRate) ?? sharedRate, 'techo')
  const hours = withHours ? parse(line.hours) ?? 0 : 0
  const hourlyRate = parse(line.hourlyRate)
  if (hours > 0 && hourlyRate === null) errors.push('Falta el precio por hora.')
  const cents = Math.round((wall.amount + top.amount + hours * (hourlyRate ?? 0)) * 100 + 1e-7)
  const result = { walls, ceiling, area: wall.area + top.area, hours, cents, errors }
  if (includeItems) {
    result.items = [
      ...(hasWalls ? [{ key: 'walls', label: geometry === 'vertical' ? 'Superficie vertical' : 'Paredes', quantity: wall.area, unit: 'm²', rate: wall.rate, amount: wall.amount }] : []),
      ...(hasCeiling ? [{ key: 'ceiling', label: 'Techo', quantity: top.area, unit: 'm²', rate: top.rate, amount: top.amount }] : []),
      ...(hours > 0 ? [{ key: 'hours', label: 'Horas de trabajo', quantity: hours, unit: 'h', rate: hourlyRate ?? 0, amount: hours * (hourlyRate ?? 0) }] : []),
    ]
  }
  return result
}
