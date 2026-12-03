// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AppPaths } from '../app-paths.js'
import { ConnectionsStore } from '../connections-store.js'
import { ConnectionsRoutes } from './connections-routes.js'
import { BridgeRoutes } from '../bridge/bridge-routes.js'

let tmp
let routes
let store

let probed = null
// Как настоящий vrack-bridge: отвечает конвертом без обёртки data.
const testConnection = async (conn) => {
  probed = conn
  return { ok: true, level: 1, clientId: 7, info: { os: { platform: 'linux' } } }
}

function call(method, ...params) {
  return routes.call(method, params)
}

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2routes-'))
  store = new ConnectionsStore(new AppPaths(tmp))
  routes = new BridgeRoutes()
  new ConnectionsRoutes({ store, testConnection }).register(routes)
})

afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }))

describe('ConnectionsRoutes', () => {
  it('registers the method names the renderer calls', () => {
    expect(routes.names()).toEqual([
      'connections:list',
      'connections:add',
      'connections:update',
      'connections:remove',
      'connections:test',
      'connections:export-to',
      'connections:import-from',
      'connections:export-data',
      'connections:import-data'
    ])
  })

  it('lists and adds connections', async () => {
    expect((await call('connections:list')).data).toEqual([])
    const added = await call('connections:add', { name: 'A', address: 'ws://a', secret: 's' })
    expect(added.ok).toBe(true)
    expect((await call('connections:list')).data).toHaveLength(1)
  })

  it('tests a stored connection by id, not the stale copy from the form', async () => {
    const stored = store.add({ name: 'A', address: 'ws://real', secret: 's' })
    const res = await call('connections:test', { id: stored.id, address: 'ws://edited' })
    expect(res.ok).toBe(true)
    expect(probed.address).toBe('ws://real')
  })

  it('exports to the path chosen by the shell dialog', async () => {
    store.add({ name: 'A', address: 'ws://a', secret: 's' })
    const file = path.join(tmp, 'nested', 'export.json')
    const res = await call('connections:export-to', file)
    expect(res).toEqual({ ok: true, data: file })
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toHaveLength(1)
  })

  it('imports from the path chosen by the shell dialog', async () => {
    const file = path.join(tmp, 'in.json')
    fs.writeFileSync(file, JSON.stringify([{ name: 'B', address: 'ws://b', secret: 's' }]), 'utf8')
    const res = await call('connections:import-from', file)
    expect(res.ok).toBe(true)
    expect(res.data.total).toBe(1)
    expect(store.list()[0].name).toBe('B')
  })

  it('reports a broken file the way the UI toast expects', async () => {
    const file = path.join(tmp, 'broken.json')
    fs.writeFileSync(file, '{oops', 'utf8')
    const res = await call('connections:import-from', file)
    expect(res.ok).toBe(false)
    expect(res.error).toContain('Некорректный JSON')
  })

  it('rejects a file that is not an array', async () => {
    const file = path.join(tmp, 'obj.json')
    fs.writeFileSync(file, '{}', 'utf8')
    expect((await call('connections:import-from', file)).error).toBe('Ожидался массив подключений')
  })

  it('supports the browser fallback: export-data and import-data', async () => {
    store.add({ name: 'A', address: 'ws://a', secret: 's' })
    const exported = await call('connections:export-data')
    expect(exported.data.fileName).toBe('vrack2-connections.json')
    store.remove(store.list()[0].id)
    const imported = await call('connections:import-data', exported.data.json)
    expect(imported.data.total).toBe(1)
  })

  it('fails without a path (dialog canceled before the call)', async () => {
    expect((await call('connections:export-to')).ok).toBe(false)
    expect((await call('connections:import-from', '')).ok).toBe(false)
  })
})
