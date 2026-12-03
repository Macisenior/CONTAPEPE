import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore'
import { deleteObject, getBytes, ref, uploadBytes } from 'firebase/storage'
import { cleanRetiredPhotos, downloadWorks, uploadWork, writeWorkRevision } from '../src/data/cloudWorks.js'

const firestoreRules = await readFile('firestore.rules', 'utf8')
const storageRules = await readFile('storage.rules', 'utf8')
const approvedUid = (rules) => rules.match(/\buid == '([\w-]+)'/)?.[1]
const uid = approvedUid(firestoreRules)
assert.ok(uid && uid !== 'REEMPLAZAR_UID_AUTORIZADO')
const template = await readFile('firestore.rules.example', 'utf8')
assert.equal(firestoreRules.trim().replace(/\r\n/g, '\n'),
  template.trim().replace(/\r\n/g, '\n').replaceAll('REEMPLAZAR_UID_AUTORIZADO', uid))
assert.equal(approvedUid(storageRules), uid)
const candidateStorageRules = (await readFile('storage.rules.example', 'utf8'))
  .replaceAll('REEMPLAZAR_UID_AUTORIZADO', uid)
const env = await initializeTestEnvironment({
  projectId: 'demo-contapepe',
  firestore: { rules: firestoreRules },
  storage: { rules: candidateStorageRules },
})

