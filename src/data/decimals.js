export const MEASUREMENT_FIELDS = ['width', 'length', 'height', 'hours']

export function normalizeDecimal(input) {
  const value = String(input ?? '').trim()
  if (value === '') return ''
  if (!/^(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(value)) return null
  const parsed = Number(value.replace(',', '.'))
  return Number.isFinite(parsed) ? String(parsed) : null
}

export function normalizeRoom(room) {
  const normalized = { ...room }
  for (const field of MEASUREMENT_FIELDS) {
    normalized[field] = normalizeDecimal(room[field])
    if (normalized[field] === null) throw new Error('Revisa las medidas y las horas. Introduce números positivos o cero, con coma o punto decimal.')
  }
  return normalized
}
