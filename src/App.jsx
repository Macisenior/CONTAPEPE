import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import Budgets from './Budgets.jsx'
import Received from './Received.jsx'
import { newReceivedBudget, portableReceived, RECEIVED } from './data/received.js'
import { createId, createRoom, createWork, roomLabel, ROOM_TYPES } from './data/works.js'

import { normalizeRoom } from './data/decimals.js'
import { readLegacy, useWorkspace, validateBackup } from './data/useWorkspace.js'
import { asDataUrl, resizePhoto } from './data/photos.js'

const SECTIONS = [
  { id: 'measurements', title: 'Mediciones', description: 'Registra medidas, horas y fotografías por estancia.', icon: 'ruler', active: true },
  { id: 'budgets', title: 'Presupuestos', description: 'Valora las mediciones de tus obras y guarda borradores.', icon: 'document', active: true },
  { id: 'projects', title: 'Obras y clientes', description: 'Centraliza tus obras y datos de clientes.', icon: 'building', active: true },
  { id: 'settings', title: 'Configuración', description: 'Gestiona tus copias de seguridad e importa obras.', icon: 'settings', active: true },
]

function Icon({ name, size = 24 }) {
  const paths = {
    ruler: <><path d="M4 19 19 4l3 3L7 22H4v-3Z"/><path d="m14 9 3 3M10 13l2 2M6 17l3 3"/></>,
    document: <><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v5h5M9 12h7M9 16h7"/></>,
    building: <><path d="M4 21V7l8-4v18M12 9h8v12M8 9v1M8 14v1M16 13v1M16 17v1M2 21h20"/></>,
    transfer: <><path d="M5 7h14M15 3l4 4-4 4M19 17H5M9 13l-4 4 4 4"/></>,
    settings: <><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></>,
    arrow: <path d="m9 18 6-6-6-6"/>,
    back: <path d="m15 18-6-6 6-6"/>,
    plus: <path d="M12 5v14M5 12h14"/>,
    camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3"/></>,
    trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 14h8l1-14M10 11v6M14 11v6"/></>,
    edit: <><path d="m4 20 4-.8L19 8l-3-3L5 16zM14 7l3 3"/></>,
    save: <><path d="M5 3h12l2 2v16H5zM8 3v6h8V3M8 21v-7h8v7"/></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m4 17 5-4 3 3 3-2 5 4"/></>,
    bed: <><path d="M3 18v-7M21 18v-5a2 2 0 0 0-2-2H9a3 3 0 0 0-3 3v1M3 15h18M6 11V8h5a2 2 0 0 1 2 2v1"/></>,
    sofa: <><path d="M5 12V9a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3M4 11a2 2 0 0 0-2 2v4h20v-4a2 2 0 0 0-2-2M5 17v2M19 17v2"/></>,
    kitchen: <><path d="M5 3v18M19 3v18M5 8h14M5 15h14M9 11h2M15 18h1"/></>,
    bath: <><path d="M4 13h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2ZM7 13V6a3 3 0 0 1 6 0M4 20l-1 2M20 20l1 2"/></>,
    door: <><path d="M5 21V4l12-2v19M5 21h14M14 12h.01"/></>,
    stairs: <path d="M3 19h5v-4h4v-4h4V7h5"/>,
    car: <><path d="m4 16 1-5 2-3h10l2 3 1 5M3 16h18v3H3zM7 19v2M17 19v2M6 13h.01M18 13h.01"/></>,
    home: <><path d="m3 11 9-8 9 8M5 10v11h14V10M9 21v-7h6v7"/></>,
    room: <><rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8v8H8z"/></>,
  }
  return <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
}

function roomIcon(type) {
  return ({ Habitación: 'bed', Salón: 'sofa', Cocina: 'kitchen', Baño: 'bath', Pasillo: 'door',
    Escalera: 'stairs', Garaje: 'car', Fachada: 'home' })[type] || 'room'
}

function decimalValue(value) {
  const number = Number(String(value ?? '').replace(',', '.'))
  return Number.isFinite(number) ? number : 0
}

