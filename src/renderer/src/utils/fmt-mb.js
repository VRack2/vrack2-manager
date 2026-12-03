// MB → «62MB» / «54.6MB» (сервер отдаёт значения уже в MB).
export function fmtMB(v) {
  const r = Math.round(v * 10) / 10
  return (Number.isInteger(r) ? r.toFixed(0) : r.toFixed(1)) + 'MB'
}
