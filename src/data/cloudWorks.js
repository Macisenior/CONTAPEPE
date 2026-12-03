import { collection, doc, getDocFromServer, getDocsFromServer, runTransaction } from 'firebase/firestore'
import { deleteObject, getBlob, ref, uploadBytes } from 'firebase/storage'
import { openDB } from 'idb'
import { db, storage } from './firebase.js'
import { asDataUrl, resizePhoto } from './photos.js'
import { RECEIVED } from './received.js'

export function openLocalStore(namespace, workspaceKey = 'workspace') {
  const database = openDB('contapepe-v2', 1, {
    upgrade(instance) { instance.createObjectStore('local') },
  })
  return {
    async get(key) { return (await database).get('local', [namespace, key]) },
    async put(key, value) { return (await database).put('local', value, [namespace, key]) },
    async commit(transform, draftKey) {
      const transaction = (await database).transaction('local', 'readwrite')
      const key = [namespace, workspaceKey]
      const value = transform(await transaction.store.get(key))
      await transaction.store.put(value, key)
      if (draftKey) await transaction.store.delete([namespace, draftKey])
      await transaction.done
      return value
    },
  }
}

export async function uploadWork(uid, operation, entity = 'works', { database = db, bucket = storage } = {}) {
  const { id, work, base, token } = operation
  const reference = doc(database, 'users', uid, entity, id)
  const previous = (await getDocFromServer(reference)).data()
  if (previous?.revision === token) return previous
  checkRevision(previous, base)
  if (entity === 'budgets') {
    let remoteWork = work
    if (work?.kind === RECEIVED && work.pdf) {
      const path = previous?.pdf?.path ?? `users/${uid}/received-pdfs/${id}/${token}.pdf`
      if (!previous?.pdf?.path) {
        const original = await (await fetch(work.pdf.dataUrl)).blob()
        await uploadBytes(ref(bucket, path), original, { contentType: 'application/pdf' })
      }
      remoteWork = { ...work, pdf: { path, name: work.pdf.name } }
    }
    return runTransaction(database, async (transaction) => {
      const latest = (await transaction.get(reference)).data()
      if (latest?.revision === token) return latest
      checkRevision(latest, base)
      const result = { ...remoteWork, revision: token }
      transaction.set(reference, result)
      return result
    })
  }
  const rooms = []
  for (const room of work?.rooms ?? []) {
    const photos = []
    for (const photo of room.photos) {
      const existing = previous?.rooms?.find(({ id }) => id === room.id)?.photos
        .find(({ id }) => id === photo.id)
      if (existing?.path) {
        photos.push({ id: photo.id, name: photo.name, path: existing.path })
        continue
      }
      const path = `users/${uid}/works/${id}/${room.id}/${photo.id}--${token}`
      const original = await (await fetch(photo.dataUrl)).blob()
      const full = await resizePhoto(original, 1600, .82)
      const thumb = await resizePhoto(full, 360, .72)
      await uploadBytes(ref(storage, `${path}/full.jpg`), full, { contentType: 'image/jpeg' })
      await uploadBytes(ref(storage, `${path}/thumb.jpg`), thumb, { contentType: 'image/jpeg' })
      photos.push({ id: photo.id, name: photo.name, path })
    }
    rooms.push({ ...room, photos })
  }
  const result = work ? { ...work, rooms, revision: token } : { id, deleted: true, revision: token }
  await writeWorkRevision(db, reference, result, base)
  return result
}

function checkRevision(previous, base) {
  if ((previous?.revision ?? null) !== base) {
    const error = new Error('La obra cambió en otro dispositivo. Conserva una copia de tus cambios antes de resolver el conflicto.')
    error.code = 'contapepe/conflict'
    throw error
  }
}

export async function writeWorkRevision(database, reference, result, base) {
  await runTransaction(database, async (transaction) => {
    const previous = (await transaction.get(reference)).data()
    if (previous?.revision === result.revision) return
    checkRevision(previous, base)
    transaction.set(reference, { ...result, retiredPhotos: retiredPhotoPaths(previous, result) })
  })
}

function photoPaths(work) {
  return new Set((work?.rooms ?? []).flatMap((room) => room.photos ?? [])
    .map((photo) => photo.path).filter(Boolean))
}

export function retiredPhotoPaths(previous, next) {
  const active = photoPaths(next)
  const candidates = new Set([...(previous?.retiredPhotos ?? []), ...photoPaths(previous)])
  return [...candidates].filter((path) => !active.has(path))
}

export async function cleanRetiredPhotos(database, reference, work, removeFile) {
  const active = photoPaths(work)
  const prefix = reference.path + '/'
  const completed = []
  for (const path of work.retiredPhotos ?? []) {
    if (typeof path !== 'string' || !path.startsWith(prefix) || active.has(path)) continue
    const segments = path.slice(prefix.length).split('/')
    if (segments.length !== 2 || !segments.every((segment) => /^[\w.-]+$/.test(segment) && segment !== '.' && segment !== '..')) continue
    for (const variant of ['full.jpg', 'thumb.jpg']) {
      try {
        await removeFile(`${path}/${variant}`)
      } catch (error) {
        if (error.code !== 'storage/object-not-found') throw error
      }
    }
    completed.push(path)
  }
  if (!completed.length) return
  await runTransaction(database, async (transaction) => {
    const latest = (await transaction.get(reference)).data()
    if (!latest) return
    transaction.update(reference, {
      retiredPhotos: (latest.retiredPhotos ?? []).filter((path) => !completed.includes(path)),
    })
  })
}

export async function downloadWorks(uid, known = [], entity = 'works', {
  database = db, bucket = storage, readPdf = async (path) => asDataUrl(await getBlob(ref(bucket, path))),
} = {}) {
  const snapshot = await getDocsFromServer(collection(database, 'users', uid, entity))
  if (entity === 'budgets') return Promise.all(snapshot.docs.map(async (document) => {
    const budget = document.data()
    if (budget.kind !== RECEIVED || !budget.pdf?.path) return budget
    const path = budget.pdf.path
    const prefix = `users/${uid}/received-pdfs/${budget.id}/`
    if (!path.startsWith(prefix) || !/^[\w-]+\.pdf$/.test(path.slice(prefix.length))) return budget
    const cached = known.find(({ id, revision }) => id === budget.id && revision === budget.revision)
    try {
      const dataUrl = cached?.pdf?.dataUrl ?? await readPdf(path)
      return { ...budget, pdf: { ...budget.pdf, dataUrl } }
    } catch {
      return budget
    }
  }))
  return Promise.all(snapshot.docs.map(async (document) => {
    const work = document.data()
    if (work.retiredPhotos?.length) {
      await cleanRetiredPhotos(db, document.ref, work, (path) => deleteObject(ref(storage, path)))
    }
    delete work.retiredPhotos
    const cached = known.find((item) => item.id === work.id && item.revision === work.revision)
    if (cached || work.deleted) return cached || work
    const rooms = await Promise.all(work.rooms.map(async (room) => ({
      ...room,
      photos: await Promise.all(room.photos.map(async (photo) => ({
        ...photo,
        dataUrl: await asDataUrl(await getBlob(ref(storage, `${photo.path}/full.jpg`))),
        thumbnail: await asDataUrl(await getBlob(ref(storage, `${photo.path}/thumb.jpg`))),
      }))),
    })))
    return { ...work, rooms }
  }))
}