function Header({ page, onNavigate }) {
  const [expanded, setExpanded] = useState(false)
  const items = [{ id: 'home', title: 'Inicio', active: true }, ...SECTIONS]

  function select(destination) {
    if (onNavigate(destination)) setExpanded(false)
  }

  return <header className="topbar" onKeyDown={(event) => {
    if (event.key === 'Escape' && expanded) {
      setExpanded(false)
      event.currentTarget.querySelector('.menu-toggle')?.focus()
    }
  }}>
    <button className="brand" onClick={() => select('home')} aria-label="CONTAPEPE, ir a Inicio">
      <img className="brand-mark" src={import.meta.env.BASE_URL + 'icons/contapepe-192.png'} alt=""/><span>CONTAPEPE</span>
    </button>
    <button className="menu-toggle saved-button" aria-expanded={expanded} aria-controls="main-nav"
      onClick={() => setExpanded(!expanded)}>Menú <span aria-hidden="true">☰</span></button>
    <nav id="main-nav" className={`main-nav ${expanded ? 'expanded' : ''}`} aria-label="Navegación principal">
      {items.map(({ id, title, active }) => <button key={id} disabled={!active}
        aria-current={id === page ? 'page' : undefined} onClick={() => select(id)}>{title}</button>)}
    </nav>
  </header>
}

function Home({ onOpen, lastWork }) {
  return <>
    <main>
      <section className="hero">
        <div className="hero-copy">
          <h1>Obras de pintura</h1>
          <p>Mediciones, presupuestos y albaranes.</p>
          {lastWork && <button className="saved-button" onClick={() => onOpen('measurements', { work: lastWork })}>
            <Icon name="arrow" size={18}/> Continuar última obra
          </button>}
        </div>
        <img className="hero-icon" src={import.meta.env.BASE_URL + 'icons/contapepe-512.png'} alt=""/>
      </section>
      <section className="section-wrap" aria-label="Accesos de trabajo">
        <div className="card-grid">{[...SECTIONS, {
          id: 'received', title: 'Valorar mediciones recibidas', description: 'Revisa partidas de un PDF o introdúcelas a mano.', icon: 'document',
        }].map((section) => <button key={section.id} className="nav-card active" onClick={() => onOpen(section.id)}>
          <span className="card-icon"><Icon name={section.icon}/></span><span className="card-copy"><strong>{section.title}</strong><small>{section.description}</small></span><span className="card-action"><Icon name="arrow"/></span>
        </button>)}</div>
      </section>
    </main>
    <footer>CONTAPEPE <span>·</span> Herramientas para profesionales de la pintura</footer>
  </>
}

function NumberField({ label, value, onChange, optional }) {
  return <label className="field"><span>{label}{optional && <em>Opcional</em>}</span><div className="input-unit"><input type="text" inputMode="decimal" value={value} onChange={(event) => onChange(event.target.value)} placeholder="0,00"/><b>{label === 'Horas de trabajo' ? 'h' : 'm'}</b></div></label>
}

