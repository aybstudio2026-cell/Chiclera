export const CHICLES_BOLSA = 500
export const COSTO_BOLSA = 90
export const COSTO_MAQUINA = 310
export const PRECIO_CHICLE = 1
export const SEMANAS_MES = 4.33
export const COSTO_UNITARIO_CHICLE = COSTO_BOLSA / CHICLES_BOLSA // S/ 0.18 por chicle (fallback)

export const PRODUCTOS_MAQUINA = [
  { id: 'Chicles', label: '🍬 Chicles', precioDefault: 1.0, costoDefault: null },
  { id: 'Pelotas saltarinas', label: '🏀 Pelotas saltarinas', precioDefault: 2.0, costoDefault: 0.55 },
  { id: 'Cápsulas con juguetes', label: '🥚 Cápsulas con juguetes', precioDefault: 2.0, costoDefault: 0.70 },
  { id: 'Caramelos', label: '🍭 Caramelos / Grageas', precioDefault: 1.0, costoDefault: 0.20 },
  { id: 'Otro', label: '🎁 Otro producto', precioDefault: 1.0, costoDefault: null },
]

export const money = (n) => 'S/ ' + (Number(n) || 0).toFixed(2)
export const sum = (rows, k) => rows.reduce((a, r) => a + (Number(r[k]) || 0), 0)

// Costo promedio ponderado real por chicle según las compras registradas (fallback: S/ 0.18)
export function calcCostoUnitarioChicle(comprasRows = []) {
  const lotes = comprasRows.filter((x) => x.tipo === 'chicles')
  if (!lotes.length) return COSTO_UNITARIO_CHICLE
  let totalCosto = 0
  let totalUnidades = 0
  for (const x of lotes) {
    const u = (x.unidades != null && Number(x.unidades) > 0)
      ? Number(x.unidades)
      : (Number(x.cantidad) > 50 ? Number(x.cantidad) : (Number(x.cantidad) || 0) * CHICLES_BOLSA)
    if (u > 0) {
      totalUnidades += u
      totalCosto += Number(x.costo_total) || 0
    }
  }
  return totalUnidades > 0 ? totalCosto / totalUnidades : COSTO_UNITARIO_CHICLE
}

// Mes actual y mes anterior en formato YYYY-MM (hora Lima)
export const mesActual = () => hoy().slice(0, 7)
export const mesAnterior = () => {
  const [y, m] = mesActual().split('-').map(Number)
  const d = new Date(y, m - 2, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Fecha actual exacta en hora local de Lima, Perú (America/Lima UTC-5)
export const hoy = (date = new Date()) => {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Lima',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(date)
  } catch (e) {
    const d = new Date(date)
    const offset = d.getTimezoneOffset() * 60000
    return new Date(d.getTime() - offset).toISOString().slice(0, 10)
  }
}

// Mes del negocio (1, 2, 3...) contado desde la instalación, en bloques de 30 días
export const mesNegocio = (instalacion, fecha = hoy()) =>
  Math.max(1, Math.floor((new Date(fecha) - new Date(instalacion)) / 864e5 / 30) + 1)

// 1er mes 10%, 2do 15%, 3ro en adelante 20%
export const pctDueno = (mes) => (mes <= 1 ? 10 : mes === 2 ? 15 : 20)

export function calcRevision(negocio, fecha, recaudo, inversion) {
  const mes = mesNegocio(negocio?.fecha_instalacion || hoy(), fecha)
  // Si el local es propio (máquina en casa / venta directa), la comisión a terceros es 0%
  const porcentaje_dueno = negocio?.es_propio ? 0 : pctDueno(mes)
  const ganancia = recaudo - inversion
  const parte_dueno = Math.max(0, ganancia) * porcentaje_dueno / 100
  const ganancia_neta = ganancia - parte_dueno
  return { mes, porcentaje_dueno, ganancia, parte_dueno, ganancia_neta }
}
