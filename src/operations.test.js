import test from 'node:test'
import assert from 'node:assert/strict'
import { cashCut, stayMetrics } from './operations.js'

test('corte separa métodos, reembolsos y salidas; una reversión no duplica el ingreso', () => {
  const rows = [
    { posted_on:'2026-12-03', kind:'receipt', amount:100000, payment_method:'Efectivo' },
    { posted_on:'2026-12-03', kind:'receipt', amount:30000, payment_method:'Efectivo', reversal_of:'original' },
    { posted_on:'2026-12-03', kind:'receipt', amount:50000, payment_method:'Transferencia' },
    { posted_on:'2026-12-03', kind:'refund', amount:10000 },
    { posted_on:'2026-12-03', kind:'expense', amount:12000 },
    { posted_on:'2026-12-03', kind:'payout', amount:8000 },
    { posted_on:'2026-12-04', kind:'receipt', amount:90000 },
  ]
  assert.deepEqual(cashCut(rows, '2026-12-03'), { methods:[['Efectivo',70000],['Transferencia',50000]], received:120000, refunds:10000, expenses:12000, payouts:8000, balance:90000, count:6 })
  assert.equal(cashCut(rows, '2026-12').received, 210000)
})

test('métricas reparten la estancia que cruza de mes y excluyen cancelaciones', () => {
  const bookings = [
    { arrival:'2026-11-29', departure:'2026-12-03', amount:400000, status:'checked_out' },
    { arrival:'2026-12-10', departure:'2026-12-12', amount:600000, status:'cancelled' },
  ]
  assert.deepEqual(stayMetrics(bookings, [{id:1},{id:2}], '2026-12'), { occupied:2, capacity:62, occupancy:3.2, adr:100000, revpar:3226 })
})

test('una ocupación pequeña no se presenta como cero', () => {
  const result = stayMetrics([{ arrival:'2026-12-15', departure:'2026-12-17', amount:420000, status:'confirmed' }], Array.from({length:24},(_,id)=>({id})), '2026-12')
  assert.equal(result.occupancy, 0.3)
  assert.equal(result.occupied, 2)
})
