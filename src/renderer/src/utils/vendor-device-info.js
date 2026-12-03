// Модель payload'а команды `vendorDeviceInfo` (и строки type «vendor.device»).
// Единая точка нормализации: разбивка типа, описание и секции
// inputs/outputs/actions/metrics/options → списки строк { name, item, ... }.
// Переиспользуется DeviceDetail (DevicesView) и DeviceInfoPanel (вкладка сервиса).
export class VendorDeviceInfo {
  static SECTION_KEYS = ['inputs', 'outputs', 'actions', 'metrics', 'options']
  static PORT_KEYS = ['inputs', 'outputs']

  constructor(type, info) {
    this.vendor = ''
    this.device = ''
    const dot = String(type || '').indexOf('.')
    if (dot < 0) this.device = String(type || '')
    else {
      this.vendor = type.slice(0, dot)
      this.device = type.slice(dot + 1)
    }
    this.info = info && typeof info === 'object' ? info : {}
  }

  get description() {
    return this.info.description || ''
  }

  entries(key) {
    const src = this.info[key]
    return src && typeof src === 'object' ? Object.entries(src) : []
  }

  has(key) {
    return this.entries(key).length > 0
  }

  isPort(key) {
    return VendorDeviceInfo.PORT_KEYS.includes(key)
  }

  sections() {
    return VendorDeviceInfo.SECTION_KEYS.filter((key) => this.has(key)).map((key) => ({
      key,
      port: this.isPort(key),
      rows: this.entries(key).map(([name, item]) => ({ name, item: item || {} })),
    }))
  }
}
