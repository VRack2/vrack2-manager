import { VRackRemoteWeb } from 'vrack2-remote'

// Общий handshake VRack2: создать remote, connect -> apiKeyAuth -> systemInfo.
// Используют VrackSession.open и testConnection (vrack-bridge).
// onError/onClose — опциональные слушатели событий сокета (у сессии — своя
// реактивная обработка, у теста — заглушка, чтобы EventEmitter не бросал).
// onRemote вызывается сразу после создания remote — чтобы вызывающая сторона
// могла сохранить его (disconnect при сбое на более поздних шагах).
export async function connectVrack(conn, { timeout = 10000, onError, onClose, onRemote } = {}) {
  const remote = new VRackRemoteWeb(conn.address, conn.secret, conn.private || '')
  remote.timeout = timeout
  remote.on('error', onError || (() => {}))
  if (onClose) remote.on('close', onClose)
  if (onRemote) onRemote(remote)
  await remote.connect()
  await remote.apiKeyAuth()
  const systemInfo = await remote.command('systemInfo', {})
  return { remote, systemInfo }
}
