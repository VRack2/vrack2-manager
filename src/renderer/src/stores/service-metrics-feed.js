// Метрики процесса сервиса: serviceDeviceMetric с service 'worker::<sid>'
// (устройство журнала 'service', метрики в нижнем регистре), значения в MB.
// RSS добавляется только для изолированных сервисов (как в rack2-manager):
// у неизолированного сервиса RSS общий с мастер-процессом.
import { MetricFeed } from './metric-feed.js'
import { MEMORY_RSS, MEMORY_METRICS } from './memory-metric-specs.js'

export class ServiceMetricsFeed extends MetricFeed {
  constructor(command, { sid, isolated = false } = {}) {
    super(command)
    this.sid = sid
    this.isolated = isolated
  }

  specs() {
    const metrics = this.isolated ? [MEMORY_RSS, ...MEMORY_METRICS] : [...MEMORY_METRICS]
    return metrics.map((s) => ({
      command: 'serviceDeviceMetric',
      params: { service: 'worker::' + this.sid, device: 'service', metric: s.metric },
      target: 'memory',
      field: s.field
    }))
  }
}
