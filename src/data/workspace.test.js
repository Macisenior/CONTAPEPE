import 'fake-indexeddb/auto'
import test from 'node:test'
import assert from 'node:assert/strict'
import { openLocalStore } from './cloudWorks.js'
import { validateBackup } from './useWorkspace.js'

const dataUrl = 'data:image/jpeg;base64,/9j/2Q=='
const work = {
  id: 'obra', client: 'Prueba', address: '', updatedAt: '2026-11-28',
  rooms: [{ id: 'salon', type: 'Salón', width: '2.85', photos: [
    { id: '1760000000-0.0123', name: 'original.jpg', dataUrl },
  ] }],
}

test('un borrador con fotos sobrevive al reabrir y pasa a la cola al guardar', async () => {
  const initial = openLocalStore('recovery-test')
  await initial.put('draft:new', { work })
  const reopened = openLocalStore('recovery-test')
  assert.deepEqual(await reopened.get('draft:new'), { work })
  await reopened.commit(() => ({ remote: [], queue: [{ id: work.id, work, token: 'new' }] }), 'draft:new')
  const afterSave = openLocalStore('recovery-test')
  assert.equal(await afterSave.get('draft:new'), undefined)
  assert.deepEqual((await afterSave.get('workspace')).queue[0].work, work)
  assert.equal(await openLocalStore('another-user').get('workspace'), undefined)
})

test('la importación acepta identificadores de fotos de la fase anterior', () => {
  assert.deepEqual(validateBackup([work]), [work])
  assert.throws(() => validateBackup([{ ...work, rooms: null }]), /formato válido/)
})

test('dos escrituras en IndexedDB conservan ambas operaciones y un fallo no borra el borrador', async () => {
  const first = openLocalStore('concurrent-test')
  const second = openLocalStore('concurrent-test')
  const append = (item) => (saved) => [...(saved ?? []), item]
  await Promise.all([first.commit(append('uno')), second.commit(append('dos'))])
  assert.deepEqual(new Set(await first.get('workspace')), new Set(['uno', 'dos']))
  await first.put('draft:new', { work })
  await assert.rejects(first.commit(() => { throw new Error('fallo') }, 'draft:new'), /fallo/)
  assert.deepEqual(await first.get('draft:new'), { work })
})
