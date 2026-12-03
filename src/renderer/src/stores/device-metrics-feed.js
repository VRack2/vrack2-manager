/**
 * Метрики одного устройства сервиса: выбранные имена метрик раздаются
 * командой `serviceDeviceMetric` (тот же канал, что и системные метрики
 * сервера) и сливаются в общие точки { t, m: { [имяМетрики]: value } }.
 * Список метрик меняется выбором в панели — specs() читает его при каждой
 * загрузке.
 */
import { MetricFeed } from './metric-feed.js'

export class DeviceMetricsFeed extends MetricFeed {
  constructor(command, service, device) {
    super(command)
    this.service = service
    this.device = device
    this.metrics = []
  }

  setMetrics(names) {
    this.metrics = [...names]
  }

  specs() {
    return this.metrics.map((name) => ({
      command: 'serviceDeviceMetric',
      params: { service: this.service, device: this.device, metric: name },
      target: 'm',
      field: name,
    }))
  }
}
