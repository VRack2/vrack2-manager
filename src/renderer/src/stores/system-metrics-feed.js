// Метрики сервера: serviceDeviceMetric c service 'vrack2' (память system +
// WS-трафик wsprovider). Метрики журнала приводятся к нижнему регистру —
// device/metric передаются строчными.
import { MetricFeed } from './metric-feed.js'
import { MEMORY_RSS, MEMORY_METRICS } from './memory-metric-specs.js'

const TRAFFIC_SPEC = [
  { metric: 'byte.send', field: 'send' },
  { metric: 'byte.receive', field: 'receive' }
]

export class SystemMetricsFeed extends MetricFeed {
  specs() {
    return [
      ...[MEMORY_RSS, ...MEMORY_METRICS].map((s) => ({
        command: 'serviceDeviceMetric',
        params: { service: 'vrack2', device: 'system', metric: s.metric },
        target: 'memory',
        field: s.field
      })),
      ...TRAFFIC_SPEC.map((s) => ({
        command: 'serviceDeviceMetric',
        params: { service: 'vrack2', device: 'wsprovider', metric: s.metric },
        target: 'bytes',
        field: s.field
      }))
    ]
  }
}
