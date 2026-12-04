const signed = row => Number(row.amount || 0) * (row.reversal_of ? -1 : 1)
const dateDistance = (from, to) => Math.round((new Date(`${to}T12:00:00Z`) - new Date(`${from}T12:00:00Z`)) / 86400000)

export function cashCut(rows, period) {
  const selected = rows.filter(row => String(row.posted_on || '').startsWith(period))
  const methods = new Map()
  let refunds = 0, expenses = 0, payouts = 0
  for (const row of selected) {
    if (row.kind === 'receipt') {
      const method = row.payment_method || 'Sin método registrado'
      methods.set(method, (methods.get(method) || 0) + signed(row))
    } else if (row.kind === 'refund') refunds += signed(row)
    else if (row.kind === 'expense') expenses += signed(row)
    else if (row.kind === 'payout') payouts += signed(row)
  }
  const received = [...methods.values()].reduce((sum, amount) => sum + amount, 0)
  return { methods: [...methods.entries()].sort(([a], [b]) => a.localeCompare(b)), received, refunds, expenses, payouts, balance: received - refunds - expenses - payouts, count: selected.length }
}

export function stayMetrics(bookings, units, month) {
  const first = `${month}-01`
  const end = new Date(`${first}T12:00:00Z`)
  end.setUTCMonth(end.getUTCMonth() + 1)
  const last = end.toISOString().slice(0, 10)
  const capacity = Math.max(0, units.length * dateDistance(first, last))
  let occupied = 0, revenue = 0
  for (const row of bookings) {
    if (['cancelled', 'blocked'].includes(row.status)) continue
    const days = Math.max(0, dateDistance(row.arrival > first ? row.arrival : first, row.departure < last ? row.departure : last))
    if (!days) continue
    occupied += days
    const full = Math.max(1, dateDistance(row.arrival, row.departure))
    revenue += days * Number(row.amount || 0) / full
  }
  return { occupied, capacity, occupancy: capacity ? Math.round(occupied / capacity * 1000) / 10 : 0, adr: occupied ? Math.round(revenue / occupied) : 0, revpar: capacity ? Math.round(revenue / capacity) : 0 }
}
