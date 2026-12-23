// Резолв метрик дашборда в спецификации для существующих фидов
// serviceDeviceMetric: { service, device, metric, period, container }.
// Метрика адресуется парой device+name: device — id блока, где метрика
// объявлена, КРОМЕ контейнеров "worker::<svc>" (метрики процесса сервиса —
// устройство 'Service') и "vrack2" (метрики платформы — device 'system', как
// в SystemMetricsFeed: живой платформе journal игнорирует device при
// service 'vrack2', но параметр обязателен и строковый). period опционален,
// дефолт клиента 'now-1h:now' (платформа дефолт не задаёт); формат не
// проверяется — кривая строка всплывёт ошибкой только при запросе конкретного
// графика. Чистый маппинг, никаких запросов.
export class DashboardMetricResolver {
  static DEFAULT_PERIOD = 'now-1h:now'
  static WORKER_PREFIX = 'worker::'
  static PLATFORM_CONTAINER = 'vrack2'
  static WORKER_DEVICE = 'Service'
  static PLATFORM_DEVICE = 'system'

  // Спецификации всех метрик всех блоков (порядок devices = порядок отображения).
  resolve(service, dashboard) {
    const devices = Array.isArray(dashboard && dashboard.devices) ? dashboard.devices : []
    return devices.flatMap((block) => this.resolveBlock(service, block))
  }

  // Спецификации метрик одного блока.
  resolveBlock(service, block) {
    if (!block || typeof block !== 'object') return []
    const metrics = Array.isArray(block.metrics) ? block.metrics : []
    return metrics.map((metric) => this.#spec(service, block, metric))
  }

  #spec(service, block, metric) {
    const container = typeof metric.container === 'string' && metric.container.trim() ? metric.container : null
    const period = typeof metric.period === 'string' && metric.period.trim() ? metric.period : DashboardMetricResolver.DEFAULT_PERIOD
    const base = { metric: metric.metric, period, container }
    if (container === DashboardMetricResolver.PLATFORM_CONTAINER) {
      return { ...base, service: DashboardMetricResolver.PLATFORM_CONTAINER, device: DashboardMetricResolver.PLATFORM_DEVICE }
    }
    if (container && container.startsWith(DashboardMetricResolver.WORKER_PREFIX)) {
      return { ...base, service: container, device: DashboardMetricResolver.WORKER_DEVICE }
    }
    // Контейнер по умолчанию — id сервиса (и неизвестный контейнер деградирует
    // сюда же: предупреждение об этом уже пришло в warnings[] платформы).
    return { ...base, service, device: block.id }
  }
}