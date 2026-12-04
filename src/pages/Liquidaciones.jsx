import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTable } from '../hooks/useTable'
import { Err, Page, Stat } from '../components'
import { mesActual, mesAnterior, money, sum } from '../lib/calc'
import { exportToExcel } from '../lib/exportExcel'

const METODOS_PAGO = ['Efectivo', 'Yape', 'Plin', 'Transferencia']

export default function Liquidaciones() {
  const n = useTable('negocios'), r = useTable('revisiones'), m = useTable('maquinas')
  const [selectedNegocio, setSelectedNegocio] = useState('')
  const [filtroMes, setFiltroMes] = useState('todos')
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [reciboActivo, setReciboActivo] = useState(null)
  const [copiado, setCopiado] = useState(false)

  const negociosMap = useMemo(() => new Map(n.rows.map((x) => [x.id, x])), [n.rows])
  const maquinasMap = useMemo(() => new Map(m.rows.map((x) => [x.id, x])), [m.rows])

  const mesesDisponibles = useMemo(() => {
    const setMeses = new Set(r.rows.map((x) => x.fecha?.slice(0, 7)).filter(Boolean))
    return Array.from(setMeses).sort((a, b) => b.localeCompare(a))
  }, [r.rows])

  // Filtrar revisiones por negocio, mes y estado de pago
  const revisionesFiltradas = useMemo(() => {
    let lista = [...r.rows].sort((a, b) => b.fecha.localeCompare(a.fecha))
    if (selectedNegocio) {
      lista = lista.filter((x) => x.negocio_id === selectedNegocio)
    }
    if (filtroMes === 'este_mes') {
      const ym = mesActual()
      lista = lista.filter((x) => x.fecha?.startsWith(ym))
    } else if (filtroMes === 'mes_pasado') {
      const ym = mesAnterior()
      lista = lista.filter((x) => x.fecha?.startsWith(ym))
    } else if (filtroMes !== 'todos') {
      lista = lista.filter((x) => x.fecha?.startsWith(filtroMes))
    }
    if (filtroEstado === 'pendiente') {
      lista = lista.filter((x) => !negociosMap.get(x.negocio_id)?.es_propio && x.pagado === false)
    } else if (filtroEstado === 'pagado') {
      lista = lista.filter((x) => x.pagado !== false)
    }
    return lista
  }, [r.rows, selectedNegocio, filtroMes, filtroEstado, negociosMap])

  const toggleEstadoPago = async (rev) => {
    const estaPagado = rev.pagado !== false
    if (estaPagado) {
      await r.update(rev.id, { pagado: false, metodo_pago: null })
    } else {
      const metodo = prompt('Método de pago (Efectivo, Yape, Plin o Transferencia):', rev.metodo_pago || 'Efectivo')
      if (metodo === null) return
      await r.update(rev.id, { pagado: true, metodo_pago: metodo.trim() || 'Efectivo' })
    }
  }

  // Formato de texto para WhatsApp
  const generarTextoWhatsApp = (rev) => {
    const neg = negociosMap.get(rev.negocio_id)
    const maq = maquinasMap.get(neg?.maquina_id)
    return `🍬 *LIQUIDACIÓN DE MÁQUINA CHICLERA* 🍬
📅 *Fecha:* ${rev.fecha}
🏪 *Local:* ${neg?.negocio || 'Negocio'}
👤 *Titular:* ${neg?.dueno || 'Dueño'}
🎰 *Máquina:* ${maq?.codigo || 'CH001'}

-----------------------------
💰 *Recaudación de la máquina:* ${money(rev.recaudo)}
🍬 *Costo chicles repuestos:* ${money(rev.inversion_chicles)}
📊 *Ganancia base a repartir:* ${money(rev.ganancia)}
🏷️ *Tu porcentaje comisional:* ${rev.porcentaje_dueno}%

👉 *MONTO PAGADO A TU FAVOR:* *${money(rev.parte_dueno)}*
-----------------------------
¡Muchas gracias por la colaboración y por cuidar la máquina! 🙌`
  }

  const limpiarTelefono = (tel) => {
    if (!tel) return ''
    const soloNum = String(tel).replace(/[^0-9]/g, '')
    if (soloNum.length === 9 && soloNum.startsWith('9')) {
      return '51' + soloNum
    }
    return soloNum
  }

  // Enviar mensaje directamente por WhatsApp
  const enviarPorWhatsApp = (rev) => {
    const neg = negociosMap.get(rev.negocio_id)
    const texto = generarTextoWhatsApp(rev)
    let tel = limpiarTelefono(neg?.telefono)
    if (!tel) {
      const ingresado = prompt(
        `El negocio "${neg?.negocio || ''}" no tiene teléfono registrado.\nIngresa el número de WhatsApp (ej. 987654321):`,
        ''
      )
      if (!ingresado) {
        navigator.clipboard.writeText(texto)
        alert('Mensaje copiado al portapapeles para pegarlo directamente en WhatsApp.')
        return
      }
      tel = limpiarTelefono(ingresado)
    }
    const url = `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`
    window.open(url, '_blank')
  }

  // Copiar mensaje para WhatsApp
  const copiarParaWhatsApp = (rev) => {
    const texto = generarTextoWhatsApp(rev)
    navigator.clipboard.writeText(texto)
    setCopiado(true)
    setTimeout(() => setCopiado(false), 2500)
  }

  // Exportar a Excel
  const exportarLiquidacionesExcel = () => {
    const headers = [
      { key: 'fecha', label: 'Fecha' },
      { key: 'negocio', label: 'Negocio', transform: (_, row) => negociosMap.get(row.negocio_id)?.negocio || '—' },
      { key: 'dueno', label: 'Dueño / Titular', transform: (_, row) => negociosMap.get(row.negocio_id)?.dueno || '—' },
      { key: 'telefono', label: 'Teléfono', transform: (_, row) => negociosMap.get(row.negocio_id)?.telefono || '—' },
      { key: 'maquina', label: 'Máquina', transform: (_, row) => maquinasMap.get(negociosMap.get(row.negocio_id)?.maquina_id)?.codigo || '—' },
      { key: 'recaudo', label: 'Recaudado (S/)', transform: (v) => Number(v || 0).toFixed(2) },
      { key: 'inversion_chicles', label: 'Insumos Repuestos (S/)', transform: (v) => Number(v || 0).toFixed(2) },
      { key: 'ganancia', label: 'Ganancia Base (S/)', transform: (v) => Number(v || 0).toFixed(2) },
      { key: 'porcentaje_dueno', label: '% Dueño', transform: (v) => `${v}%` },
      { key: 'parte_dueno', label: 'Pago a Dueño (S/)', transform: (v) => Number(v || 0).toFixed(2) },
      { key: 'pagado', label: 'Estado Pago', transform: (v, row) => negociosMap.get(row.negocio_id)?.es_propio ? 'Propio' : (v === false ? 'Pendiente' : 'Pagado') },
      { key: 'metodo_pago', label: 'Método Pago', transform: (v) => v || '—' },
      { key: 'ganancia_neta', label: 'Mi Ganancia Neta (S/)', transform: (v) => Number(v || 0).toFixed(2) },
    ]
    exportToExcel({
      filename: selectedNegocio ? `liquidaciones_${negociosMap.get(selectedNegocio)?.negocio || 'local'}` : 'liquidaciones_chiclecontrol',
      headers,
      rows: revisionesFiltradas,
    })
  }

  const revisionesConComision = useMemo(
    () => revisionesFiltradas.filter((x) => !negociosMap.get(x.negocio_id)?.es_propio && Number(x.porcentaje_dueno) > 0),
    [revisionesFiltradas, negociosMap]
  )
  const totalPagado = sum(revisionesConComision.filter((x) => x.pagado !== false), 'parte_dueno')
  const totalPendiente = sum(revisionesConComision.filter((x) => x.pagado === false), 'parte_dueno')
  const cantPendientes = revisionesConComision.filter((x) => x.pagado === false).length
  const totalRevisiones = revisionesConComision.length

  return (
    <Page
      title="Liquidaciones y Pagos a Dueños"
      actions={
        <button
          type="button"
          className="btn alt"
          style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          onClick={exportarLiquidacionesExcel}
          title="Descargar historial de liquidaciones en archivo Excel"
        >
          📥 Exportar a Excel
        </button>
      }
    >
      <Err e={n.error || r.error} />

      {/* Métricas clave de pagos */}
      <div className="grid">
        <Stat label="✅ Pagado a dueños" value={money(totalPagado)} sub={`${totalRevisiones - cantPendientes} liquidaciones pagadas`} />
        <div className={`stat ${cantPendientes > 0 ? 'stat-balance-neg' : ''}`}>
          <span>⏳ Pendiente por pagar</span>
          <b>{money(totalPendiente)}</b>
          <small>{cantPendientes > 0 ? `${cantPendientes} pagos pendientes a dueños` : 'Al día con todos los dueños'}</small>
        </div>
        <Stat label="Comisión promedio" value={money(totalRevisiones > 0 ? (totalPagado + totalPendiente) / totalRevisiones : 0)} sub="por visita con terceros" />
        <div className="stat hot">
          <span>Mi neta del periodo</span>
          <b>{money(sum(revisionesFiltradas, 'ganancia_neta'))}</b>
          <small>después de comisiones e insumos</small>
        </div>
      </div>

      {/* Modal / Vista de Recibo Detallado */}
      {reciboActivo && (
        <div className="card liquidacion-recibo-card">
          <div className="card-header-flex">
            <h3>🧾 Recibo de Liquidación Semanal</h3>
            <button type="button" className="alt" onClick={() => setReciboActivo(null)}>
              Cerrar recibo ✕
            </button>
          </div>

          <div className="recibo-box">
            <div className="recibo-header">
              <h2>CHICLECONTROL</h2>
              <p>Comprobante referencial de recaudación y pago de comisión</p>
              <div className="pill ok">Liquidación completada</div>
            </div>

            {(() => {
              const neg = negociosMap.get(reciboActivo.negocio_id)
              const maq = maquinasMap.get(neg?.maquina_id)
              return (
                <div className="recibo-body">
                  <div className="recibo-row">
                    <span>Fecha de visita:</span>
                    <b>{reciboActivo.fecha}</b>
                  </div>
                  <div className="recibo-row">
                    <span>Negocio:</span>
                    <b>{neg?.negocio || '—'}</b>
                  </div>
                  <div className="recibo-row">
                    <span>Dueño de local:</span>
                    <b>{neg?.dueno || '—'}</b>
                  </div>
                  <div className="recibo-row">
                    <span>Máquina de serie:</span>
                    <b>{maq?.codigo || '—'}</b>
                  </div>
                  <hr className="recibo-divider" />
                  <div className="recibo-row">
                    <span>Total monedas sacadas (Recaudo):</span>
                    <b>{money(reciboActivo.recaudo)}</b>
                  </div>
                  <div className="recibo-row">
                    <span>(-) Costo chicles repuestos:</span>
                    <span>{money(reciboActivo.inversion_chicles)}</span>
                  </div>
                  <div className="recibo-row subtotal">
                    <span>(=) Ganancia neta repartible:</span>
                    <b>{money(reciboActivo.ganancia)}</b>
                  </div>
                  <div className="recibo-row">
                    <span>% Acordado para el dueño:</span>
                    <b>{reciboActivo.porcentaje_dueno}%</b>
                  </div>
                  <div className="recibo-total-row">
                    <div>
                      <span>MONTO PAGADO AL DUEÑO:</span>
                      <h2>{money(reciboActivo.parte_dueno)}</h2>
                    </div>
                    <div style={{ textAlign: 'right' }}>
                      <span>Ganancia operador:</span>
                      <h3 style={{ color: 'var(--teal)' }}>{money(reciboActivo.ganancia_neta)}</h3>
                    </div>
                  </div>
                </div>
              )
            })()}

            <div className="recibo-actions noprint" style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn"
                style={{ background: '#25D366', color: '#fff', fontWeight: '700' }}
                onClick={() => enviarPorWhatsApp(reciboActivo)}
              >
                📲 Enviar directo por WhatsApp
              </button>
              <button
                type="button"
                className="btn alt"
                onClick={() => copiarParaWhatsApp(reciboActivo)}
              >
                {copiado ? '✅ ¡Copiado al portapapeles!' : '📋 Copiar texto'}
              </button>
              <button type="button" className="btn alt" onClick={() => window.print()}>
                🖨️ Imprimir ticket
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Historial de Liquidaciones */}
      <div className="card">
        <div className="card-header-flex">
          <div>
            <h3>Historial de Pagos y Comisiones</h3>
            <small className="sub-text">Cada pago corresponde a una revisión semanal realizada en local</small>
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <select value={filtroMes} onChange={(e) => setFiltroMes(e.target.value)} title="Filtrar por mes">
              <option value="todos">📅 Todo el historial</option>
              <option value="este_mes">📅 Este mes ({mesActual()})</option>
              <option value="mes_pasado">📅 Mes pasado ({mesAnterior()})</option>
              {mesesDisponibles
                .filter((ym) => ym !== mesActual() && ym !== mesAnterior())
                .map((ym) => (
                  <option key={ym} value={ym}>📅 {ym}</option>
                ))}
            </select>
            <select value={filtroEstado} onChange={(e) => setFiltroEstado(e.target.value)} title="Filtrar por estado de pago">
              <option value="todos">💳 Todos los estados</option>
              <option value="pendiente">⏳ Solo pendientes</option>
              <option value="pagado">✅ Solo pagados</option>
            </select>
            <select
              value={selectedNegocio}
              onChange={(e) => setSelectedNegocio(e.target.value)}
              title="Filtrar por negocio"
            >
              <option value="">🏪 Todos los negocios ({n.rows.length})</option>
              {n.rows.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.negocio} — {x.dueno}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!revisionesFiltradas.length ? (
          <p className="empty">No hay liquidaciones registradas para el filtro seleccionado.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Negocio</th>
                <th>Dueño</th>
                <th className="n">Recaudado</th>
                <th className="n">% Dueño</th>
                <th className="n">Comisión</th>
                <th>Estado Pago</th>
                <th className="n">Mi Ganancia</th>
                <th style={{ textAlign: 'center' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {revisionesFiltradas.map((x) => {
                const neg = negociosMap.get(x.negocio_id)
                const esPendiente = !neg?.es_propio && x.pagado === false
                return (
                  <tr key={x.id}>
                    <td>{x.fecha}</td>
                    <td><b>{neg?.negocio || '—'}</b></td>
                    <td>{neg?.dueno || '—'}</td>
                    <td className="n">{money(x.recaudo)}</td>
                    <td className="n">
                      {neg?.es_propio ? (
                        <span className="pill ok" style={{ fontSize: '10.5px' }}>0% Propio</span>
                      ) : (
                        `${x.porcentaje_dueno}%`
                      )}
                    </td>
                    <td className="n" style={{ color: 'var(--plum)', fontWeight: '700' }}>
                      {neg?.es_propio ? 'S/ 0.00' : money(x.parte_dueno)}
                    </td>
                    <td>
                      {neg?.es_propio ? (
                        <span className="pill info" style={{ fontSize: '10.5px' }}>🏠 Propio</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleEstadoPago(x)}
                          className={`pill ${esPendiente ? 'warn' : 'ok'}`}
                          style={{ fontSize: '11px', border: 'none', cursor: 'pointer' }}
                          title="Clic para cambiar entre Pagado y Pendiente"
                        >
                          {esPendiente ? '⏳ Pendiente' : `✅ ${x.metodo_pago || 'Pagado'}`}
                        </button>
                      )}
                    </td>
                    <td className="n text-ok">
                      <b>{money(x.ganancia_neta)}</b>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '5px', justifyContent: 'center' }}>
                        <button
                          type="button"
                          className="btn"
                          style={{
                            background: '#25D366',
                            color: '#fff',
                            padding: '4px 8px',
                            fontSize: '11.5px',
                            fontWeight: '600',
                            border: 'none',
                          }}
                          onClick={() => enviarPorWhatsApp(x)}
                          title="Enviar liquidación directamente por WhatsApp al dueño"
                        >
                          📲 WhatsApp
                        </button>
                        <button
                          type="button"
                          className="btn alt"
                          style={{ padding: '4px 8px', fontSize: '11.5px' }}
                          onClick={() => {
                            setReciboActivo(x)
                            window.scrollTo({ top: 0, behavior: 'smooth' })
                          }}
                          title="Ver detalle del ticket de liquidación"
                        >
                          🧾 Recibo
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </Page>
  )
}
