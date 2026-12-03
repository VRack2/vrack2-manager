// Визуальные метаданные типов событий: цвет + короткая подпись.
// Порядок EVENT_TYPES задаёт канонический порядок легенды, сегментов стека
// (первый тип снизу) и разбивки по отправителям.
export const EVENT_TYPES = ['port', 'terminal', 'notify', 'event', 'action', 'alert', 'error', 'status']

export const TYPE_META = {
  port: { label: 'Port', color: '#4f8cff' },
  terminal: { label: 'Terminal', color: '#38bdf8' },
  notify: { label: 'Notify', color: '#34d399' },
  event: { label: 'Event', color: '#a78bfa' },
  action: { label: 'Action', color: '#fb923c' },
  alert: { label: 'Alert', color: '#facc15' },
  error: { label: 'Error', color: '#f87171' },
  status: { label: 'Status', color: '#94a3b8' }
}

/** Подпись для типов, отсутствующих в TYPE_META. */
export const typeMeta = (t) => TYPE_META[t] ?? { label: t, color: '#94a3b8' }