function RoomEditor({ room, rooms, onChange, onDelete, onPhotoPending, onPhotoError }) {
  const update = (key, value) => onChange((current) => ({ ...current, [key]: value }))
  const addPhotos = async (files) => {
    if (!files.length) return
    onPhotoPending(1)
    try {
      const additions = await Promise.all(Array.from(files).map(async (file) => {
        const full = await resizePhoto(file, 1600, .82)
        const thumb = await resizePhoto(full, 360, .72)
        return { id: createId(), name: file.name,
          dataUrl: await asDataUrl(full), thumbnail: await asDataUrl(thumb) }
      }))
      onChange((current) => ({ ...current, photos: [...current.photos, ...additions] }))
    } catch {
      onPhotoError('No se pudieron leer las fotografías seleccionadas.')
    } finally {
      onPhotoPending(-1)
    }
  }
  return <article className="room-card">
    <div className="room-title"><h3>{onDelete ? roomLabel(room, rooms) : 'Nueva estancia'}</h3>{onDelete && <button className="icon-button danger" onClick={onDelete} aria-label={`Eliminar ${roomLabel(room, rooms)}`}><Icon name="trash" size={20}/></button>}</div>
    <label className="field full"><span>Tipo de estancia</span><select value={room.type} onChange={(event) => update('type', event.target.value)}><option value="">Selecciona el tipo</option>{ROOM_TYPES.map((type) => <option key={type}>{type}</option>)}</select></label>
    <label className="field full"><span>Nombre de la estancia <em>Opcional</em></span>
      <input value={room.name ?? ''} onChange={(event) => update('name', event.target.value)} placeholder="Ej. Habitación principal"/>
    </label>
    <div className="measure-grid">
      <NumberField label="Ancho" value={room.width} onChange={(value) => update('width', value)}/><NumberField label="Largo" value={room.length} onChange={(value) => update('length', value)}/><NumberField label="Alto" value={room.height} onChange={(value) => update('height', value)}/><NumberField label="Horas de trabajo" optional value={room.hours} onChange={(value) => update('hours', value)}/>
    </div>
    <div className="photos"><div className="photos-head"><div><span>Fotografías <em>Opcional</em></span><small>Cámara o galería · asociadas a esta estancia</small></div>
      <div className="photo-actions"><label className="photo-button"><Icon name="camera" size={20}/> Cámara<input type="file" accept="image/*" capture="environment" onChange={(event) => { addPhotos(event.target.files); event.target.value = '' }}/></label><label className="photo-button secondary"><Icon name="image" size={20}/> Galería<input type="file" accept="image/*" multiple onChange={(event) => { addPhotos(event.target.files); event.target.value = '' }}/></label></div></div>
      {room.photos.length ? <div className="photo-grid">{room.photos.map((photo) => <figure key={photo.id}><img src={photo.dataUrl} alt={photo.name}/><button onClick={() => update('photos', room.photos.filter((item) => item.id !== photo.id))} aria-label={`Eliminar ${photo.name}`}><Icon name="trash" size={16}/></button></figure>)}</div> : <div className="photo-empty"><Icon name="image"/><span>Aún no hay fotografías</span></div>}
    </div>
  </article>
}

