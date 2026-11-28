export const STORAGE_KEY = 'contapepe.works.v1'

export const ROOM_TYPES = [
  'Habitación',
  'Salón',
  'Cocina',
  'Baño',
  'Pasillo',
  'Escalera',
  'Garaje',
  'Fachada',
  'Otros',
]

export function createId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export function createWork() {
  const now = new Date().toISOString()
  return { id: createId(), client: '', address: '', rooms: [], createdAt: now, updatedAt: now }
}

export function createRoom(type = ROOM_TYPES[0]) {
  return {
    id: createId(),
    type,
    width: '',
    length: '',
    height: '',
    hours: '',
    photos: [],
  }
}

export function readWorks(storage = globalThis.localStorage) {
  try {
    const value = JSON.parse(storage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(value) ? value : []
  } catch {
    return []
  }
}

export function writeWorks(works, storage = globalThis.localStorage) {
  storage.setItem(STORAGE_KEY, JSON.stringify(works))
}

export function upsertWork(works, work, nextRoom) {
  const rooms = nextRoom ? [...work.rooms, nextRoom] : work.rooms
  const saved = { ...work, rooms, updatedAt: new Date().toISOString() }
  const index = works.findIndex((item) => item.id === saved.id)
  if (index === -1) return [saved, ...works]
  return works.map((item) => (item.id === saved.id ? saved : item))
}

export function roomLabel(room, rooms) {
  if (room.name?.trim()) return room.name.trim()
  const sameType = rooms.filter((item) => item.type === room.type)
  if (sameType.length < 2) return room.type
  return `${room.type} ${sameType.findIndex((item) => item.id === room.id) + 1}`
}
