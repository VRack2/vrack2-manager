import { describe, it, expect } from 'vitest'
import { toRawStructure } from './structureAdapter.js'

describe('toRawStructure', () => {
  it('converts legacy inputs/outputs into ports + cleaned connections', () => {
    const raw = toRawStructure({
      A: {
        id: 'A',
        type: 'demo.Counter',
        inputs: { 'db.in': { device: 'Db', port: 'out' }, 'api.in': null },
        outputs: { 'api.out': [{ device: 'Ui', port: 'in' }, { device: 'Log', port: 'in' }] }
      }
    })
    expect(Object.keys(raw)).toEqual(['A'])
    expect(raw.A.type).toBe('demo.Counter')
    expect(raw.A.ports).toEqual([
      { port: 'db.in', direct: 'input' },
      { port: 'api.in', direct: 'input' },
      { port: 'api.out', direct: 'output' }
    ])
    expect(raw.A.inputs).toEqual({ 'db.in': [{ device: 'Db', port: 'out' }], 'api.in': [] })
    expect(raw.A.outputs['api.out']).toEqual([
      { device: 'Ui', port: 'in' },
      { device: 'Log', port: 'in' }
    ])
  })

  it('accepts array-form inputs (current server format) alongside legacy single objects', () => {
    const raw = toRawStructure({
      M: { inputs: { request: [{ device: 'HttpServer', port: 'request' }] } },
      HttpServer: { outputs: { request: [{ device: 'M', port: 'request' }] } }
    })
    expect(raw.M.inputs.request).toEqual([{ device: 'HttpServer', port: 'request' }])
    expect(raw.HttpServer.outputs.request).toEqual([{ device: 'M', port: 'request' }])
  })

  it('turns publish/resolve maps into resource ports wired provider->consumer', () => {
    const raw = toRawStructure({
      Db: { publish: { 'db.store': 'db.store' }, resolve: {} },
      Store: { resolve: { 'db.store': 'db.store' } },
    })
    expect(raw.Db.ports).toContainEqual({ port: 'publish.db.store', direct: 'output', type: 'resource', label: 'store' })
    expect(raw.Store.ports).toContainEqual({ port: 'resolve.db.store', direct: 'input', type: 'resource', label: 'store' })
    expect(raw.Store.inputs['resolve.db.store']).toEqual([{ device: 'Db', port: 'publish.db.store' }])
    expect(raw.Db.outputs['publish.db.store']).toEqual([])
  })

  it('strips the kind prefix but keeps the namespaced provider:name object id', () => {
    const raw = toRawStructure({
      Storages: { publish: { 'Drive.DiscDrives:root': 'Drive.DiscDrives:root' } },
    })
    expect(raw.Storages.ports).toContainEqual({
      port: 'publish.Drive.DiscDrives:root',
      direct: 'output',
      type: 'resource',
      label: 'DiscDrives:root',
    })
  })

  it('tolerates missing sections and null input', () => {
    expect(toRawStructure(null)).toEqual({})
    expect(toRawStructure({ B: {} })).toEqual({ B: { type: 'B', ports: [], inputs: {}, outputs: {} } })
  })
})
