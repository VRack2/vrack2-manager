/**
 * Модель захвата одного выхода устройства в консоли (аналог
 * DevicePortOutputWidget из vrack2-manager): «Захват» крутит цикл запросов
 * `serviceDeviceOutputListen`, сервер держит окно `timeout` мс и отвечает
 * ошибкой SERVICE_CAPTURE_PORT_TIMEOUT, если данных нет — такой таймаут
 * проглатывается и цикл продолжается молча. Первый полученный пакет
 * останавливает цикл (как `repeat = false` в эталоне), любая прочая ошибка
 * тоже его обрывает и показывается в карточке.
 */
export class PortCapture {
  static TIMEOUT_CODE = 'SERVICE_CAPTURE_PORT_TIMEOUT'

  constructor({ command, service, device, port, timeout = 4000 }) {
    this.command = command
    this.service = service
    this.device = device
    this.port = port
    this.timeout = timeout
    this.listening = false
    this.capturing = false
    this.result = null
    this.error = ''
    this.timestamp = 0
  }

  toggle() {
    if (this.listening) {
      this.stop()
      return
    }
    this.listening = true
    if (!this.capturing) this.capture()
  }

  stop() {
    this.listening = false
  }

  async capture() {
    if (this.capturing) return
    this.capturing = true
    this.error = ''
    while (this.listening) {
      const res = await this.command('serviceDeviceOutputListen', {
        service: this.service,
        device: this.device,
        port: this.port,
        timeout: this.timeout,
      })
      if (!this.listening) break
      if (res.ok) {
        this.result = res.data ?? ''
        this.timestamp = Date.now()
        this.listening = false
        break
      }
      if (res.code === PortCapture.TIMEOUT_CODE) continue
      this.error = res.error || 'failed'
      this.listening = false
      break
    }
    this.capturing = false
  }
}
