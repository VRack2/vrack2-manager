// Порядок и оформление каналов устройства для вкладки «События & Данные».
// Класс chip-а задаёт цвет как в эталонном VRack2-менеджере.
export const CHANNEL_TARGETS = [
  { target: 'terminal', chipClass: 'is-neutral' },
  { target: 'notify', chipClass: 'is-info' },
  { target: 'event', chipClass: 'is-info' },
  { target: 'action', chipClass: 'is-info' },
  { target: 'alert', chipClass: 'is-warn' },
  { target: 'error', chipClass: 'is-danger' },
  { target: 'render', chipClass: 'is-ok' },
]
