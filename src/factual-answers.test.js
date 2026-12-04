import test from 'node:test'
import assert from 'node:assert/strict'
import { answerActiveSuiteCount } from '../supabase/functions/accounting-assistant/factual-answers.js'

test('cuenta suites activas reales sin sumar datos de presentación', () => {
  const units = [{ active:true }, { active:false }, { active:true }]
  assert.match(answerActiveSuiteCount('¿Cuántas suites activas hay? Distingue datos reales de muestra.', units, true), /Hay 2 suites activas/)
  assert.match(answerActiveSuiteCount('Número de apartamentos activos', units, false), /Hay 2 suites activas/)
})

test('deja consultas de reservas y ocupación al análisis contextual', () => {
  assert.equal(answerActiveSuiteCount('¿Cuántas suites activas tienen reservas?', [{active:true}], false), null)
  assert.equal(answerActiveSuiteCount('Dame un informe de ocupación', [{active:true}], false), null)
})
