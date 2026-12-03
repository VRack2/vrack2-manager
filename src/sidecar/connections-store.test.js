// @vitest-environment node
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { AppPaths } from './app-paths.js'
import { ConnectionsStore } from './connections-store.js'

let tmp
let store

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'v2store-'))
  store = new ConnectionsStore(new AppPaths(tmp))
})

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true })
})

describe('ConnectionsStore', () => {
  it('adds a connection and persists it', () => {
    const item = store.add({ name: 'A', address: 'ws://a', secret: 's' })
    expect(item.id).toBeTruthy()
    expect(store.list()).toHaveLength(1)
    expect(store.list()[0].name).toBe('A')
  })

  it('writes into the AppPaths directory', () => {
    store.add({ name: 'A', address: 'ws://a', secret: 's' })
    expect(fs.existsSync(path.join(tmp, 'connections.json'))).toBe(true)
  })

  it('normalizes values and strips unknown fields', () => {
    const item = store.add({ name: '  A  ', address: 'ws://a', secret: 's', hack: 'x' })
    expect(item.name).toBe('A')
    expect(item.hack).toBeUndefined()
    expect(item.private).toBe('')
  })

  it('removes by id and returns the new count', () => {
    const a = store.add({ name: 'A', address: 'ws://a', secret: 's' })
    const b = store.add({ name: 'B', address: 'ws://b', secret: 's' })
    expect(store.remove(a.id)).toBe(1)
    expect(store.list().map((c) => c.id)).toEqual([b.id])
  })

  it('updates an existing connection and preserves other fields', () => {
    const a = store.add({ name: 'A', address: 'ws://a', secret: 's' })
    const updated = store.update({ id: a.id, name: 'A2' })
    expect(updated.name).toBe('A2')
    expect(updated.address).toBe('ws://a')
  })

  it('throws when updating a missing id', () => {
    expect(() => store.update({ id: 'nope', name: 'X' })).toThrow()
  })

  it('merges import by id (updates existing, adds new)', () => {
    const a = store.add({ name: 'A', address: 'ws://a', secret: 's' })
    const total = store.importFrom([
      { id: a.id, name: 'A-updated', address: 'ws://a2', secret: 's' },
      { name: 'C', address: 'ws://c', secret: 's' }
    ])
    expect(total).toBe(2)
    const list = store.list()
    expect(list.find((c) => c.id === a.id).name).toBe('A-updated')
    expect(list.find((c) => c.name === 'C')).toBeTruthy()
  })

  it('rejects a non-array import', () => {
    expect(() => store.importFrom({ nope: 1 })).toThrow()
  })
})

describe('AppPaths', () => {
  const homes = []
  const support = (home, dir) => path.join(home, 'Library', 'Application Support', dir)

  // Фейковый домашний каталог: home с указанными каталогами данных, в которых
  // уже лежит connections.json.
  function homeWith(...dirs) {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'v2home-'))
    homes.push(home)
    for (const dir of dirs) {
      const full = support(home, dir)
      fs.mkdirSync(full, { recursive: true })
      fs.writeFileSync(path.join(full, 'connections.json'), '[]', 'utf8')
    }
    return home
  }

  afterEach(() => {
    while (homes.length) fs.rmSync(homes.pop(), { recursive: true, force: true })
  })

  it('migrates to the legacy Electron catalog when only it has data', () => {
    const home = homeWith('V2 Manager')
    expect(AppPaths.resolve({}, 'darwin', home)).toBe(support(home, 'V2 Manager'))
  })

  it('prefers the data dir assigned by the shell when it has data', () => {
    const home = homeWith('V2 Manager')
    const assigned = support(home, 'dev.vrack2.manager')
    fs.mkdirSync(assigned, { recursive: true })
    fs.writeFileSync(path.join(assigned, 'connections.json'), '[]', 'utf8')
    expect(AppPaths.resolve({ V2_DATA_DIR: assigned }, 'darwin', home)).toBe(assigned)
  })

  it('creates its own catalog when there is no data anywhere', () => {
    const home = homeWith()
    expect(AppPaths.resolve({}, 'darwin', home)).toBe(support(home, 'vrack2-manager'))
    expect(AppPaths.resolve({ V2_DATA_DIR: '/tmp/assigned' }, 'darwin', home)).toBe('/tmp/assigned')
  })
})
