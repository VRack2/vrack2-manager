// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AppPaths } from '../app-paths.js'
import { McpSettingsStore } from './mcp-settings-store.js'

let tmp
const store = () => new McpSettingsStore(new AppPaths(tmp))

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2mcp-'))
})
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('McpSettingsStore', () => {
  it('returns defaults when there is no file', () => {
    expect(store().get()).toEqual({ enabled: false, port: 4405, host: '127.0.0.1', token: '' })
  })

  it('persists and reads back normalized values', () => {
    store().save({ enabled: true, port: 5000, host: '0.0.0.0', token: 'sekret' })
    expect(store().get()).toEqual({ enabled: true, port: 5000, host: '0.0.0.0', token: 'sekret' })
  })

  it('coerces invalid port to the default and booleanizes enabled', () => {
    store().save({ enabled: 1, port: 99999, host: '  ', token: undefined })
    expect(store().get()).toEqual({ enabled: true, port: 4405, host: '', token: '' })
  })

  it('writes mcp.json into the data directory', () => {
    store().save({ enabled: true })
    expect(fs.existsSync(path.join(tmp, 'mcp.json'))).toBe(true)
  })
})
