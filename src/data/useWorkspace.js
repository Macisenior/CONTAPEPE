import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createId, STORAGE_KEY } from './works.js'
import { downloadWorks, openLocalStore, uploadWork } from './cloudWorks.js'

const EMPTY_WORKSPACE = { remote: [], queue: [], lastId: null }

export function useWorkspace(namespace, uid, entity = 'works') {
  const workspaceKey = entity === 'works' ? 'workspace' : entity
  const store = useMemo(() => openLocalStore(namespace, workspaceKey), [namespace, workspaceKey])
  const [state, setState] = useState(null)
  const [status, setStatus] = useState('Abriendo almacenamiento local…')
  const current = useRef(null)
  const writes = useRef(Promise.resolve())

  const change = useCallback((transform, draftKey) => {
    const task = writes.current.then(async () => {
      const next = await store.commit((value) => transform(value ?? EMPTY_WORKSPACE), draftKey)
      current.current = next
      setState(next)
    })
    writes.current = task.catch(() => {})
    return task
  }, [store])

  useEffect(() => {
    store.get(workspaceKey).then((saved) => {
      const initial = saved ?? EMPTY_WORKSPACE
      current.current = initial
      setState(initial)
      setStatus(uid ? 'Comprobando sincronización…' : 'Modo local')
    }).catch(() => setStatus('No se pudo leer el almacenamiento local. No se habilitará la edición.'))
  }, [store, uid, workspaceKey])

  const sync = useCallback(async () => {
    if (!uid || !current.current) return
    if (!navigator.onLine) { setStatus('Sin conexión · cambios guardados en este dispositivo'); return }
    setStatus('Sincronizando…')
    try {
      const latest = (await store.get(workspaceKey)) ?? EMPTY_WORKSPACE
      current.current = latest
      const pending = latest.queue
      const conflicts = new Set()
      for (const operation of pending) {
        if (conflicts.has(operation.id)) continue
        try {
          await uploadWork(uid, operation, entity)
        } catch (error) {
          if (error.code !== 'contapepe/conflict') throw error
          conflicts.add(operation.id)
          continue
        }
        const preview = operation.work
          ? { ...operation.work, revision: operation.token }
          : { id: operation.id, deleted: true, revision: operation.token }
        await change((value) => ({
          ...value,
          remote: [...value.remote.filter(({ id }) => id !== operation.id), preview],
          queue: value.queue.filter(({ token }) => token !== operation.token),
        }))
      }
      const remote = await downloadWorks(uid, current.current.remote, entity)
      await change((value) => ({ ...value, remote }))
      setStatus(conflicts.size ? 'Conflicto entre dispositivos · cambios locales conservados'
        : current.current.queue.length ? 'Cambios pendientes de sincronizar' : 'Sincronizado')
    } catch (error) {
      setStatus(`Sin sincronizar · ${error.message}`)
    }
  }, [uid, change, store, entity, workspaceKey])

  const syncing = useRef(false)
  const retry = useCallback(async () => {
    if (syncing.current) return
    syncing.current = true
    try {
      if (uid && navigator.locks) {
        const lockName = entity === 'works' ? `contapepe-sync-${namespace}` : `contapepe-sync-${namespace}-${entity}`
        await navigator.locks.request(lockName, { ifAvailable: true }, (lock) => lock && sync())
      } else {
        await sync()
      }
    } finally { syncing.current = false }
  }, [sync, uid, namespace, entity])

  useEffect(() => {
    if (!state || !uid) return
    retry()
    window.addEventListener('online', retry)
    const offline = () => setStatus('Sin conexión · los cambios se guardan en este dispositivo')
    window.addEventListener('offline', offline)
    const timer = setInterval(() => { if (current.current.queue.length) retry() }, 30000)
    const refresh = () => { if (document.visibilityState === 'visible') retry() }
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('online', retry)
      window.removeEventListener('offline', offline)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [Boolean(state), uid, retry])

  const works = new Map((state?.remote ?? []).map((work) => [work.id, work]))
  for (const op of state?.queue ?? []) works.set(op.id, op.work ?? { id: op.id, deleted: true })
  const items = [...works.values()].filter((work) => !work.deleted)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))

  async function commit(changes, draftKey) {
    const operations = changes.map(({ id, work, base }) => {
      const token = createId()
      return { id, work: work && { ...work, revision: token }, base: base ?? work?.revision ?? null, token }
    })
    await change((value) => {
      if (entity === 'budgets') {
        for (const operation of operations) {
          const existing = value.queue.findLast((item) => item.id === operation.id)?.work ??
            value.remote.find((item) => item.id === operation.id)
          if ((existing?.revision ?? null) !== operation.base || (existing && !existing.revision)) {
            throw Object.assign(new Error('El presupuesto cambió.'), { code: 'contapepe/conflict' })
          }
        }
      }
      if (!uid) {
        const local = new Map(value.remote.map((work) => [work.id, work]))
        for (const { id, work } of entity === 'budgets' ? operations : changes) work ? local.set(id, work) : local.delete(id)
        return { ...value, remote: [...local.values()], lastId: changes.at(-1)?.work?.id ?? value.lastId }
      }
      const queue = [...value.queue, ...operations]
      return { ...value, queue, lastId: changes.at(-1)?.work?.id ?? value.lastId }
    }, draftKey)
    retry()
    return uid || entity === 'budgets' ? operations.at(-1)?.work : changes.at(-1)?.work
  }

  async function importWorks(records) {
    const occupied = new Set([...works.keys()])
    const additions = records.filter((work) => {
      if (occupied.has(work.id)) return false
      occupied.add(work.id)
      return true
    })
    await commit(additions.map((work) => ({ id: work.id, work })))
    return additions.length
  }

  return { store, ready: Boolean(state), items, status, pending: state?.queue.length ?? 0,
    lastId: state?.lastId, commit, importWorks, retry }
}

export function readLegacy() {
  const raw = localStorage.getItem(STORAGE_KEY)
  return raw === null ? [] : validateBackup(JSON.parse(raw))
}

export function validateBackup(records) {
  const validId = (id) => typeof id === 'string' && /^[\w-]{1,100}$/.test(id)
  const validPhoto = (photo) => photo && (validId(photo.id) || /^\d+-0\.\d+$/.test(photo.id)) &&
    typeof photo.name === 'string' &&
    /^data:image\/[\w.+-]+;base64,/i.test(photo.dataUrl ?? '') &&
    !/^data:image\/svg/i.test(photo.dataUrl)
  if (!Array.isArray(records) || !records.every((work) => work && validId(work.id) &&
    typeof work.client === 'string' && typeof work.updatedAt === 'string' &&
    Array.isArray(work.rooms) && work.rooms.every((room) => room && validId(room.id) &&
      typeof room.type === 'string' && Array.isArray(room.photos) && room.photos.every(validPhoto)))) {
    throw new Error('El archivo de obras no tiene un formato válido.')
  }
  return records.map((work) => {
    const { revision, ...portable } = work
    return { ...portable, rooms: work.rooms.map((room) => ({
      ...room, photos: room.photos.map(({ path, ...photo }) => photo),
    })) }
  })
}
