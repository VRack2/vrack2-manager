// Секции VRack2-сервиса. Работают «Ключи», «Устройства» и «API сервиса»,
// остальные — заглушки (to: null). Общий конфиг для бокового SessionNav
// и верхнего SessionTopNav.
export const SESSION_SECTIONS = [
  { name: 'server', labelKey: 'nav.server', icon: 'server', to: '' },
  { name: 'keys', labelKey: 'nav.keys', icon: 'keys', to: 'keys' },
  { name: 'devices', labelKey: 'nav.devices', icon: 'devices', to: 'devices' },
  { name: 'structure', labelKey: 'nav.structure', icon: 'structure', to: null },
  { name: 'api', labelKey: 'nav.api', icon: 'api', to: 'api' },
  { name: 'mcp', labelKey: 'nav.mcp', icon: 'plug', to: 'mcp' },
  { name: 'about', labelKey: 'nav.about', icon: 'info', to: 'about' }
]
