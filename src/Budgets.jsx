import { useEffect, useLayoutEffect, useState } from 'react'
import { budgetChoices, budgetId, createBudget, GEOMETRIES, lineGeometry, lineMode, MODES, valueLine } from './data/budgets.js'
import { normalizeDecimal } from './data/decimals.js'
import { buildBudgetPdf, documentType, DOCUMENT_TYPES } from './data/budgetPdf.js'
import { exportTreyder, TREYDER_FORMATS } from './data/treyder.js'
import { RECEIVED, receivedSummary } from './data/received.js'
import hizLogo from './assets/hiz.png?inline'

const number = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })
const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const draftDate = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'Europe/Madrid' })

function DraftCard({ draft, archived, count, onOpen }) {
  const received = draft.kind === RECEIVED
  const included = draft.lines.filter((line) => line.included)
  const total = received ? receivedSummary(draft).cents : included.reduce((sum, line) => sum + valueLine(line, draft.rate).cents, 0)
  const date = new Date(draft.updatedAt)
  return <article className="draft-card">
    <div className="draft-card-heading">
      <div><h3>{draft.client || 'Sin cliente'}</h3><p>{draft.address || (received ? 'Sin obra' : 'Sin dirección')}</p></div>
      <div className="draft-amount"><strong>{money.format(total / 100)}</strong><small>sin IVA</small></div>
    </div>
    <div className="draft-meta">
      <span>{Number.isNaN(date.getTime()) ? 'Sin fecha' : <time dateTime={date.toISOString()}>{draftDate.format(date)}</time>}</span>
      {received && <span>Mediciones recibidas</span>}
      <span>{included.length} {received ? (included.length === 1 ? 'partida incluida' : 'partidas incluidas')
        : (included.length === 1 ? 'estancia incluida' : 'estancias incluidas')}</span>
    </div>
    <button className="saved-button draft-open" onClick={onOpen} aria-label={`${count > 1 ? 'Revisar borradores' : 'Continuar editando'} de ${draft.client}`}>
      {count > 1 ? `Revisar ${count} borradores` : 'Continuar editando'} <span aria-hidden="true">›</span>
    </button>
    {archived.length > 0 && <details className="draft-archive">
      <summary>Borradores archivados ({archived.length})</summary>
      <ul>{archived.map((item) => <li key={item.id}>{new Date(item.updatedAt).toLocaleString('es-ES')} · {item.lines.length} estancias · {money.format(Number(normalizeDecimal(item.rate)))} / m²</li>)}</ul>
    </details>}
  </article>
}

function Decimal({ label, value, onChange, placeholder }) {
  return <label className="field"><span>{label}</span>
    <input inputMode="decimal" value={String(value).replace('.', ',')} placeholder={placeholder}
      aria-invalid={normalizeDecimal(value) === null}
      onChange={(event) => onChange(event.target.value)}/>
  </label>
}

const PDF_FORMATS = {
  simple: 'Simplificado por estancias',
  detailed: 'Detallado por estancias',
  grouped: 'Agrupado por trabajos',
}

