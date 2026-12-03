import { parseArgs } from 'node:util'

// Параметры запуска sidecar'а. Их передаёт Tauri-оболочка (флаги + переменные
// окружения), в dev их можно задать руками:
//   node src/sidecar/index.js --port 4410 --token dev --no-handshake
// Порт по умолчанию 0 — ядро выдаёт ephemeral-порт, фактический сообщается
// оболочке строкой Handshake в stdout.
export class LaunchOptions {
  constructor({ host, port, token, handshake }) {
    this.host = host
    this.port = port
    this.token = token
    this.handshake = handshake
  }

  static parse(argv = process.argv.slice(2), env = process.env) {
    const { values } = parseArgs({
      args: argv,
      options: {
        host: { type: 'string' },
        port: { type: 'string' },
        token: { type: 'string' },
        'no-handshake': { type: 'boolean', default: false }
      }
    })
    const port = Number(values.port ?? env.V2_BRIDGE_PORT ?? 0)
    return new LaunchOptions({
      host: values.host || env.V2_BRIDGE_HOST || '127.0.0.1',
      port: Number.isInteger(port) && port >= 0 && port <= 65535 ? port : 0,
      token: String(values.token ?? env.V2_BRIDGE_TOKEN ?? ''),
      handshake: !values['no-handshake']
    })
  }
}
