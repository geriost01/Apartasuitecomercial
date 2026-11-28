const isDate = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
const isDemoId = (value, prefix) => typeof value === 'string' && new RegExp(`^${prefix}0000000-0000-4000-8000-\\d{12}$`).test(value)
const safeText = (value, limit = 120) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const safeAmount = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 0 && Number(value) <= 1_000_000_000 ? Number(value) : 0

/** Accept only bounded, explicitly synthetic presentation rows from the admin UI. */
export function normalizePresentationContext(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const apartments = Array.isArray(raw.apartments)
    ? raw.apartments.slice(0, 24).filter((unit) => Number.isSafeInteger(unit?.id) && typeof unit?.label === 'string' && /^\d{3}$/.test(unit.label)).map(({ id, label }) => ({ id, label }))
    : []
  const unitIds = new Set(apartments.map((unit) => unit.id))
  if (!apartments.length) return null

  const bookings = (Array.isArray(raw.bookings) ? raw.bookings : []).slice(0, 60)
    .filter((row) => isDemoId(row?.id, 'd') && unitIds.has(row?.apartment_id) && isDate(row.arrival) && isDate(row.departure) && row.arrival < row.departure)
    .map((row) => ({
      id: row.id,
      apartment_id: row.apartment_id,
      apartment: apartments.find((unit) => unit.id === row.apartment_id)?.label,
      guest_name: safeText(row.guest_name, 100),
      guests: Math.min(100, Math.max(1, Number(row.guests) || 1)),
      arrival: row.arrival,
      departure: row.departure,
      nightly_rate: safeAmount(row.nightly_rate),
      amount: safeAmount(row.amount),
      channel: safeText(row.channel, 40),
      status: ['confirmed', 'checked_in', 'checked_out', 'cancelled'].includes(row.status) ? row.status : 'confirmed',
    }))
  const bookingIds = new Set(bookings.map((row) => row.id))
  const ledger = (Array.isArray(raw.ledger) ? raw.ledger : []).slice(0, 180)
    .filter((row) => isDemoId(row?.id, 'e') && unitIds.has(row?.apartment_id) && isDate(row.posted_on))
    .map((row) => ({
      id: row.id,
      apartment_id: row.apartment_id,
      apartment: apartments.find((unit) => unit.id === row.apartment_id)?.label,
      booking_id: bookingIds.has(row.booking_id) ? row.booking_id : null,
      posted_on: row.posted_on,
      kind: row.kind === 'receipt' ? 'receipt' : row.kind === 'refund' ? 'refund' : 'expense',
      amount: safeAmount(row.amount),
      description: safeText(row.description),
      category: safeText(row.category, 40),
      payment_method: safeText(row.payment_method, 40),
      channel_fee: safeAmount(row.channel_fee),
      withheld: safeAmount(row.withheld),
      is_presentation: true,
    }))
  const tasks = (Array.isArray(raw.tasks) ? raw.tasks : []).slice(0, 60)
    .filter((row) => isDemoId(row?.id, 'f') && unitIds.has(row?.apartment_id) && isDate(row.due_on))
    .map((row) => ({
      id: row.id,
      apartment_id: row.apartment_id,
      apartment: apartments.find((unit) => unit.id === row.apartment_id)?.label,
      booking_id: bookingIds.has(row.booking_id) ? row.booking_id : null,
      due_on: row.due_on,
      kind: safeText(row.kind, 40),
      status: ['pending', 'done', 'cancelled'].includes(row.status) ? row.status : 'pending',
      is_presentation: true,
    }))

  const grouped = new Map()
  for (const row of ledger) {
    const key = `${row.apartment}:${row.posted_on.slice(0, 7)}`
    grouped.set(key, [...(grouped.get(key) || []), row])
  }
  const financialSummaries = [...grouped.entries()].map(([key, rows]) => {
    const [apartment, month] = key.split(':')
    const sum = (kind) => rows.filter((row) => row.kind === kind).reduce((total, row) => total + row.amount, 0)
    const received = sum('receipt')
    const refunded = sum('refund')
    const expenses = sum('expense')
    const commission = Math.round((received - refunded) / 5)
    const balance = received - refunded - expenses - commission
    return { apartment, month, received, refunded, expenses, commission, balance, suggested: Math.max(0, balance) - Math.round(Math.max(0, balance) * 4 / 1000) }
  })
  return {
    fuente: 'Datos de muestra para presentación; no están guardados en la base de datos',
    suites: apartments,
    reservas: bookings,
    movimientos: ledger,
    aseos_y_mantenimientos: tasks,
    resumenes_financieros_por_suite_y_mes: financialSummaries,
  }
}