function BudgetForm({ initial, persisted, onSave, onBack, leaveGuard, source }) {
  const [pdfPreview, setPdfPreview] = useState(null)
  const [pdfFormat, setPdfFormat] = useState('simple')
  const [treyderFormat, setTreyderFormat] = useState('simplificado')
  const [exportingTreyder, setExportingTreyder] = useState(false)
  const [pdfDocumentType, setPdfDocumentType] = useState('budget')
  const [sharingPdf, setSharingPdf] = useState(false)
  useEffect(() => () => {
    if (pdfPreview) URL.revokeObjectURL(pdfPreview)
  }, [pdfPreview])
  const [budget, setBudget] = useState(initial)
  const [baseline, setBaseline] = useState(persisted ? initial : null)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const dirty = budget !== baseline
  useLayoutEffect(() => {
    if (!dirty && !saving) return
    leaveGuard.current = () => !saving && window.confirm('Hay cambios sin guardar en el presupuesto. ¿Quieres salir?')
    const unload = (event) => event.preventDefault()
    window.addEventListener('beforeunload', unload)
    return () => {
      leaveGuard.current = null
      window.removeEventListener('beforeunload', unload)
    }
  }, [dirty, saving, leaveGuard])

  const updateLine = (id, key, value) => setBudget((current) => ({
    ...current, lines: current.lines.map((line) => line.id === id ? { ...line, [key]: value } : line),
  }))
  const valued = budget.lines.map((line) => valueLine(line, budget.rate, true))
  const total = valued.reduce((sum, value, index) => {
    if (budget.lines[index].included) {
      sum.area += value.area
      sum.hours += value.hours
      sum.cents += value.cents
      sum.pending ||= value.errors.length > 0
    }
    return sum
  }, { area: 0, hours: 0, cents: 0, pending: false })
  const numericFields = ['rate', 'wallRate', 'ceilingRate', 'wallDeduction', 'ceilingDeduction', 'hours', 'hourlyRate', 'directAmount']
  const invalid = !normalizeDecimal(budget.rate) ||
    budget.lines.some((line) => numericFields.some((field) => normalizeDecimal(line[field]) === null))

  const pdfDisabled = sharingPdf || saving || invalid || total.pending || !budget.lines.some((line) => line.included)

  async function generateTreyder() {
    setExportingTreyder(true)
    setNotice('')
    try {
      const { rows, firstRow, lastRow, total: cents } = await exportTreyder(budget, treyderFormat)
      setNotice(`Treyder: ${rows.length} ${rows.length === 1 ? 'partida' : 'partidas'}. Filas de importación: ${firstRow}–${lastRow}. Total sin IVA: ${money.format(cents / 100)}.`)
    } catch (error) {
      setNotice(error.message || 'No se pudo generar el Excel para Treyder.')
    } finally {
      setExportingTreyder(false)
    }
  }

  async function generatePdf(share = false) {
    try {
      const document = documentType(pdfDocumentType)
      const blob = buildBudgetPdf(budget, new Date(), pdfFormat, hizLogo, pdfDocumentType).output('blob')
      if (share) {
        const file = new File([blob], document.filename, { type: 'application/pdf' })
        if (navigator.share && navigator.canShare?.({ files: [file] })) {
          setSharingPdf(true)
          try {
            await navigator.share({ files: [file] })
            return
          } catch (error) {
            if (error.name === 'AbortError') return
          }
        }
        setNotice('Puedes usar «Descargar PDF» para adjuntarlo en WhatsApp.')
      }
      setPdfPreview(URL.createObjectURL(blob))
    } catch {
      setNotice('No se pudo generar el PDF. Inténtalo de nuevo.')
    } finally {
      setSharingPdf(false)
    }
  }

  async function save() {
    if (invalid || saving) return
    setSaving(true)
    try {
      const saved = await onSave({ ...budget, updatedAt: new Date().toISOString() })
      setBudget(saved)
      setBaseline(saved)
      setNotice('Borrador guardado en este dispositivo.')
    } catch (error) {
      setNotice(error.code === 'contapepe/conflict'
        ? 'El presupuesto cambió. Tus cambios siguen abiertos. Vuelve a abrir el borrador para consultar la versión guardada.'
        : 'No se pudo guardar el borrador. Los cambios siguen abiertos.')
    } finally { setSaving(false) }
  }

  return <>
    <div className="page-heading"><h1>Presupuesto</h1>
      <div className="save-actions">
        {baseline && source && <button className="saved-button" disabled={saving} onClick={() => {
          if (!window.confirm('¿Rehacer el presupuesto con las mediciones actuales de la obra? Se sustituirá al guardar el nuevo borrador.')) return
          setBudget({ ...createBudget(source), id: baseline.id, revision: baseline.revision })
          setNotice('Presupuesto preparado de nuevo. Guarda el borrador para sustituir el anterior.')
        }}>Rehacer presupuesto</button>}
        <button className="saved-button" onClick={() => leaveGuard.current?.() !== false && onBack()}>Volver a borradores</button>
      </div>
    </div>
    <fieldset className="measurement-fields" disabled={saving}>
      <section className="budget-header">
        <div><h2>{budget.client}</h2><p>{budget.address || 'Sin dirección'}</p></div>
        <Decimal label="Precio general (€/m²)" value={budget.rate}
          onChange={(rate) => setBudget({ ...budget, rate })}/>
      </section>
      <div className="room-list">
        {budget.lines.map((line, index) => {
          const value = valued[index]
          const field = (key, label, placeholder) =>
            <Decimal key={key} label={label} value={line[key]} placeholder={placeholder}
              onChange={(input) => updateLine(line.id, key, input)}/>
          const geometry = lineGeometry(line)
          const mode = lineMode(line)
          const walls = ['shared', 'separate', 'walls'].includes(mode)
          const ceiling = ['shared', 'separate', 'ceiling'].includes(mode)
          const modes = geometry === 'room' ? Object.keys(MODES)
            : [geometry === 'vertical' ? 'walls' : 'ceiling', 'hours', 'direct']
          const modeLabel = (key) => geometry === 'vertical' && key === 'walls' ? 'Superficie vertical' : MODES[key]
          const areaLabel = (area) => area === null ? '—' : number.format(area)
          const summary = mode === 'direct' ? 'Importe directo' : geometry === 'vertical' ? `${areaLabel(value.walls)} m² verticales`
            : geometry === 'ceiling' ? `${areaLabel(value.ceiling)} m² techo`
            : `${areaLabel(value.walls)} m² paredes · ${areaLabel(value.ceiling)} m² techo`
          return <article className="budget-room" key={line.id}>
            <label className="budget-check"><input type="checkbox" checked={line.included}
              onChange={(event) => updateLine(line.id, 'included', event.target.checked)}/>
              Incluir <span className="budget-sr">{line.label}</span>
            </label>
            <details className="room-card room-summary">
              <summary className="budget-summary">
                <strong>{line.label}</strong>
                <span>{summary}</span>
                <b>{line.included ? money.format(value.cents / 100) : 'Excluida'}</b>
              </summary>
              <div className="budget-fields">
                <label className="field"><span>Tipo de cálculo</span>
                  <select value={geometry} onChange={(event) => updateLine(line.id, 'geometry', event.target.value)}>
                    {Object.entries(GEOMETRIES).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="field"><span>Modalidad de valoración</span>
                  <select className="budget-mode" value={mode} onChange={(event) => updateLine(line.id, 'mode', event.target.value)}>
                    {modes.map((key) => <option key={key} value={key}>{modeLabel(key)}</option>)}
                  </select>
                  <small className="budget-mode-label">{modeLabel(mode)}</small>
                </label>
                {mode === 'direct' && field('directAmount', 'Importe directo sin IVA (€)')}
                {mode !== 'direct' && line.mode !== 'hours' && field('rate', 'Precio de estancia (€/m²)', 'Precio general')}
                {walls && mode !== 'shared' && field('wallRate', geometry === 'vertical' ? 'Precio de superficie vertical (€/m²)' : 'Precio de paredes (€/m²)', 'Precio de estancia o general')}
                {ceiling && mode !== 'shared' && field('ceilingRate', 'Precio de techo (€/m²)', 'Precio de estancia o general')}
                {walls && field('wallDeduction', geometry === 'vertical' ? 'Descuento de superficie (m²)' : 'Descuento paredes (m²)', '0')}
                {ceiling && field('ceilingDeduction', 'Descuento techo (m²)', '0')}
                {mode !== 'direct' && line.mode !== 'hours' && <label className="budget-check"><input type="checkbox" checked={line.addHours}
                  onChange={(event) => updateLine(line.id, 'addHours', event.target.checked)}/> Añadir el coste de las horas al de la superficie</label>}
                {mode !== 'direct' && field('hours', 'Horas presupuestadas')}
                {mode !== 'direct' && field('hourlyRate', 'Precio por hora (€)')}
                <label className="field"><span>Descripción resumida para el PDF</span>
                  <textarea rows={2} value={line.description ?? ''} onChange={(event) =>
                    updateLine(line.id, 'description', event.target.value)}/>
                </label>
                {value.items.map((item) => <label className="field" key={item.key}>
                  <span>Descripción · {item.label}</span>
                  <textarea rows={2} placeholder={item.label} value={line.workDescriptions?.[item.key] ?? ''}
                    onChange={(event) => updateLine(line.id, 'workDescriptions', {
                      ...line.workDescriptions, [item.key]: event.target.value,
                    })}/>
                </label>)}
              </div>
            </details>
            {line.included && value.errors.length > 0 && <p className="budget-warning">{value.errors.join(' ')}</p>}
          </article>
        })}
        {!budget.lines.length && <p>Esta obra no tiene estancias.</p>}
      </div>
    </fieldset>
    <section className="save-bar budget-total" aria-label="Totales del presupuesto">
      <div><small>{number.format(total.area)} m² presupuestados · {number.format(total.hours)} h valoradas</small>
        <div><strong>{money.format(total.cents / 100)}</strong> sin IVA</div>
        {total.pending && <p className="budget-warning">Importe provisional. Revisa los avisos de las estancias.</p>}
        {invalid && <p className="budget-warning">Revisa el precio general y los campos numéricos marcados.</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
      </div>
      <div className="save-actions">
        <label className="field"><span>Tipo de documento</span>
          <select value={pdfDocumentType} disabled={sharingPdf} onChange={(event) => {
            setPdfPreview(null)
            setPdfDocumentType(event.target.value)
          }}>
            {Object.entries(DOCUMENT_TYPES).map(([key, document]) =>
              <option key={key} value={key}>{document.title}</option>)}
          </select>
        </label>
        <label className="field"><span>Formato del PDF</span>
          <select value={pdfFormat} disabled={sharingPdf} onChange={(event) => {
            setPdfPreview(null)
            setPdfFormat(event.target.value)
          }}>
            {Object.entries(PDF_FORMATS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button className="saved-button" onClick={() => generatePdf()} disabled={pdfDisabled}>Generar PDF</button>
        <button className="saved-button" onClick={() => generatePdf(true)} disabled={pdfDisabled}>Compartir PDF</button>
        <label className="field"><span>Formato para Treyder</span>
          <select value={treyderFormat} disabled={exportingTreyder} onChange={(event) => setTreyderFormat(event.target.value)}>
            {Object.entries(TREYDER_FORMATS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </label>
        <button className="saved-button" onClick={generateTreyder} disabled={pdfDisabled || exportingTreyder}>Exportar a Treyder</button>
        <button className="primary-button" disabled={saving || invalid || !dirty} onClick={save}>Guardar borrador</button>
      </div>
    </section>
    {pdfPreview && <section className="room-card budget-pdf" aria-label={`Vista previa de ${documentType(pdfDocumentType).title.toLowerCase()} PDF`}>
      <h2>{documentType(pdfDocumentType).title} PDF</h2>
      <div className="save-actions">
        <a className="primary-button" href={pdfPreview} target="_blank" rel="noopener">Ver PDF</a>
        <a className="saved-button" href={pdfPreview} download={documentType(pdfDocumentType).filename}>Descargar PDF</a>
        <button className="saved-button" onClick={() => setPdfPreview(null)}>Cerrar vista previa</button>
      </div>
      <iframe src={pdfPreview} title={`Vista previa de ${documentType(pdfDocumentType).title.toLowerCase()} PDF`}/>
    </section>}
  </>
}

export default function Budgets({ works, workspace, leaveGuard, initialWorkId, onReceived }) {
  const [workId, setWorkId] = useState(initialWorkId ?? '')
  const [active, setActive] = useState(null)
  const [resolveId, setResolveId] = useState(null)
  const [openFromWork, setOpenFromWork] = useState(Boolean(initialWorkId))
  const [resolving, setResolving] = useState(false)
  const [notice, setNotice] = useState('')
  const selected = works.find((work) => work.id === workId)
  const groups = [...new Set(workspace.items.map((item) => item.workId))]
  const current = budgetChoices(workspace.items, workId)
  const checking = ['Comprobando sincronización…', 'Sincronizando…'].includes(workspace.status)
  useEffect(() => {
    if (!openFromWork || checking) return
    setOpenFromWork(false)
    if (current.choices.length > 1) setResolveId(workId)
    else setActive(current.choices[0] ?? (selected ? createBudget(selected) : null))
  }, [openFromWork, checking, current.choices, selected, workId])
  const duplicates = budgetChoices(workspace.items, resolveId).choices
  const persist = (draft) => {
    const id = budgetId(draft.workId)
    const record = { ...draft, id }
    if (draft.id !== id || record.revision === undefined) delete record.revision
    return workspace.commit([{ id, work: record }])
  }
  function open(id, source) {
    const { choices } = budgetChoices(workspace.items, id)
    setNotice('')
    setResolveId(choices.length > 1 ? id : null)
    if (choices.length === 1) setActive(choices[0])
    if (!choices.length && source) setActive(createBudget(source))
  }
  async function keep(draft) {
    if (resolving || !window.confirm('¿Conservar este borrador como presupuesto activo? Los demás quedarán archivados.')) return
    setResolving(true)
    try {
      setActive(await persist({ ...draft, updatedAt: new Date().toISOString() }))
      setResolveId(null)
    } catch {
      setNotice('No se pudo activar el borrador. Actualiza la sincronización antes de reintentar.')
    } finally { setResolving(false) }
  }
  return <main className="measurement-main budget-page">
    <div className="workspace-state">
      <span role="status">Presupuestos · {workspace.status}{workspace.pending ? ` · ${workspace.pending} pendientes` : ''}</span>
      <button className="text-button" onClick={workspace.retry}>Comprobar sincronización</button>
    </div>
    {notice && <p role="status">{notice}</p>}
    {active ? <BudgetForm key={active.id} initial={active} leaveGuard={leaveGuard}
      source={works.find((work) => work.id === active.workId)}
      persisted={workspace.items.some(({ id }) => id === active.id)}
      onBack={() => setActive(null)} onSave={persist}/> : <>
      <div className="page-heading"><h1>Presupuestos</h1></div>
      <div className="budget-picker budget-launcher">
        <label className="field"><span>Obra para presupuestar</span>
          <select value={workId} onChange={(event) => setWorkId(event.target.value)}>
            <option value="">Selecciona una obra</option>
            {works.map((work) => <option key={work.id} value={work.id}>{work.client}{work.address ? ` · ${work.address}` : ''}</option>)}
          </select>
        </label>
        <button className="primary-button" disabled={!selected || !workspace.ready || checking}
          onClick={() => open(workId, selected)}>{current.choices.length ? 'Abrir presupuesto' : 'Nuevo presupuesto'}</button>
      </div>
      {duplicates.length > 1 && <section className="room-card">
        <h2>Elige el borrador que quieres conservar</h2>
        <p>Los demás quedarán archivados con sus datos.</p>
        <div className="room-list">{duplicates.map((draft) => <div key={draft.id}>
          <p>{draft.client} · {new Date(draft.updatedAt).toLocaleString('es-ES')} · {money.format(
            draft.lines.filter((line) => line.included).reduce((sum, line) => sum + valueLine(line, draft.rate).cents, 0) / 100)}</p>
          <button className="saved-button" disabled={resolving} onClick={() => keep(draft)}>Conservar este borrador</button>
        </div>)}</div>
      </section>}
      <section className="draft-section" aria-labelledby="saved-drafts-heading">
      <h2 id="saved-drafts-heading">Borradores guardados</h2>
      <div className="draft-grid">
        {groups.map((id) => {
          const { choices, archived } = budgetChoices(workspace.items, id)
          const [item] = choices
          return <DraftCard key={id} draft={item} archived={archived} count={choices.length}
            onOpen={() => item.kind === RECEIVED ? onReceived(item) : open(id)}/>
        })}
        {!workspace.items.length && workspace.ready && <p>Aún no hay borradores guardados.</p>}
      </div>
      </section>
    </>}
  </main>
}
