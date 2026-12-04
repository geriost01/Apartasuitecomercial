export function answerActiveSuiteCount(question, suites, hasPresentation) {
  const normalized = String(question || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()
  if (normalized.length > 180 || !/^(?:¿\s*)?(?:cuant[ao]s?|numero|total)\b/.test(normalized) || !/\b(suites?|apartamentos?|aptos?)\b/.test(normalized) || !/\bactiv[ao]s?\b/.test(normalized) || /\b(reserva\w*|ocupacion|huesped\w*|ingreso\w*)\b/.test(normalized)) return null
  const count = suites.filter(unit => unit.active === true).length
  return `Hay ${count} suites activas en la configuración real del edificio.${hasPresentation ? ' Los datos de presentación son reservas, pagos y tareas de muestra; no agregan suites.' : ''}`
}
