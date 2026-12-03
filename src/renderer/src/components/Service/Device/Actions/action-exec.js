import { ActionFormBuilder } from './action-form-builder.js'

/**
 * Модель выполнения одного экшена устройства: дескрипторы и модель формы,
 * отправка `serviceDeviceAction`, отправка результата и ошибки. Логику
 * используют и вкладка «Экшены» (один экшен выбран), и карточка
 * прикреплённого экшена в консоли (по экземпляру на пин).
 * Ошибки — коды ('required' | 'failed') или текст сервера: текст
 * сообщения остаётся на стороне виджета (i18n).
 */
export class ActionExec {
  constructor({ command, service, device, action, spec }) {
    this.command = command
    this.service = service
    this.device = device
    this.action = action
    this.spec = spec ?? {}
    this.builder = new ActionFormBuilder()
    this.descriptors = []
    this.model = {}
    this.result = null
    this.error = ''
    this.sending = false
    this.reset()
  }

  reset() {
    const req = this.spec.requirements ?? {}
    this.descriptors = this.builder.fields(req)
    this.model = this.builder.initial(req)
    this.result = null
    this.error = ''
  }

  async send() {
    const { data, errors } = this.builder.payload(this.descriptors, this.model)
    if (Object.keys(errors).length) {
      this.error = 'required'
      this.result = null
      return
    }
    this.sending = true
    this.error = ''
    this.result = null
    const res = await this.command('serviceDeviceAction', {
      service: this.service,
      device: this.device,
      action: this.action,
      data,
    })
    this.sending = false
    if (res.ok) this.result = res.data ?? {}
    else this.error = res.error || 'failed'
  }
}