function Measurements({ initialWork, recovered, store, draftKey, onSaved, onList, onBudget, leaveGuard, cloudEnabled }) {
  const [work, setWork] = useState(() => recovered?.work ?? initialWork ?? createWork())
  const [notice, setNotice] = useState(recovered ? 'Borrador recuperado.' : '')
  const [draft, setDraft] = useState(() => recovered?.draft ?? createRoom(''))
  const [baseline, setBaseline] = useState(initialWork)
  const [saving, setSaving] = useState(false)
  const [pendingPhotos, setPendingPhotos] = useState(0)
  const [editingClient, setEditingClient] = useState(false)
  const [addingRoom, setAddingRoom] = useState(() => !initialWork || Boolean(recovered?.draft))
  const photoProps = {
    onPhotoPending: (delta) => setPendingPhotos((count) => count + delta),
    onPhotoError: setNotice,
  }
  const savedWork = baseline
  const isExisting = Boolean(savedWork)
  const hasDraft = Boolean(draft.type || draft.name || draft.width || draft.length || draft.height || draft.hours || draft.photos.length)
  const workChanged = savedWork ? JSON.stringify(work) !== JSON.stringify(savedWork) : Boolean(work.client || work.address || work.rooms.length)
  const hasUnsavedChanges = workChanged || hasDraft || pendingPhotos > 0 || saving
  useEffect(() => {
    if (saving) return
    store.put(draftKey, workChanged || hasDraft ? { work, draft } : null)
      .catch(() => setNotice('No se pudo guardar el borrador local.'))
  }, [store, draftKey, work, draft, workChanged, hasDraft, saving])

  useLayoutEffect(() => {
    if (!hasUnsavedChanges) return
    leaveGuard.current = () => window.confirm('Hay cambios sin guardar. ¿Quieres salir de la medición?')
    const beforeUnload = (event) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => {
      leaveGuard.current = null
      window.removeEventListener('beforeunload', beforeUnload)
    }
  }, [hasUnsavedChanges, leaveGuard])
  const updateRoom = (id, update) => setWork((current) => ({ ...current, rooms: current.rooms.map((room) => room.id === id ? update(room) : room) }))
  const save = async (finish) => {
    if (pendingPhotos || saving) return
    if (!work.client.trim()) { setNotice('Escribe el nombre del cliente antes de guardar.'); return }
    if (hasDraft) {
      if (!draft.type) { setNotice('Selecciona el tipo de estancia antes de guardar.'); return }
    }
    let next
    try {
      const rooms = hasDraft ? [...work.rooms, draft] : work.rooms
      next = { ...work, rooms: rooms.map(normalizeRoom), updatedAt: new Date().toISOString() }
    } catch (error) {
      setNotice(error.message)
      return
    }
    setSaving(true)
    try {
      next = await onSaved(next, finish, draftKey)
      setBaseline(next)
      setWork(next)
      setDraft(createRoom(''))
      setAddingRoom(!isExisting && !finish)
      setEditingClient(false)
      setNotice(hasDraft ? 'Estancia guardada en este dispositivo.' : 'Cambios guardados en este dispositivo.')
      if (!isExisting && !finish) requestAnimationFrame(() => document.getElementById('current-room')?.scrollIntoView({ block: 'start' }))
    } catch {
      setNotice('No se pudo guardar en este dispositivo. Los cambios siguen abiertos.')
    } finally {
      setSaving(false)
    }
  }
  const photos = work.rooms.flatMap((room) => room.photos)
  const totalHours = work.rooms.reduce((total, room) => total + decimalValue(room.hours), 0)
  const hoursLabel = totalHours.toLocaleString('es-ES', { maximumFractionDigits: 2 })
  return <main className="measurement-main">
    <div className="page-heading">
      <div><span className="eyebrow">MEDICIONES</span><h1>{isExisting ? 'Ficha de obra' : 'Mediciones de obra'}</h1></div>
      <div className="save-actions">
        {initialWork && <button className="saved-button" disabled={Boolean(pendingPhotos || saving)} onClick={() => onBudget(initialWork)}><Icon name="document" size={20}/> Presupuesto</button>}
        <button className="saved-button" disabled={Boolean(pendingPhotos || saving)} onClick={onList}><Icon name="building" size={20}/> Obras y clientes</button>
      </div>
    </div>
    <fieldset className="measurement-fields" disabled={saving}>
    {isExisting ? <section className="work-overview">
      <div className="overview-cover" aria-hidden="true">{photos.length ? photos.slice(0, 3).map((photo) => <img key={photo.id} src={photo.thumbnail || photo.dataUrl} alt=""/>) : <Icon name="building" size={38}/>}</div>
      <div className="overview-main">
        <div className="overview-title"><div><span className="eyebrow">CLIENTE</span><h2>{work.client}</h2><p>{work.address || 'Sin dirección'}</p></div>
          <button type="button" className="overview-edit" onClick={() => setEditingClient(!editingClient)}><Icon name="edit" size={18}/>{editingClient ? 'Cerrar edición' : 'Editar datos'}</button>
        </div>
        <div className="overview-stats">
          <span><strong>{work.rooms.length}</strong>{work.rooms.length === 1 ? 'estancia' : 'estancias'}</span>
          <span><strong>{totalHours ? `${hoursLabel} h` : '—'}</strong>horas</span>
          <span><strong>{photos.length}</strong>{photos.length === 1 ? 'fotografía' : 'fotografías'}</span>
        </div>
        {editingClient && <div className="overview-form"><label className="field"><span>Nombre del cliente</span><input type="text" value={work.client} onChange={(event) => setWork({...work, client: event.target.value})}/></label><label className="field"><span>Dirección</span><input type="text" value={work.address} onChange={(event) => setWork({...work, address: event.target.value})}/></label></div>}
      </div>
    </section> : <section className="general-card"><div className="section-number">01</div><div className="form-section"><div className="form-title"><span>DATOS GENERALES</span><h2>La obra</h2></div><div className="general-grid"><label className="field"><span>Nombre del cliente</span><input type="text" value={work.client} onChange={(event) => setWork({...work, client: event.target.value})} placeholder="Ej. María García"/></label><label className="field"><span>Dirección</span><input type="text" value={work.address} onChange={(event) => setWork({...work, address: event.target.value})} placeholder="Calle, número, localidad…"/></label></div></div></section>}
    <div className="rooms-heading"><div><div><span className="eyebrow">MEDICIONES</span><h2>Estancias</h2></div><span className="room-count">{work.rooms.length}</span></div>
      {isExisting && !addingRoom && <button type="button" className="primary-button add-room-button" onClick={() => setAddingRoom(true)}><Icon name="plus" size={19}/> Añadir estancia</button>}
    </div>
    <div className="room-list">
      {work.rooms.map((room) => (
        <details className="room-card room-summary" key={room.id}>
          <summary>
            <span className="room-type-icon"><Icon name={roomIcon(room.type)} size={21}/></span>
            <span className="room-summary-copy"><strong>{roomLabel(room, work.rooms)}</strong><small>{room.type}</small></span>
            <span className="room-facts"><span><b>{[room.width, room.length, room.height].map((value) => value || '—').join(' × ')}</b> m</span>{room.hours && <span><b>{room.hours}</b> h</span>}<span><b>{room.photos.length}</b> {room.photos.length === 1 ? 'foto' : 'fotos'}</span></span>
            <span className="room-chevron"><Icon name="arrow" size={19}/></span>
          </summary>
          <RoomEditor room={room} rooms={work.rooms} {...photoProps}
            onChange={(update) => updateRoom(room.id, update)}
            onDelete={() => {
              if (window.confirm(`¿Eliminar ${roomLabel(room, work.rooms)}?`)) {
                setWork((current) => ({ ...current, rooms: current.rooms.filter((item) => item.id !== room.id) }))
              }
            }} />
        </details>
      ))}
      {addingRoom && <div id="current-room" className="new-room-panel"><div className="new-room-heading"><span>NUEVA ESTANCIA</span>{isExisting && <button type="button" className="text-button" onClick={() => { setDraft(createRoom('')); setAddingRoom(false) }}>Cancelar</button>}</div><RoomEditor key={draft.id} room={draft} onChange={setDraft} {...photoProps} /></div>}
    </div>
    </fieldset>
    <div className="save-bar">
      <div>
        {notice && <p className="notice" role="status">{notice}</p>}
        <small>{pendingPhotos ? 'Preparando fotografías…' : cloudEnabled
          ? 'Las medidas y fotos se guardan en este dispositivo y se sincronizan con Firebase al haber conexión.'
          : 'Las medidas y fotos se guardan en este dispositivo. La sincronización está desactivada en modo local.'}</small>
      </div>
      <div className="save-actions">
        {!isExisting && <button className="saved-button" disabled={Boolean(pendingPhotos || saving)} onClick={() => save(false)}>Guardar y siguiente estancia</button>}
        <button className="primary-button" disabled={Boolean(pendingPhotos || saving || (isExisting && !hasUnsavedChanges))} onClick={() => save(isExisting ? false : true)}><Icon name="save" size={20}/>{isExisting ? 'Guardar cambios' : 'Guardar y finalizar'}</button>
      </div>
    </div>
  </main>
}

