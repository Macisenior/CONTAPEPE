import { useEffect, useLayoutEffect, useState } from 'react'
import { asDataUrl } from './data/photos.js'
import { changeReceivedMode, INDIVIDUAL, MAX_PDF_BYTES, measurementValue, newMeasurement, newReceivedLine,
  receivedSummary, receivedValue } from './data/received.js'
import { extractReceivedPdf } from './data/receivedPdf.js'
import { buildBudgetPdf, documentType, DOCUMENT_TYPES } from './data/budgetPdf.js'
import { exportTreyder, TREYDER_FORMATS } from './data/treyder.js'
import hizLogo from './assets/hiz.png?inline'

const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })
const fields = { code: 'Código original', chapter: 'Capítulo', concept: 'Concepto', unit: 'Unidad',
  quantity: 'Cantidad final', price: 'Precio unitario sin IVA (€)' }
const measurementFields = { name: 'Nombre o referencia', quantity: 'Cantidad parcial', unit: 'Unidad',
  price: 'Precio unitario de la medición (€)' }

function Measurements({ line, onChange }) {
  const items = line.measurements ?? []
  const individual = line.mode === INDIVIDUAL
  return <details className="received-description">
    <summary>Mediciones individuales · {items.length}{individual ? ' · valoración activa' : ''}</summary>
    <label className="field"><span>Modo de valoración</span>
      <select value={line.mode ?? 'complete'} onChange={(event) => onChange(changeReceivedMode(line, event.target.value))}>
        <option value="complete">Partida completa</option>
        <option value={INDIVIDUAL}>Mediciones individuales</option>
      </select>
    </label>
    <fieldset className="editor-fields" disabled={!individual}>
      {items.length === 0 && <p>No hay mediciones individuales. Puedes añadirlas a mano.</p>}
      {items.map((item, index) => {
        const value = measurementValue(item)
        const update = (patch) => onChange({ measurements: items.map((entry) => entry.id === item.id ? { ...entry, ...patch } : entry) })
        return <div className="received-measurement" key={item.id}>
          <label className="budget-check"><input type="checkbox" checked={item.included}
            onChange={(event) => update({ included: event.target.checked })}/> Incluir medición {index + 1}</label>
          <div className="budget-fields">
            {Object.entries(measurementFields).map(([key, label]) => <label key={key} className="field"><span>{label}</span>
              <input value={item[key]} inputMode={key === 'price' ? 'decimal' : undefined}
                onChange={(event) => update({ [key]: event.target.value })}/></label>)}
          </div>
          <strong>{value.valid ? money.format(value.cents / 100) : 'Importe pendiente'}</strong>
        </div>
      })}
      <button className="saved-button" onClick={() => onChange({ measurements: [...items,
        newMeasurement({ unit: line.unit, price: line.price })] })}>Añadir medición manual</button>
    </fieldset>
  </details>
}

function useObjectUrl(blob) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    if (!blob) { setUrl(''); return }
    const url = URL.createObjectURL(blob)
    setUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [blob])
  return url
}

async function readMeasurements(buffer) {
  const [{ getDocument, GlobalWorkerOptions }, { default: workerUrl }] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ])
  GlobalWorkerOptions.workerSrc = workerUrl
  const task = getDocument({ data: new Uint8Array(buffer), isEvalSupported: false, stopAtErrors: true })
  try { return await extractReceivedPdf(await task.promise) }
  finally { await task.destroy() }
}

