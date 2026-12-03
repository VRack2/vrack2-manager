// Общие метрики памяти журнала VRack (serviceDeviceMetric, значения в MB).
// RSS отдельно: у неизолированного сервиса он общий с мастер-процессом.
export const MEMORY_RSS = { metric: 'memory.rss', field: 'rss' }

export const MEMORY_METRICS = [
  { metric: 'memory.heaptotal', field: 'heapTotal' },
  { metric: 'memory.heapused', field: 'heapUsed' },
  { metric: 'memory.external', field: 'external' },
  { metric: 'memory.arraybuffers', field: 'arrayBuffers' }
]
