// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { LaunchOptions } from './launch-options.js'
import { Handshake } from './bridge/handshake.js'

describe('LaunchOptions', () => {
  it('reads flags from the shell', () => {
    const o = LaunchOptions.parse(['--port', '4410', '--token', 'dev', '--host', '127.0.0.1'], {})
    expect({ port: o.port, token: o.token, host: o.host, handshake: o.handshake }).toEqual({
      port: 4410,
      token: 'dev',
      host: '127.0.0.1',
      handshake: true
    })
  })

  it('falls back to env vars and an ephemeral port', () => {
    const o = LaunchOptions.parse([], { V2_BRIDGE_PORT: '4500', V2_BRIDGE_TOKEN: 'tok' })
    expect({ port: o.port, token: o.token, host: o.host }).toEqual({
      port: 4500,
      token: 'tok',
      host: '127.0.0.1'
    })
  })

  it('ignores a garbage port instead of crashing listen()', () => {
    expect(LaunchOptions.parse(['--port', 'abc'], {}).port).toBe(0)
    expect(LaunchOptions.parse(['--port', '99999'], {}).port).toBe(0)
  })

  it('disables the stdout handshake for a manual dev run', () => {
    expect(LaunchOptions.parse(['--no-handshake'], {}).handshake).toBe(false)
  })
})

describe('Handshake', () => {
  it('publishes one machine-readable line on stdout', () => {
    const line = Handshake.line({ port: 51234, token: 't0k', host: '127.0.0.1' })
    expect(line.startsWith('V2-BRIDGE ')).toBe(true)
    expect(JSON.parse(line.slice('V2-BRIDGE '.length))).toEqual({
      port: 51234,
      host: '127.0.0.1',
      token: 't0k',
      pid: process.pid
    })
  })

  it('writes the line to the given stream', () => {
    const written = []
    Handshake.publish({ port: 1, token: 'x' }, { write: (s) => written.push(s) })
    expect(written).toHaveLength(1)
    expect(written[0].endsWith('\n')).toBe(true)
  })
})