export default function Received({ initial, create, leaveGuard, onBack, onSave }) {
  const [draft, setDraft] = useState(() => initial ?? create())
  const [baseline, setBaseline] = useState(draft)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [original, setOriginal] = useState(null)
  const [preview, setPreview] = useState(null)
  const [pdfFormat, setPdfFormat] = useState('simple')
  const [pdfType, setPdfType] = useState('budget')
  const [treyder, setTreyder] = useState('simplificado')
  const originalUrl = useObjectUrl(original)
  const previewUrl = useObjectUrl(preview?.blob)
  const dirty = draft !== baseline
  const { cents, ready } = receivedSummary(draft)
  useLayoutEffect(() => {
    if (!dirty && !busy) return
    const guard = () => !busy && window.confirm('Hay cambios sin guardar. ¿Quieres salir?')
    const unload = (event) => { event.preventDefault(); event.returnValue = '' }
    leaveGuard.current = guard
    window.addEventListener('beforeunload', unload)
    return () => {
      if (leaveGuard.current === guard) leaveGuard.current = null
      window.removeEventListener('beforeunload', unload)
    }
  }, [busy, dirty, leaveGuard])
  const pdfData = draft.pdf?.dataUrl
  useEffect(() => {
    if (!pdfData) { setOriginal(null); return }
    let active = true
    fetch(pdfData).then((response) => response.blob()).then((blob) => {
      if (active) setOriginal(blob)
    }).catch(() => { if (active) setNotice('No se pudo abrir la copia del PDF original.') })
    return () => { active = false }
  }, [pdfData])

  function change(update) {
    setPreview(null)
    setDraft(update)
  }
  const edit = (key, value) => change((current) => ({ ...current, [key]: value }))
  const editLine = (id, patch) => change((current) => ({
    ...current, lines: current.lines.map((line) => line.id === id ? { ...line, ...patch } : line),
  }))

  async function importPdf(file) {
    if (!file || draft.pdf || busy) return
    if (file.size > MAX_PDF_BYTES) { setNotice('El PDF no puede superar los 10 MB. Puedes añadir partidas manualmente.'); return }
    setBusy(true)
    try {
      const buffer = await file.arrayBuffer()
      if (new TextDecoder().decode(buffer.slice(0, 5)) !== '%PDF-') throw new Error('Selecciona un archivo PDF válido.')
      const pdf = { name: file.name, dataUrl: await asDataUrl(new Blob([buffer], { type: 'application/pdf' })) }
      edit('pdf', pdf)
      const { client, address, lines } = await readMeasurements(buffer)
      change((current) => ({ ...current, client: current.client || client, address: current.address || address,
        lines: [...current.lines, ...lines] }))
      setNotice(lines.length ? `Partidas leídas: ${lines.length}. Revisa la obra y confirma el cliente.`
        : 'El PDF no contiene partidas que se puedan identificar. Puedes introducirlas a mano.')
    } catch (error) {
      setNotice(`${error.message || 'No se pudo interpretar el PDF'} Puedes introducir las partidas a mano.`)
    } finally { setBusy(false) }
  }

  async function run(action) {
    setBusy(true)
    setNotice('')
    try { await action() }
    catch (error) { setNotice(error.message || 'No se pudo completar la operación.') }
    finally { setBusy(false) }
  }

  async function recoverMeasurements() {
    const extracted = await readMeasurements(await original.arrayBuffer())
    let updated = 0
    const lines = draft.lines.map((line) => {
      if (!line.source || line.measurements || draft.lines.filter(({ code }) => code === line.code).length !== 1) return line
      const matches = extracted.lines.filter(({ code }) => code === line.code)
      if (matches.length !== 1 || !matches[0].measurements.length) return line
      const { measurements, source } = matches[0]
      updated++
      return { ...line, measurements: line.individualStarted
        ? measurements.map((item) => ({ ...item, price: line.price })) : measurements,
        source, review: line.review || Boolean(source.partialMismatch) }
    })
    if (updated) edit('lines', lines)
    setNotice(updated ? `Mediciones recuperadas en ${updated} partidas. Revisa y guarda el borrador.`
      : 'No se encontraron mediciones que se puedan asociar por código original.')
  }

  async function createPdf(share) {
    const { filename } = documentType(pdfType)
    const blob = buildBudgetPdf(draft, new Date(), pdfFormat, hizLogo, pdfType).output('blob')
    setPreview({ blob, filename })
    if (!share) return
    const file = new File([blob], filename, { type: 'application/pdf' })
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return }
      catch (error) { if (error.name === 'AbortError') return }
    }
    setNotice('Usa Descargar PDF para guardar y compartir el documento.')
  }

  return <main className="measurement-main budget-page">
    <div className="page-heading"><h1>Valorar mediciones recibidas</h1>
      <button className="saved-button" disabled={busy} onClick={() => {
        if (!leaveGuard.current || leaveGuard.current()) onBack()
      }}>Volver a presupuestos</button></div>
    <fieldset className="editor-fields" disabled={busy}>
      <section className="room-card budget-fields">
        <label className="field"><span>Cliente</span><input value={draft.client} onChange={(e) => edit('client', e.target.value)}/></label>
        <label className="field"><span>Obra</span><input value={draft.address} onChange={(e) => edit('address', e.target.value)}/></label>
        {!draft.pdf && <label className="field"><span>PDF de mediciones (opcional, hasta 10 MB)</span>
          <input type="file" accept=".pdf,application/pdf" onChange={(e) => {
            const file = e.target.files[0]
            e.target.value = ''
            importPdf(file)
          }}/></label>}
        {draft.pdf && <div><p>{draft.pdf.name}</p>{!pdfData && <p className="budget-warning">El PDF original aún no está disponible en este dispositivo.</p>}{originalUrl && <>
          <a className="saved-button" href={originalUrl} target="_blank" rel="noopener noreferrer">Ver PDF original</a>
          {' '}<a href={originalUrl} download={draft.pdf.name}>Descargar original</a>
          {draft.lines.some((line) => line.source && !line.measurements) && <button className="text-button"
            onClick={() => run(recoverMeasurements)}>Recuperar mediciones del PDF</button>}
        </>}</div>}
      </section>
      <div className="room-list received-lines">
        {draft.lines.map((line, index) => {
          const value = receivedValue(line)
          return <article className="budget-room" key={line.id}>
            <label className="budget-check"><input type="checkbox" checked={line.included}
              onChange={(e) => editLine(line.id, { included: e.target.checked })}/> Incluir partida {index + 1}</label>
            <div className="budget-fields">
              {Object.entries(fields).map(([key, label]) => <label key={key} className="field"><span>{label}</span>
                <input value={line[key]} inputMode={['quantity', 'price'].includes(key) ? 'decimal' : undefined}
                  onChange={(e) => editLine(line.id, { [key]: e.target.value })}/></label>)}
            </div>
            <details className="received-description"><summary>Descripción completa</summary>
              <label className="field"><span>Descripción de la partida</span><textarea rows={4} value={line.description}
                onChange={(e) => editLine(line.id, { description: e.target.value })}/></label>
            </details>
            {line.source && <details className="received-description"><summary>Texto original · página {line.source.page} del archivo</summary>
              <pre>{line.source.text}</pre></details>}
            <Measurements line={line} onChange={(patch) => editLine(line.id, patch)}/>
            {line.source?.partialMismatch && <p className="budget-warning">Los parciales extraídos suman {line.source.extractedSum}
              {' '}y la cantidad final original es {line.source.originalTotal}. Contrasta las mediciones con el PDF.</p>}
            <div className="received-line-actions">
              <strong>{value.valid ? money.format(value.cents / 100) : 'Importe pendiente'}</strong>
              {line.review && <span className="budget-warning">Pendiente de revisión</span>}
              {line.review && <button className="saved-button" onClick={() => editLine(line.id, { review: false })}>Marcar como revisada</button>}
              <button className="text-button" onClick={() => {
                if (window.confirm('¿Eliminar esta partida del borrador?')) edit('lines', draft.lines.filter(({ id }) => id !== line.id))
              }}>Eliminar partida {index + 1}</button>
            </div>
          </article>
        })}
        <button className="saved-button" onClick={() => edit('lines', [...draft.lines, newReceivedLine()])}>Añadir partida manual</button>
      </div>
    </fieldset>
    <section className="save-bar budget-total" aria-label="Total del presupuesto">
      <div><div><strong>{money.format(cents / 100)}</strong> sin IVA</div>
        {!ready && <p className="budget-warning">Total provisional. Completa cliente, obra y partidas incluidas para generar documentos.</p>}
        {notice && <p className="notice" role="status">{notice}</p>}
      </div>
      <div className="save-actions">
        <label className="field"><span>Tipo de documento</span><select value={pdfType} onChange={(e) => { setPdfType(e.target.value); setPreview(null) }}>
          {Object.entries(DOCUMENT_TYPES).map(([key, value]) => <option key={key} value={key}>{value.title}</option>)}
        </select></label>
        <label className="field"><span>Formato del PDF</span><select value={pdfFormat} onChange={(e) => { setPdfFormat(e.target.value); setPreview(null) }}>
          <option value="simple">Simplificado</option><option value="detailed">Detallado</option>
        </select></label>
        <button className="saved-button" disabled={!ready || busy} onClick={() => run(() => createPdf(false))}>Generar PDF</button>
        <button className="saved-button" disabled={!ready || busy} onClick={() => run(() => createPdf(true))}>Compartir PDF</button>
        <label className="field"><span>Formato para Treyder</span><select value={treyder} onChange={(e) => setTreyder(e.target.value)}>
          {Object.keys(TREYDER_FORMATS).map((key) => <option key={key} value={key}>{key === 'simplificado' ? 'Simplificado' : 'Detallado'}</option>)}
        </select></label>
        <button className="saved-button" disabled={!ready || busy} onClick={() => run(async () => {
          const result = await exportTreyder(draft, treyder)
          setNotice(`Partidas: ${result.rows.length}. Filas de importación: ${result.firstRow}–${result.lastRow}. Total sin IVA: ${money.format(result.total / 100)}.`)
        })}>Exportar a Treyder</button>
        <button className="primary-button" disabled={!dirty || busy} onClick={() => run(async () => {
          const saved = await onSave({ ...draft, updatedAt: new Date().toISOString() })
          setDraft(saved)
          setBaseline(saved)
          setNotice('Borrador guardado en este dispositivo.')
        })}>Guardar borrador</button>
      </div>
    </section>
    {previewUrl && preview && <section className="room-card budget-pdf">
      <div className="save-actions"><a className="saved-button" href={previewUrl} target="_blank" rel="noopener noreferrer">Ver PDF</a>
        <a className="saved-button" href={previewUrl} download={preview.filename}>Descargar PDF</a></div>
    </section>}
  </main>
}