function WorksList({ works, query, onSearch, onOpen, onNew, onDelete, notice }) {
  const normalize = (value) => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es')
  const term = normalize(query.trim())
  const matches = works.filter(({ client, address }) =>
    normalize(client).includes(term) || normalize(address || '').includes(term))

  return <main className="measurement-main works-page">
      <div className="page-heading">
        <div><span className="eyebrow">ARCHIVO DE OBRAS</span><h1>Obras y clientes</h1></div>
        <button className="primary-button" onClick={onNew}><Icon name="plus" size={20}/> Nueva obra</button>
      </div>
      <label className="field work-search">
        <span>Buscar obras</span>
        <input type="search" placeholder="Nombre del cliente o dirección" value={query}
          onChange={(event) => onSearch(event.target.value)}/>
      </label>
      {notice && <p className="notice" role="status">{notice}</p>}
      {matches.length ? <div className="work-grid">
        {matches.map((work) => {
          const photos = work.rooms.flatMap((room) => room.photos)
          return <article className="work-tile" key={work.id}>
            <button className="work-open" onClick={() => onOpen(work)}>
              <div className="work-cover" aria-hidden="true">
                {photos.length ? photos.slice(0, 3).map((photo) =>
                  <img key={photo.id} src={photo.thumbnail || photo.dataUrl} alt="" loading="lazy"/>
                ) : <Icon name="building" size={42}/>}
              </div>
              <div className="work-copy">
                <h2>{work.client}</h2>
                <p>{work.address || 'Sin dirección'}</p>
                <span>{work.rooms.length} {work.rooms.length === 1 ? 'estancia' : 'estancias'}</span>
                <span>{photos.length} {photos.length === 1 ? 'foto' : 'fotos'}</span>
              </div>
            </button>
            <button className="icon-button danger work-delete" onClick={() => onDelete(work)}
              aria-label={`Eliminar obra de ${work.client}`}><Icon name="trash" size={19}/></button>
          </article>
        })}
      </div> : <p className="empty-state">{term ? 'No hay obras que coincidan con la búsqueda.' : 'Aún no hay obras guardadas. Pulsa «Nueva obra» para empezar.'}</p>}
    </main>
}

