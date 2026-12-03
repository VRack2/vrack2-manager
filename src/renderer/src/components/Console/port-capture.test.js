import { describe, it, expect, vi } from 'vitest'
import { flushPromises } from '@vue/test-utils'
import { PortCapture } from './port-capture.js'

const TIMEOUT = { ok: false, error: 'capture timeout', code: 'SERVICE_CAPTURE_PORT_TIMEOUT' }

describe('PortCapture (захват выхода устройства)', () => {
  it('sends serviceDeviceOutputListen and stores the first captured packet', async () => {
    const command = vi.fn(async () => ({ ok: true, data: '{"value":7}' }))
    const cap = new PortCapture({ command, service: 'svc-a', device: 'C1', port: 'out' })
    cap.toggle()
    await flushPromises()
    expect(command).toHaveBeenCalledWith('serviceDeviceOutputListen', {
      service: 'svc-a',
      device: 'C1',
      port: 'out',
      timeout: 4000,
    })
    expect(cap.result).toBe('{"value":7}')
    expect(cap.timestamp).toBeGreaterThan(0)
    // Первый пакет останавливает цикл, как repeat = false в эталоне.
    expect(cap.listening).toBe(false)
    expect(command).toHaveBeenCalledTimes(1)
  })

  it('swallows capture timeouts and keeps listening until data arrives', async () => {
    const command = vi
      .fn()
      .mockResolvedValueOnce(TIMEOUT)
      .mockResolvedValueOnce(TIMEOUT)
      .mockResolvedValue({ ok: true, data: 'tick' })
    const cap = new PortCapture({ command, service: 's', device: 'd', port: 'p' })
    cap.toggle()
    for (let i = 0; i < 5; i++) await flushPromises()
    expect(cap.error).toBe('')
    expect(cap.result).toBe('tick')
    expect(command).toHaveBeenCalledTimes(3)
  })

  it('a real error stops the loop and is shown', async () => {
    const command = vi.fn(async () => ({ ok: false, error: 'ACCESS DENIED' }))
    const cap = new PortCapture({ command, service: 's', device: 'd', port: 'p' })
    cap.toggle()
    await flushPromises()
    expect(cap.error).toBe('ACCESS DENIED')
    expect(cap.listening).toBe(false)
    expect(command).toHaveBeenCalledTimes(1)
  })

  it('stop ends the loop after the pending request without touching the result', async () => {
    let resolveReq
    const command = vi.fn(() => new Promise((r) => (resolveReq = r)))
    const cap = new PortCapture({ command, service: 's', device: 'd', port: 'p' })
    cap.toggle()
    await flushPromises()
    cap.toggle() // второй toggle — стоп
    expect(cap.listening).toBe(false)
    resolveReq(TIMEOUT)
    await flushPromises()
    expect(command).toHaveBeenCalledTimes(1)
    expect(cap.capturing).toBe(false)
    expect(cap.result).toBeNull()
    expect(cap.error).toBe('')
  })
})
