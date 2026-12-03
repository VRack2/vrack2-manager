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

  it('tolerates missing sections and null input', () => {
    expect(toRawStructure(null)).toEqual({})
    expect(toRawStructure({ B: {} })).toEqual({ B: { type: 'B', ports: [], inputs: {}, outputs: {} } })
  })
})