function Settings({ onBackup, onRestore, onImport }) {
  return <main className="measurement-main">
    <div className="page-heading"><h1>Configuración</h1></div>
    <section className="room-card" aria-labelledby="backup-heading">
      <h2 id="backup-heading">Copias de seguridad</h2>
      <div className="backup-actions">
        <button className="saved-button" onClick={onBackup}>Descargar copia</button>
        <label className="field">
          <span>Restaurar copia</span>
          <input type="file" accept=".json,application/json" onChange={(event) => {
            const file = event.target.files[0]
            if (file) onRestore(file)
            event.target.value = ''
          }}/>
        </label>
        <button className="saved-button" onClick={onImport}>Importar obras de la fase anterior</button>
      </div>
    </section>
  </main>
}

function readRoute() {
  const [page, id] = location.hash.slice(2).split('/')
  return { page: ['projects', 'measurements', 'settings', 'budgets', 'received'].includes(page) ? page : 'home', id: id || null }
}

function DraftEditor({ store, initialWork, routeId, ...props }) {
  const draftKey = `draft:${routeId || 'new'}`
  const [draftState, setDraftState] = useState({ loading: true })
  useEffect(() => {
    let active = true
    store.get(draftKey).then((draft) => {
      if (active) setDraftState({ draft })
    }).catch(() => {
      if (active) setDraftState({ error: true })
    })
    return () => { active = false }
  }, [store, draftKey])

  if (draftState.loading) return <main className="measurement-main">Abriendo medición…</main>
  if (draftState.error) return <main className="measurement-main" role="alert">No se pudo recuperar el borrador.</main>
  if (routeId && !initialWork && !draftState.draft) return <main className="measurement-main">Obra no disponible en este dispositivo.</main>
  return <Measurements {...props} store={store} draftKey={draftKey}
    recovered={draftState.draft} initialWork={initialWork}/>
}

