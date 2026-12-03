// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { BridgeGuard } from './bridge-guard.js'

const request = (origin, url = '/bridge', token) => ({
  url,
  headers: { origin, ...(token ? { 'x-v2-token': token } : {}) }
})

describe('BridgeGuard', () => {
  it('accepts the webview origins of this app', () => {
    const guard = new BridgeGuard('t0')
    for (const origin of [
      'tauri://localhost',
      'http://tauri.localhost',
      'http://tauri.localhost:1420',
      'http://localhost:1420',
      'http://127.0.0.1:5327',
      'http://[::1]:1420'
    ]) {
      expect(guard.allowsOrigin(origin)).toBe(true)
    }
  })

  it('rejects foreign web origins', () => {
    const guard = new BridgeGuard('t0')
    expect(guard.check(request('http://evil.example')).ok).toBe(false)
    expect(guard.check(request('http://evil.example/bridge')).reason).toBe('origin not allowed')
    // домен-двойник tauri.localhost не должен проходить по подстроке
    expect(guard.allowsOrigin('http://tauri.localhost.evil.com')).toBe(false)
    expect(guard.allowsOrigin('http://eviltauri.localhost')).toBe(false)
  })

  it('requires the launch token when one is set', () => {
    const guard = new BridgeGuard('secret')
    expect(guard.check(request('tauri://localhost', '/bridge')).ok).toBe(false)
    expect(guard.check(request('tauri://localhost', '/bridge?token=nope')).reason).toBe('bad token')
    expect(guard.check(request('tauri://localhost', '/bridge?token=secret')).ok).toBe(true)
    expect(guard.check(request('tauri://localhost', '/bridge', 'secret')).ok).toBe(true)
  })

  it('allows any local client when no token is configured (dev run)', () => {
    const guard = new BridgeGuard('')
    expect(guard.check(request('tauri://localhost', '/bridge')).ok).toBe(true)
  })
})
