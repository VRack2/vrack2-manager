// autoVerdicts бандла приходят словарём {point: verdict} или массивом пар —
// к обоим модалкам нужен единый список [{point, verdict}].
export function normalizeAutoVerdicts(av) {
  if (!av) return []
  if (Array.isArray(av)) return av
  return Object.entries(av).map(([point, verdict]) => ({ point, verdict }))
}
