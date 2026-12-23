// Одна метрика дашборда: спецификация из DashboardMetricResolver
// ({ service, device, metric, period, container }) превращается в запрос
// serviceDeviceMetric. Период — строка спецификации (periodOverride), иначе
// дефолт MetricFeed. Ошибка запроса поднимается в points/error базового
// MetricFeed — график показывает её инлайн, не роняя блок.
import { MetricFeed } from './metric-feed.js'

export class DashboardMetricFeed extends MetricFeed {
  constructor(command, spec) {
    super(command)
    this.spec = spec
    if (spec && typeof spec.period === 'string' && spec.period) this.periodOverride = spec.period
  }

  specs() {
    const s = this.spec || {}
    const params = { service: s.service, device: s.device, metric: s.metric }
    if (s.container) params.container = s.container
    return [{ command: 'serviceDeviceMetric', params, target: 'm', field: s.metric }]
  }
}