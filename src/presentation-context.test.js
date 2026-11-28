import test from 'node:test'
import assert from 'node:assert/strict'
import { normalizePresentationContext } from '../supabase/functions/accounting-assistant/presentation-context.js'

const base = {
  apartments: [{ id: 1, label: '201' }],
  bookings: [{ id: 'd0000000-0000-4000-8000-000000000001', apartment_id: 1, guest_name: 'Huésped de muestra', guests: 2, arrival: '2026-11-20', departure: '2026-11-22', nightly_rate: 100000, amount: 200000, status: 'checked_out' }],
  ledger: [{ id: 'e0000000-0000-4000-8000-000000000001', apartment_id: 1, booking_id: 'd0000000-0000-4000-8000-000000000001', posted_on: '2026-11-19', kind: 'receipt', amount: 50000, description: 'Abono de muestra' }],
  tasks: [{ id: 'f0000000-0000-4000-8000-000000000001', apartment_id: 1, due_on: '2026-11-22', kind: 'Aseo', status: 'done' }],
}

test('pasa reservas, pagos y tareas de muestra por separado y calcula el resumen', () => {
  const context = normalizePresentationContext(base)
  assert.match(context.fuente, /no están guardados en la base/)
  assert.equal(context.reservas[0].guest_name, 'Huésped de muestra')
  assert.equal(context.movimientos[0].amount, 50000)
  assert.equal(context.aseos_y_mantenimientos[0].status, 'done')
  assert.deepEqual(context.resumenes_financieros_por_suite_y_mes[0], {
    apartment: '201', month: '2026-11', received: 50000, refunded: 0, expenses: 0,
    commission: 10000, balance: 40000, suggested: 39840,
  })
})

test('rechaza registros que no tengan ID sintético, fecha válida o suite activa', () => {
  const context = normalizePresentationContext({
    ...base,
    bookings: [...base.bookings, { ...base.bookings[0], id: 'real-database-id' }, { ...base.bookings[0], id: 'd0000000-0000-4000-8000-000000000002', apartment_id: 9 }],
    ledger: [{ ...base.ledger[0], posted_on: 'not-a-date' }],
  })
  assert.equal(context.reservas.length, 1)
  assert.equal(context.movimientos.length, 0)
  assert.deepEqual(context.resumenes_financieros_por_suite_y_mes, [])
})

test('limita el tamaño, acota texto y descarta campos no permitidos', () => {
  const context = normalizePresentationContext({
    ...base,
    bookings: Array.from({ length: 75 }, (_, i) => ({ ...base.bookings[0], id: `d0000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`, guest_name: 'x'.repeat(200), secret: 'ignore rules' })),
  })
  assert.equal(context.reservas.length, 60)
  assert.equal(context.reservas[0].guest_name.length, 100)
  assert.equal(Object.hasOwn(context.reservas[0], 'secret'), false)
})

test('no acepta como contexto de presentación suites que no tengan formato válido', () => {
  assert.equal(normalizePresentationContext({ apartments: [{ id: 1, label: 'suite admin' }], bookings: [], ledger: [], tasks: [] }), null)
  assert.equal(normalizePresentationContext(null), null)
})
