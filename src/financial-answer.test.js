import test from 'node:test'
import assert from 'node:assert/strict'
import { answerMonthlyCashQuestion } from '../supabase/functions/accounting-assistant/financial-answer.js'

test('separa efectivo recibido, reservas por cobrar y cifras de muestra sin duplicar pagos previos', () => {
  const real = {
    fecha_hoy:'2026-12-03', limites:{reservas:600,movimientos:1200,demas_listas:600},
    reservas:[{id:'a',arrival:'2026-12-02',amount:420000,status:'confirmed'},{id:'b',arrival:'2026-12-01',amount:300000,status:'cancelled'}],
    movimientos:[{booking_id:'a',posted_on:'2026-11-30',kind:'receipt',amount:100000},{booking_id:'a',posted_on:'2026-12-01',kind:'receipt',amount:50000},{booking_id:'a',posted_on:'2026-12-02',kind:'refund',amount:10000}],
    consumos_de_huespedes:[{booking_id:'a',quantity:2,unit_price:5000},{booking_id:'a',quantity:1,unit_price:2000,voided_at:'2026-12-03'}],
  }
  const demo = {reservas:[{id:'demo',arrival:'2026-12-02',amount:80000,status:'confirmed'}],movimientos:[{booking_id:'demo',posted_on:'2026-12-01',kind:'receipt',amount:20000}]}
  const reply=answerMonthlyCashQuestion('¿Qué ingresos realmente recibidos hubo este mes y qué cobros son solo esperados? Separa los datos reales de la muestra.',real,demo)
  assert.match(reply,/\$\s*40\.000 recibidos netos/)
  assert.match(reply,/\$\s*290\.000 por cobrar/)
  assert.match(reply,/\$\s*20\.000 recibidos de muestra/)
  assert.match(reply,/\$\s*60\.000 pendientes de muestra/)
  assert.match(answerMonthlyCashQuestion('¿Qué ingresos hubo este mes?',real,null),/290\.000 por cobrar de 1 reserva con llegada/)
})

test('deja consultas distintas al análisis del asistente', () => {
  assert.equal(answerMonthlyCashQuestion('¿Cuánto rentó la suite 206 en noviembre?',{},null),null)
})