export default function App({ namespace, uid, onLogout }) {
  const [route, setRoute] = useState(readRoute)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState('')
  const leaveGuard = useRef(null)
  const { page, id } = route
  const workspace = useWorkspace(namespace, uid)
  const budgets = useWorkspace(namespace, uid, 'budgets')
  const works = workspace.items

  useEffect(() => {
    const onBack = () => {
      const next = readRoute()
      if (next.page === page && next.id === id) return
      if (leaveGuard.current && !leaveGuard.current()) {
        history.pushState(null, '', `#/${page}${id ? '/' + id : ''}`)
        return
      }
      setRoute(next)
      setNotice('')
      window.scrollTo(0, 0)
    }
    window.addEventListener('popstate', onBack)
    return () => window.removeEventListener('popstate', onBack)
  }, [page, id])

  function navigate(destination, { saved = false, work = null } = {}) {
    const nextId = work?.id ?? null
    if (destination === page && nextId === id) return true
    if (!saved && leaveGuard.current && !leaveGuard.current()) return false
    history.pushState(null, '', `#/${destination}${nextId ? '/' + nextId : ''}`)
    setRoute({ page: destination, id: nextId })
    setNotice('')
    window.scrollTo(0, 0)
    return true
  }

  async function removeWork(work) {
    if (!window.confirm(`¿Eliminar la obra de ${work.client} y todas sus estancias?`)) return
    try {
      await workspace.commit([{ id: work.id, work: null, base: work.revision }])
      setNotice('Obra eliminada en este dispositivo.')
    } catch {
      setNotice('No se pudo eliminar la obra.')
    }
  }

  function backup() {
    if (!budgets.ready) { setNotice('Espera a que se abran los presupuestos antes de descargar la copia.'); return }
    let received
    try { received = portableReceived(budgets.items.filter(({ kind }) => kind === RECEIVED)) }
    catch (error) { setNotice(error.message); return }
    const blob = new Blob([JSON.stringify({ version: 1, works, received })], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'contapepe-copia.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function restore(file) {
    try {
      const envelope = file ? JSON.parse(await file.text()) : null
      if (file && envelope?.version !== 1) throw new Error('Versión de copia desconocida.')
      const records = file ? validateBackup(envelope.works) : readLegacy()
      const received = portableReceived(envelope?.received ?? [])
      if (received.length && !budgets.ready) throw new Error('Espera a que se abran los presupuestos y vuelve a intentar la restauración.')
      if (!records.length && !received.length) { setNotice('No hay obras ni mediciones recibidas para importar.'); return }
      const added = records.length ? await workspace.importWorks(records) : 0
      const addedReceived = received.length ? await budgets.importWorks(received) : 0
      setNotice(`Obras incorporadas: ${added}. Presupuestos de mediciones recibidas incorporados: ${addedReceived}. Se conservaron los registros con identificadores repetidos.`)
    } catch (error) {
      setNotice(`Importación detenida. ${error.message}`)
    }
  }

  const lastWork = works.find((work) => work.id === workspace.lastId) ?? works[0]
  return <div className="app-shell">
    <Header page={page} onNavigate={navigate}/>
    <div className="workspace-state">
      <span role="status">{workspace.status}{workspace.pending ? ` · ${workspace.pending} pendientes` : ''}</span>
      {uid && <button className="text-button" onClick={workspace.retry}>Sincronizar</button>}
      {onLogout && <button className="text-button" onClick={() => {
        if (!leaveGuard.current || leaveGuard.current()) onLogout().catch(() => setNotice('No se pudo cerrar la sesión.'))
      }}>Cerrar sesión</button>}
    </div>
    {notice && <p className="workspace-state notice" role="status">{notice}</p>}
    {workspace.ready && page === 'home' && <>
      <Home onOpen={navigate} lastWork={lastWork}/>
    </>}
    {workspace.ready && budgets.ready && page === 'budgets' && <Budgets key={id ?? 'list'} initialWorkId={id} works={works} workspace={budgets} leaveGuard={leaveGuard}
      onReceived={(work) => navigate('received', { work })}/>}
    {budgets.ready && page === 'received' && (() => {
      const initial = id ? budgets.items.find((item) => item.id === id && item.kind === RECEIVED) : null
      return initial || !id ? <Received key={id ?? 'new'} initial={initial} create={newReceivedBudget} leaveGuard={leaveGuard}
        onBack={() => navigate('budgets', { saved: true })} onSave={(work) => budgets.commit([{ id: work.id, work }])}/>
        : <main className="measurement-main"><p role="status">El borrador aún no está disponible en este dispositivo.</p></main>
    })()}
    {workspace.ready && page === 'settings' && <Settings onBackup={backup} onRestore={restore} onImport={() => restore()}/>}
    {workspace.ready && page === 'projects' &&
      <WorksList works={works} query={query} onSearch={setQuery}
        onOpen={(work) => navigate('measurements', { work })} onNew={() => navigate('measurements')}
        onDelete={removeWork}/>}
    {workspace.ready && page === 'measurements' && <DraftEditor key={id || 'new'} routeId={id}
      initialWork={works.find((work) => work.id === id)} store={workspace.store} leaveGuard={leaveGuard} cloudEnabled={Boolean(uid)}
      onBudget={(work) => navigate('budgets', { work })} onList={() => navigate('projects')} onSaved={async (work, finish, draftKey) => {
        const saved = await workspace.commit([{ id: work.id, work }], draftKey)
        if (finish) {
          setQuery('')
          navigate('projects', { saved: true })
          setNotice('Medición guardada en este dispositivo.')
        }
        return saved
      }}/>}
  </div>
}
