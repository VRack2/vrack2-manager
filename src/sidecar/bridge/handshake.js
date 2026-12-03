// Передача endpoint'а моста оболочке (Tauri): одна строка в stdout —
//   V2-BRIDGE {"port":51234,"token":"…","pid":4242}
// Оболочка ждёт именно эту строку, затем создаёт окно и вкладывает URL+токен
// в window.__V2_BRIDGE__ (initialization script). Логи sidecar'а идут в stderr,
// чтобы stdout оставался машиночитаемым каналом.
const MARKER = 'V2-BRIDGE '

export class Handshake {
  static line(info) {
    return MARKER + JSON.stringify({
      port: info.port,
      host: info.host || '127.0.0.1',
      token: info.token || '',
      pid: process.pid
    })
  }

  static publish(info, stream = process.stdout) {
    stream.write(Handshake.line(info) + '\n')
  }
}
