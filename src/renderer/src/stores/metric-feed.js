// Базовый источник метрик: набор запросов (specs) merge'ится в точки { t, [target]: { field } }.
// specs(): [{ command, params, target, field }] — команды различаются у потомков.
const MAX_POINTS = 2000

export class MetricFeed {
  constructor(command) {
    this.command = command
    // Строка периода запроса вместо periodExpr(periodMs) — для дашборда, где
    // период приходит из спецификации строкой и формату не подчиняется.
    this.periodOverride = null
  }

  static periodExpr(ms) {
    const min = Math.max(1, Math.round(ms / 60000))
    if (min < 60) return `now-${min}m:now`
    const h = Math.round(min / 60)
    if (h < 24) return `now-${h}h:now`
    return `now-${Math.round(h / 24)}d:now`
  }

  // serviceDeviceMetric принимает precision как интервал бакета ("30s") или
  // число точек — отдаём интервал, чтобы размер бакета не зависел от периода.
  static precision(periodMs) {
    const s = Math.max(30, Math.round(periodMs / 1000 / 120))
    if (s % 86400 === 0) return `${s / 86400}d`
    if (s % 3600 === 0) return `${s / 3600}h`
    if (s % 60 === 0) return `${s / 60}m`
    return `${s}s`
  }

  // Переопределяется потомком.
  specs() {
    return []
  }

  // Форма точки: { [target]: { [field]: null } } по всем specs.
  pointShape() {
    const shape = {}
    for (const s of this.specs()) {
      if (!shape[s.target]) shape[s.target] = {}
      shape[s.target][s.field] = null
    }
    return shape
  }

  async load(periodMs) {
    const period = this.periodOverride || MetricFeed.periodExpr(periodMs)
    const precision = MetricFeed.precision(periodMs)
    const results = await Promise.all(
      this.specs().map((s) =>
        this.command(s.command, { ...s.params, period, precision }).then((res) => ({ spec: s, res }))
      )
    )

    const shape = this.pointShape()
    const buckets = new Map()
    let okCount = 0
    let firstError = null
    for (const { spec, res } of results) {
      if (!res || !res.ok) {
        if (!firstError) firstError = (res && res.error) || `${spec.command} failed`
        continue
      }
      okCount++
      const rows = (res.data && res.data.rows) || []
      for (const row of rows) {
        const t = Math.round(Number(row.time)) * 1000
        if (!Number.isFinite(t)) continue
        let point = buckets.get(t)
        if (!point) {
          point = { t, ...structuredClone(shape) }
          buckets.set(t, point)
        }
        // VRackDB отдаёт `null` для бакетов без данных (старые периоды хранятся
        // с меньшей точностью). Number(null) === 0 — линия проваливалась к нулю
        // между кластерами данных; null сохраняем, график разрывает линию.
        const v = row.value === null || row.value === undefined ? null : Number(row.value)
        point[spec.target][spec.field] = v === null || Number.isNaN(v) ? null : v
      }
    }

    const points = [...buckets.values()].sort((a, b) => a.t - b.t)
    if (points.length > MAX_POINTS) points.splice(0, points.length - MAX_POINTS)
    return { points, error: okCount === 0 ? firstError || 'empty' : null }
  }
}
