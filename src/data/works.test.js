import test from 'node:test'
import assert from 'node:assert/strict'
import { STORAGE_KEY, createRoom, createWork, readWorks, roomLabel, upsertWork, writeWorks } from './works.js'

function memoryStorage() {
  const values = new Map()
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

test('guarda y recupera obras con estancias y fotografías', () => {
  const storage = memoryStorage()
  const work = createWork()
  work.client = 'Cliente de prueba'
  const room = createRoom('Salón')
  room.photos = [{ id: 'foto-1', name: 'salon.jpg', dataUrl: 'data:image/jpeg;base64,AA==' }]
  work.rooms.push(room)
  writeWorks([work], storage)
  assert.equal(readWorks(storage)[0].rooms[0].photos[0].name, 'salon.jpg')
  assert.ok(storage.getItem(STORAGE_KEY))
})

test('actualiza una obra sin duplicarla', () => {
  const work = { ...createWork(), client: 'Antes' }
  const result = upsertWork([work], { ...work, client: 'Después' })
  assert.equal(result.length, 1)
  assert.equal(result[0].client, 'Después')
})

test('recupera salón, dos habitaciones y cocina con sus datos tras guardar por separado', () => {
  const storage = memoryStorage()
  let work = { ...createWork(), client: 'Obra de prueba' }
  const expected = ['Salón', 'Habitación', 'Habitación', 'Cocina'].map((type, index) => ({
    ...createRoom(type),
    width: String(index + 2.15),
    length: String(index + 3.25),
    height: String(index + 2.45),
    hours: String(index + 1),
    photos: [{
      id: `foto-${index}`,
      name: `estancia-${index}.png`,
      dataUrl: `data:image/png;base64,${Buffer.from([index]).toString('base64')}`,
    }],
  }))
  for (const room of expected) {
    const saved = upsertWork(readWorks(storage), work, room)
    writeWorks(saved, storage)
    work = saved[0]
  }
  const recovered = readWorks(storage)
  assert.equal(recovered.length, 1)
  assert.deepEqual(recovered[0].rooms, expected)
  assert.equal(roomLabel(recovered[0].rooms[2], recovered[0].rooms), 'Habitación 2')
})

test('numera estancias repetidas y deja limpia una estancia única', () => {
  const first = createRoom('Baño')
  const second = createRoom('Baño')
  assert.equal(roomLabel(first, [first]), 'Baño')
  assert.equal(roomLabel(second, [first, second]), 'Baño 2')
})

test('tolera almacenamiento local dañado', () => {
  const storage = { getItem: () => '{mal', setItem: () => {} }
  assert.deepEqual(readWorks(storage), [])
})
