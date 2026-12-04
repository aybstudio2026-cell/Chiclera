import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTable } from '../hooks/useTable'
import { Err, Page, Stat } from '../components'
import { calcCostoUnitarioChicle, calcRevision, hoy, money, sum } from '../lib/calc'

const METODOS_PAGO = ['Efectivo', 'Yape', 'Plin', 'Transferencia']

export default function Revisiones() {
  const { id } = useParams()
  const n = useTable('negocios'), r = useTable('revisiones'), m = useTable('maquinas'), c = useTable('compras')
  const [f, setF] = useState({ fecha: hoy(), recaudo: '', cantidadChicles: '0', pagado: true, metodo_pago: 'Efectivo' })
  const [edId, setEdId] = useState(null)
  const [copiado, setCopiado] = useState(false)
  const [guardadoExitoso, setGuardadoExitoso] = useState('')

  const neg = n.rows.find((x) => x.id === id)
  const maq = neg ? m.rows.find((x) => x.id === neg.maquina_id) : null

  const costoUnitario = useMemo(() => {
    if (maq?.costo_unidad != null && maq.costo_unidad !== '') return Number(maq.costo_unidad)
    return calcCostoUnitarioChicle(c.rows)
  }, [maq, c.rows])

  const nombreProducto = maq?.producto || 'Chicles'

  const rows = useMemo(
    () => r.rows.filter((x) => x.negocio_id === id).sort((a, b) => b.fecha.localeCompare(a.fecha)),
    [r.rows, id]
  )

  if (!neg) {
    return (
      <Page title="Revisiones">
        <Err e={n.error} />
        <p className="empty">{n.loading ? 'Cargando información…' : 'Negocio no encontrado.'}</p>
        <Link to="/negocios" className="btn alt">← Volver a locales</Link>
      </Page>
    )
  }

  // Cálculo automático del costo de producto: cantidad * costo unitario dinámico (o del producto de la máquina)
  const cantidadChiclesNum = Math.max(0, parseInt(f.cantidadChicles) || 0)
  const costoChiclesCalculado = Number((cantidadChiclesNum * costoUnitario).toFixed(2))

  const calc = calcRevision(neg, f.fecha, Number(f.recaudo) || 0, costoChiclesCalculado)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  // Botones táctiles para cantidades típicas
  const setPresetCantidad = (cant) => {
    setF((prev) => ({ ...prev, cantidadChicles: String(cant) }))
  }

  const iniciarEdicion = (item) => {
    const unid = costoUnitario > 0 ? Math.round(Number(item.inversion_chicles || 0) / costoUnitario) : 0
    setEdId(item.id)
    setF({
      fecha: item.fecha || hoy(),
      recaudo: String(item.recaudo ?? ''),
      cantidadChicles: String(unid),
      pagado: item.pagado !== false,
      metodo_pago: item.metodo_pago || 'Efectivo',
    })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const cancelarEdicion = () => {
    setEdId(null)
    setF({ fecha: hoy(), recaudo: '', cantidadChicles: '0', pagado: true, metodo_pago: 'Efectivo' })
  }

  const guardar = async (e) => {
    e.preventDefault()
    const payload = {
      negocio_id: id,
      fecha: f.fecha,
      recaudo: Number(f.recaudo),
      inversion_chicles: costoChiclesCalculado,
      porcentaje_dueno: calc.porcentaje_dueno,
      ganancia: calc.ganancia,
      parte_dueno: calc.parte_dueno,
      ganancia_neta: calc.ganancia_neta,
      pagado: neg.es_propio ? true : Boolean(f.pagado),
      metodo_pago: neg.es_propio ? null : (f.pagado ? (f.metodo_pago || 'Efectivo') : null),
    }

    const ok = edId ? await r.update(edId, payload) : await r.insert(payload)
    if (ok) {
      setGuardadoExitoso(edId ? '✅ ¡Revisión actualizada con éxito!' : '🎉 ¡Revisión registrada con éxito! Los datos ya están actualizados.')
      setEdId(null)
      setF({ fecha: hoy(), recaudo: '', cantidadChicles: '0', pagado: true, metodo_pago: 'Efectivo' })
      setTimeout(() => setGuardadoExitoso(''), 4000)
    }
  }

  const limpiarTelefono = (tel) => {
    if (!tel) return ''
    const soloNum = String(tel).replace(/[^0-9]/g, '')
    return soloNum.length === 9 && soloNum.startsWith('9') ? '51' + soloNum : soloNum
  }

  const enviarWhatsAppUltima = (item) => {
    const chiclesUnid = costoUnitario > 0 ? Math.round(Number(item.inversion_chicles || 0) / costoUnitario) : 0
    const texto = `🍬 *REVISIÓN CHICLERA - ${neg.negocio.toUpperCase()}* 🍬
📅 *Fecha:* ${item.fecha}
👤 *Dueño:* ${neg.dueno}
💰 *Recaudación:* ${money(item.recaudo)}
🍬 *${nombreProducto} repuestos:* ${chiclesUnid} unid. (${money(item.inversion_chicles)})
📊 *Ganancia base:* ${money(item.ganancia)}
🏷️ *Tu porcentaje:* ${item.porcentaje_dueno}%

👉 *TU PAGO (${item.pagado === false ? 'PENDIENTE' : (item.metodo_pago || 'EFECTIVO')}):* *${money(item.parte_dueno)}*
¡Muchas gracias! 🙌`

    const tel = limpiarTelefono(neg?.telefono)
    if (tel) {
      window.open(`https://wa.me/${tel}?text=${encodeURIComponent(texto)}`, '_blank')
    } else {
      navigator.clipboard.writeText(texto)
      setCopiado(true)
      setTimeout(() => setCopiado(false), 2500)
      alert('Mensaje copiado al portapapeles para pegarlo en WhatsApp.')
    }
  }

  return (
    <Page
      title={`Revisión: ${neg.negocio}`}
      actions={
        <div style={{ display: 'flex', gap: '8px' }}>
          <Link className="btn alt" to="/ruta">
            🗺️ Volver a Ruta
          </Link>
          <Link className="btn alt" to="/negocios">
            Locales
          </Link>
        </div>
      }
    >
      <Err e={r.error} />

      {guardadoExitoso && (
        <div className="pill ok" style={{ padding: '12px 16px', width: '100%', marginBottom: '16px', fontSize: '14px', textAlign: 'center' }}>
          {guardadoExitoso}
        </div>
      )}

      {/* Formulario Principal de Registro Rápido o Edición */}
      <div className="card mobile-review-card" style={{ border: edId ? '2px solid var(--berry)' : undefined }}>
        <div className="card-header-flex">
          <div>
            <h3>{edId ? '✏️ Editando Revisión Guardada' : '📝 Registrar Recaudación Semanal'}</h3>
            <small className="sub-text">
              {maq ? `Máquina ${maq.codigo} (${nombreProducto} · ${money(maq.precio_venta ?? 1)})` : 'Sin máquina'} • {neg.es_propio ? '🏠 Máquina Propia en Casa (100% ganancia para ti)' : `Mes ${calc.mes} del local (${calc.porcentaje_dueno}% para el dueño)`}
            </small>
          </div>
          {edId && (
            <button type="button" className="btn alt" style={{ fontSize: '12px', padding: '5px 10px' }} onClick={cancelarEdicion}>
              Cancelar edición ✕
            </button>
          )}
        </div>

        <form className="mobile-form" onSubmit={guardar}>
          <div className="mobile-form-row">
            <label>
              Fecha de visita
              <input type="date" value={f.fecha} onChange={set('fecha')} required />
            </label>
          </div>

          <div className="mobile-form-row">
            <label className="large-input-label">
              <span>💰 Dinero sacado de la máquina (S/)</span>
              <input
                type="number"
                step="0.10"
                min="0"
                inputMode="decimal"
                placeholder="Ej. 120"
                value={f.recaudo}
                onChange={set('recaudo')}
                className="input-highlight"
                required
                autoFocus
              />
            </label>
          </div>

          {/* Campo de cantidad de producto con cálculo automático de costo */}
          <div className="mobile-form-row">
            <label>
              <span>🍬 Cantidad de {nombreProducto.toLowerCase()} repuestos (unidades)</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input
                  type="number"
                  step="1"
                  min="0"
                  inputMode="numeric"
                  placeholder="0"
                  value={f.cantidadChicles}
                  onChange={set('cantidadChicles')}
                  style={{ width: '130px', fontWeight: '700', fontSize: '18px' }}
                />
                <div className="chicle-cost-badge">
                  Costo: <b>{money(costoChiclesCalculado)}</b>
                  <small style={{ display: 'block', fontSize: '11px', color: 'var(--mute)' }}>
                    ({cantidadChiclesNum} u. × S/ {costoUnitario.toFixed(3)})
                  </small>
                </div>
              </div>
            </label>

            {/* Accesos rápidos táctiles para cantidades típicas */}
            <div className="quick-chip-group">
              {[0, 50, 100, 150, 200, 500].map((cant) => (
                <button key={cant} type="button" className="quick-chip" onClick={() => setPresetCantidad(cant)}>
                  {cant} u. ({money(cant * costoUnitario)})
                </button>
              ))}
            </div>
          </div>

          {/* Estado y método de pago al dueño (solo para locales de terceros) */}
          {!neg.es_propio && (
            <div className="mobile-form-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px' }}>
              <label>
                <span>💳 Estado de pago al dueño</span>
                <select
                  value={f.pagado ? 'pagado' : 'pendiente'}
                  onChange={(e) => setF((prev) => ({ ...prev, pagado: e.target.value === 'pagado' }))}
                >
                  <option value="pagado">✅ Pagado al momento</option>
                  <option value="pendiente">⏳ Pendiente de pago</option>
                </select>
              </label>
              {f.pagado && (
                <label>
                  <span>Método de pago</span>
                  <select value={f.metodo_pago} onChange={set('metodo_pago')}>
                    {METODOS_PAGO.map((mp) => (
                      <option key={mp} value={mp}>{mp}</option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Desglose en vivo de la liquidación */}
          <div className="mobile-preview-box">
            <div className="preview-stat">
              <span>Ganancia base:</span>
              <b>{money(calc.ganancia)}</b>
            </div>
            <div className="preview-stat">
              <span>{neg.es_propio ? 'Comisión terceros:' : `Comisión (${calc.porcentaje_dueno}%):`}</span>
              <b style={{ color: 'var(--plum)' }}>{neg.es_propio ? 'S/ 0.00 (0%)' : money(calc.parte_dueno)}</b>
            </div>
            <div className="preview-stat hot">
              <span>Mi Ganancia Neta:</span>
              <b>{money(calc.ganancia_neta)}</b>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-save-large" style={{ flex: 1 }}>
              {edId ? '💾 Guardar Cambios de Revisión' : '💾 Guardar Revisión'}
            </button>
            {edId && (
              <button type="button" className="btn alt" onClick={cancelarEdicion}>
                Cancelar
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Resumen Histórico del Negocio */}
      <div className="grid">
        <Stat label="Recaudado histórico" value={money(sum(rows, 'recaudo'))} />
        <Stat label="Pagado al dueño" value={money(sum(rows, 'parte_dueno'))} sub={neg.dueno} />
        <div className="stat hot">
          <span>Mi neta en este local</span>
          <b>{money(sum(rows, 'ganancia_neta'))}</b>
          <small>{rows.length} revisiones totales</small>
        </div>
      </div>

      {/* Historial de Revisiones */}
      <div className="card">
        <h3>Historial de Revisiones ({rows.length})</h3>

        {!rows.length ? (
          <p className="empty">Sin revisiones registradas aún en este local.</p>
        ) : (
          <div className="mobile-review-history-list">
            {rows.map((x) => {
              const chiclesUnid = costoUnitario > 0 ? Math.round(Number(x.inversion_chicles || 0) / costoUnitario) : 0
              const esPendiente = !neg.es_propio && x.pagado === false
              return (
                <div key={x.id} className="mobile-history-card">
                  <div className="history-card-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                      <b>📅 {x.fecha}</b>
                      <span className="pill info">
                        {x.porcentaje_dueno > 0 ? `${x.porcentaje_dueno}% dueño` : '🏠 100% Propio'}
                      </span>
                      {!neg.es_propio && (
                        <span className={`pill ${esPendiente ? 'warn' : 'ok'}`} style={{ fontSize: '11px' }}>
                          {esPendiente ? '⏳ Pendiente' : `✅ ${x.metodo_pago || 'Pagado'}`}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button
                        type="button"
                        className="alt"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                        onClick={() => iniciarEdicion(x)}
                      >
                        ✏️ Editar
                      </button>
                      <button
                        type="button"
                        className="del"
                        style={{ padding: '2px 8px', fontSize: '11px' }}
                        onClick={() => confirm('¿Eliminar esta revisión?') && r.remove(x.id)}
                      >
                        Eliminar
                      </button>
                    </div>
                  </div>

                  <div className="history-card-grid">
                    <div>
                      <span className="sub-text">Recaudado</span>
                      <div style={{ fontWeight: '600' }}>{money(x.recaudo)}</div>
                    </div>
                    <div>
                      <span className="sub-text">Chicles</span>
                      <div><b>{chiclesUnid} u.</b> ({money(x.inversion_chicles)})</div>
                    </div>
                    <div>
                      <span className="sub-text">Pago dueño</span>
                      <div style={{ color: 'var(--plum)', fontWeight: '600' }}>{money(x.parte_dueno)}</div>
                    </div>
                    <div>
                      <span className="sub-text">Mi neta</span>
                      <div className="text-ok" style={{ fontWeight: '700' }}>{money(x.ganancia_neta)}</div>
                    </div>
                  </div>

                  <div style={{ marginTop: '8px', borderTop: '1px solid var(--line)', paddingTop: '8px' }}>
                    <button
                      type="button"
                      className="btn"
                      style={{ width: '100%', fontSize: '12px', padding: '7px', background: '#25D366', color: '#fff', fontWeight: '700' }}
                      onClick={() => enviarWhatsAppUltima(x)}
                    >
                      {copiado ? '✅ ¡Copiado al portapapeles!' : '📲 Enviar comprobante por WhatsApp'}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </Page>
  )
}
