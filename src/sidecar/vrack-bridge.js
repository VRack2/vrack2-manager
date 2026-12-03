import { VRackRemoteWeb } from 'vrack2-remote'
import { connectVrack } from './session/vrack-connect.js'
import { Result } from './session/result.js'

// Быстрая проверка подключения: connect -> apiKeyAuth -> systemInfo.
// Приватный ключ остаётся в main-процессе.
export async function testConnection(conn, timeout = 20000) {
  if (!conn || !conn.address) {
    return Result.fail('Нет адреса подключения')
  }
  let remote = null
  try {
    const result = await Promise.race([
      (async () => {
        const handshake = await connectVrack(conn, {
          timeout: 10000,
          onRemote: (r) => {
            remote = r
          },
        })
        remote = handshake.remote
        return { ok: true, level: remote.level, clientId: remote.clientId, info: handshake.systemInfo }
      })(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Timeout: ' + timeout + 'ms')), timeout)
      )
    ])
    return result
  } catch (e) {
    return Result.err(e)
  } finally {
    try { if (remote) remote.disconnect() } catch {}
  }
}