try {
  const owner = env.authenticatedContext(uid)
  const foreign = env.authenticatedContext('other-test')
  const anon = env.unauthenticatedContext()
  const receivedPdf = (context, ownerId = uid) =>
    ref(context.storage(), `users/${ownerId}/received-pdfs/received-test/revision.pdf`)
  const pdfData = new TextEncoder().encode('%PDF-1.7')
  const pdfType = { contentType: 'application/pdf' }
  await assertSucceeds(uploadBytes(receivedPdf(owner), pdfData, pdfType))
  assert.deepEqual(new Uint8Array(await getBytes(receivedPdf(owner))), pdfData)
  await assertFails(uploadBytes(receivedPdf(owner), pdfData, { contentType: 'text/plain' }))
  await assertFails(uploadBytes(receivedPdf(owner), new Uint8Array(10 * 1024 * 1024 + 1), pdfType))
  await assertFails(uploadBytes(receivedPdf(owner, 'other-test'), pdfData, pdfType))
  for (const context of [foreign, anon]) {
    await assertFails(getBytes(receivedPdf(context)))
    await assertFails(uploadBytes(receivedPdf(context), pdfData, pdfType))
  }
  for (const entity of ['works', 'budgets']) {
    const records = (context, ownerId = uid) => collection(context.firestore(), 'users', ownerId, entity)
    const item = (context, ownerId = uid) => doc(records(context, ownerId), 'permissions-test')
    await assertSucceeds(setDoc(item(owner), { revision: 'first', client: 'Cliente ficticio' }))
    await assertSucceeds(setDoc(item(owner), { revision: 'second', client: 'Cliente ficticio' }))
    assert.equal((await getDoc(item(owner))).data().revision, 'second')
    assert.equal((await getDocs(records(owner))).size, 1)
    await assertFails(deleteDoc(item(owner)))
    await assertFails(setDoc(item(owner, 'other-test'), {}))
    await assertFails(setDoc(item(foreign, 'other-test'), {}))
    for (const context of [foreign, anon]) {
      await assertFails(getDoc(item(context)))
      await assertFails(getDocs(records(context)))
      await assertFails(setDoc(item(context), {}))
      await assertFails(setDoc(doc(records(context), 'new'), {}))
    }
  }
  const receivedId = 'received-sync-test'
  const pdfUrl = 'data:application/pdf;base64,' + Buffer.from(pdfData).toString('base64')
  const received = { id: receivedId, workId: receivedId, kind: 'received', client: 'Prueba',
    address: 'Obra de prueba', updatedAt: new Date().toISOString(),
    lines: [{ code: '17.01', mode: 'individual', measurements: [{ quantity: '-54,97', price: '6' }] }],
    pdf: { name: 'prueba.pdf', dataUrl: pdfUrl } }
  const firstDevice = { database: owner.firestore(), bucket: owner.storage() }
  const second = env.authenticatedContext(uid, { testDevice: 'second' })
  const secondDevice = { database: second.firestore(), bucket: second.storage(),
    readPdf: async (path) => 'data:application/pdf;base64,' +
      Buffer.from(await getBytes(ref(second.storage(), path))).toString('base64') }
  const firstSave = await uploadWork(uid, { id: receivedId, work: received, base: null, token: 'revision-a' }, 'budgets', firstDevice)
  assert.equal(firstSave.pdf.dataUrl, undefined)
  const recovered = (await downloadWorks(uid, [], 'budgets', secondDevice)).find(({ id }) => id === receivedId)
  assert.equal(recovered.pdf.dataUrl, pdfUrl)
  assert.deepEqual(recovered.lines, received.lines)
  await uploadWork(uid, { id: receivedId, work: { ...recovered, client: 'Editado' },
    base: 'revision-a', token: 'revision-b' }, 'budgets', secondDevice)
  const edited = (await downloadWorks(uid, [], 'budgets', { ...firstDevice, readPdf: secondDevice.readPdf }))
    .find(({ id }) => id === receivedId)
  assert.equal(edited.client, 'Editado')
  assert.equal(edited.pdf.path, firstSave.pdf.path)
  assert.equal(edited.pdf.dataUrl, pdfUrl)
  await assert.rejects(uploadWork(uid, { id: receivedId, work: received, base: 'revision-a', token: 'stale' },
    'budgets', firstDevice), { code: 'contapepe/conflict' })

  const work = (context, ownerId = uid) => doc(context.firestore(), 'users', ownerId, 'works', 'obra')
  const photo = (context, ownerId = uid) => ref(context.storage(), `users/${ownerId}/works/obra/salon/foto/full.jpg`)
  const data = new Uint8Array([255, 216, 255, 217])
  const jpeg = { contentType: 'image/jpeg' }
  await assertSucceeds(setDoc(work(owner), { client: 'Prueba', rooms: [{ id: 'salon', width: '2.85' }] }))
  await assertSucceeds(uploadBytes(photo(owner), data, jpeg))
  assert.equal((await getDoc(work(owner))).data().rooms[0].width, '2.85')
  assert.deepEqual(new Uint8Array(await getBytes(photo(owner))), data)
  for (const context of [foreign, anon]) {
    await assertFails(getDoc(work(context)))
    await assertFails(setDoc(work(context), { client: 'Intruso' }))
    await assertFails(getBytes(photo(context)))
    await assertFails(uploadBytes(photo(context), data, jpeg))
    await assertFails(deleteObject(photo(context)))
  }
  await assertFails(setDoc(work(foreign, 'other-test'), {}))
  await assertFails(uploadBytes(photo(foreign, 'other-test'), data, jpeg))
  await assertFails(uploadBytes(photo(owner), data, { contentType: 'text/plain' }))
  const database = owner.firestore()
  const reference = doc(database, 'users', uid, 'works', 'obra')
  const updated = { client: 'Prueba', revision: 'rev-a', rooms: [] }
  await writeWorkRevision(database, reference, updated, null)
  await writeWorkRevision(database, reference, updated, null)
  await assert.rejects(writeWorkRevision(database, reference, { revision: 'rev-b' }, null),
    { code: 'contapepe/conflict' })
  assert.equal((await getDoc(reference)).data().revision, 'rev-a')
  const path = `users/${uid}/works/obra/salon/foto`
  const retained = `users/${uid}/works/obra/salon/otra`
  const bucket = owner.storage()
  const file = (path, variant) => ref(bucket, `${path}/${variant}.jpg`)
  const variants = ['full', 'thumb']
  for (const variant of variants) {
    await uploadBytes(file(path, variant), data, jpeg)
    await uploadBytes(file(retained, variant), data, jpeg)
  }
  const withPhotos = (revision, paths) => ({ revision, rooms: [{ photos: paths.map((path) => ({ path })) }] })
  await writeWorkRevision(database, reference, withPhotos('rev-c', [path, retained]), 'rev-a')
  await writeWorkRevision(database, reference, withPhotos('rev-d', [retained]), 'rev-c')
  const pending = (await getDoc(reference)).data()
  assert.deepEqual(pending.retiredPhotos, [path])
  // Simula que solo una variante se borró antes de una interrupción.
  await deleteObject(file(path, 'full'))
  await cleanRetiredPhotos(database, reference, pending, (name) => deleteObject(ref(bucket, name)))
  await cleanRetiredPhotos(database, reference, pending, (name) => deleteObject(ref(bucket, name)))
  assert.deepEqual((await getDoc(reference)).data().retiredPhotos, [])
  for (const variant of variants) {
    await assert.rejects(getBytes(file(path, variant)), { code: 'storage/object-not-found' })
    await assertSucceeds(getBytes(file(retained, variant)))
  }
  console.log('Firestore y Storage: UID autorizado, UID ajeno y visitante sin sesión comprobados.')
} finally {
  await env.cleanup()
}
