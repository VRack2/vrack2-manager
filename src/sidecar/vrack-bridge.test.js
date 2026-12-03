// @vitest-environment node
import { describe, it, expect, vi } from 'vitest'
import { EventEmitter } from 'node:events'

vi.mock('vrack2-remote', () => ({
  VRackRemoteWeb: class extends EventEmitter {
    constructor(address) {
      super()
      this.address = address
      this.level = null
      this.clientId = null
    }
    connect() {
      if (String(this.address).includes('down')) {
        return new Promise((_, reject) => {
          setTimeout(() => {
            // Как в реальной библиотеке: 'error' эмитится асинхронно вне await-цепочки.
            this.emit('error', new Error('Websocket error'))
            reject(new Error('Connection closed'))
          }, 0)
        })
      }
      return Promise.resolve('success')
    }
    async apiKeyAuth() {
      this.level = 1
      this.clientId = 42
    }
    async command(cmd) {
      return cmd === 'systemInfo' ? { os: { platform: 'linux' } } : {}
    }
    disconnect() {}
  }
}))

import { testConnection } from './vrack-bridge.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

describe('testConnection', () => {
  it('returns ok with level and info when the server answers', async () => {
    const res = await testConnection({ address: 'ws://127.0.0.1:4404', secret: 'default' })
    expect(res.ok).toBe(true)
    expect(res.level).toBe(1)
    expect(res.info).toEqual({ os: { platform: 'linux' } })
  })

  it('reports a closed connection without crashing on the library error event', async () => {
    const res = await testConnection({ address: 'ws://down.example:4404', secret: 'default' })
    await sleep(20)
    expect(res.ok).toBe(false)
    expect(res.error).toBe('Connection closed')
  })
})
