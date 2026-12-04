const money = amount => new Intl.NumberFormat('es-CO', { style:'currency', currency:'COP', maximumFractionDigits:0 }).format(amount)
const netPayment = row => (row.kind === 'receipt' ? 1 : row.kind === 'refund' ? -1 : 0) * Number(row.amount || 0) * (row.reversal_of ? -1 : 1)

function figures(bookings, ledger, charges, month) {
  const monthBookings = bookings.filter(row => row.arrival?.slice(0, 7) === month && !['cancelled', 'blocked'].includes(row.status))
  const bookingIds = new Set(monthBookings.map(row => row.id))
  const received = ledger.filter(row => row.posted_on?.slice(0, 7) === month).reduce((total, row) => total + netPayment(row), 0)
  const lodging = monthBookings.reduce((total, row) => total + Number(row.amount || 0), 0)
  const extras = charges.filter(row => bookingIds.has(row.booking_id) && !row.voided_at).reduce((total, row) => total + Number(row.quantity || 0) * Number(row.unit_price || 0), 0)
  const paidForStays = ledger.filter(row => bookingIds.has(row.booking_id)).reduce((total, row) => total + netPayment(row), 0)
  return { received, outstanding: Math.max(0, lodging + extras - paidForStays), stays: monthBookings.length }
}

export function answerMonthlyCashQuestion(question, real, presentation) {
  const normalized = String(question || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const simpleIncomeQuestion = /^(?:¿\s*)?que ingresos (?:hubo|hay|tuvimos) este mes\??\s*$/.test(normalized.trim())
  if (!simpleIncomeQuestion && (normalized.length > 400 || !/\b(este mes|mes actual)\b/.test(normalized) || !/\b(ingres\w*|dinero|cobro\w*|pago\w*)\b/.test(normalized) || !/\b(recibid\w*|cobrad\w*|real\w*)\b/.test(normalized) || !/\b(esperad\w*|pendient\w*|por cobrar|prometid\w*)\b/.test(normalized))) return null
  const month = real.fecha_hoy.slice(0, 7)
  const live = figures(real.reservas, real.movimientos, real.consumos_de_huespedes, month)
  const demo = presentation ? figures(presentation.reservas, presentation.movimientos, [], month) : null
  const partial = real.reservas.length >= real.limites.reservas || real.movimientos.length >= real.limites.movimientos || real.consumos_de_huespedes.length >= real.limites.demas_listas
  return `Datos reales (${month}): ${money(live.received)} recibidos netos en el mes; ${money(live.outstanding)} por cobrar de ${live.stays} ${live.stays === 1 ? 'reserva' : 'reservas'} con llegada este mes. Ese saldo incluye hospedaje y consumos vigentes, y descuenta pagos de esas reservas aunque se hayan recibido en otro mes. ${demo ? `Datos de presentación, separados y no guardados en la base: ${money(demo.received)} recibidos de muestra; ${money(demo.outstanding)} pendientes de muestra en ${demo.stays} ${demo.stays === 1 ? 'reserva' : 'reservas'} con llegada este mes.` : 'No se recibieron datos de presentación en esta consulta.'}${partial ? ' El historial alcanzó el límite de lectura; estas cifras pueden ser parciales.' : ''}`
}
