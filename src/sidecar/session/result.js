// Единый конверт результата IPC-вызовов: { ok: true, data } | { ok: false, error }.
// Оборачивает повторяющиеся try/catch и guard'ы main-процесса.
export class Result {
  static ok(data) {
    return { ok: true, data }
  }

  static fail(message) {
    return { ok: false, error: message }
  }

  // code — короткий код серверной ошибки (vrack2 `vShort`/`errorId`), он
  // переживает IPC-сериализацию и нужен рендереру для тихих случаев вроде
  // SERVICE_CAPTURE_PORT_TIMEOUT при захвате порта.
  static err(e) {
    const envelope = { ok: false, error: (e && e.message) || String(e) }
    const code = e && (e.vShort || e.errorId)
    if (typeof code === 'string' && code) envelope.code = code
    return envelope
  }

  static async run(fn) {
    try {
      return Result.ok(await fn())
    } catch (e) {
      return Result.err(e)
    }
  }
}
