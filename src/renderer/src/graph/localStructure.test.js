import { describe, it, expect } from 'vitest'
import { toLocalStructure } from './localStructure.js'

function structure() {
  return {
    HttpServer: {
      id: 'HttpServer',
      type: 'music-stream.HttpServer',
      ports: [{ port: 'request', direct: 'output' }],
      inputs: {},
      outputs: { request: [{ device: 'Master', port: 'request' }] }
    },
    Master: {
      id: 'Master',
      type: 'music-stream.Master',
      ports: [
        { port: 'request', direct: 'input' },
        { port: 'tracks', direct: 'output' },
        { port: 'status', direct: 'output' }
      ],
      inputs: { request: [{ device: 'HttpServer', port: 'request' }] },
      outputs: { tracks: [{ device: 'TrackManager', port: 'tracks' }], status: [] }
    },
    TrackManager: {
      id: 'TrackManager',
      type: 'music-stream.TrackManager',
      ports: [{ port: 'tracks', direct: 'input' }],
      inputs: { tracks: [{ device: 'Master', port: 'tracks' }] },
      outputs: {}
    }
  }
}

describe('toLocalStructure (локальная схема устройства)', () => {
  it('returns an empty structure for an unknown device', () => {
    expect(toLocalStructure(structure(), 'Nope')).toEqual({})
    expect(toLocalStructure(null, 'Master')).toEqual({})
  })

  it('keeps all ports of the center device, connected or not', () => {
    const raw = toLocalStructure(structure(), 'Master')
    expect(raw.Master.ports).toEqual([
      { port: 'request', direct: 'input' },
      { port: 'tracks', direct: 'output' },
      { port: 'status', direct: 'output' }
    ])
    expect(raw.Master.outputs.status).toEqual([])
  })

  it('merges all neighbors into one column card per side', () => {
    const raw = toLocalStructure(structure(), 'Master')
    expect(Object.keys(raw).sort()).toEqual(['Master', 'Master~in', 'Master~out'])
    // Левая колонка: порты соседей, питающие входы центра (direct: output).
    expect(raw['Master~in'].ports).toEqual([{ port: 'HttpServer.request', direct: 'output' }])
    expect(raw['Master~in'].outputs['HttpServer.request']).toEqual([
      { device: 'Master', port: 'request' }
    ])
    // Правая колонка: порты соседей, принимающие выходы центра (direct: input).
    expect(raw['Master~out'].ports).toEqual([{ port: 'TrackManager.tracks', direct: 'input' }])
    expect(raw['Master~out'].inputs['TrackManager.tracks']).toEqual([
      { device: 'Master', port: 'tracks' }
    ])
    // Ссылки центра ведут на колонки и неймспейснутые ключи портов.
    expect(raw.Master.inputs.request).toEqual([{ device: 'Master~in', port: 'HttpServer.request' }])
    expect(raw.Master.outputs.tracks).toEqual([{ device: 'Master~out', port: 'TrackManager.tracks' }])
  })

  it('groups bidirectional neighbors inside the columns, one section per device', () => {
    const struct = {
      Master: {
        id: 'Master',
        type: 'vrack2.ProvidersClients',
        ports: [
          { port: 'command', direct: 'input' },
          { port: 'cmd', direct: 'output' }
        ],
        inputs: { command: [{ device: 'Guard', port: 'cmd' }] },
        outputs: { cmd: [{ device: 'Guard', port: 'receive' }] }
      },
      Guard: {
        id: 'Guard',
        type: 'vrack2.Guard',
        ports: [
          { port: 'cmd', direct: 'output' },
          { port: 'receive', direct: 'input' }
        ],
        inputs: { receive: [{ device: 'Master', port: 'cmd' }] },
        outputs: { cmd: [{ device: 'Master', port: 'command' }] }
      }
    }
    const raw = toLocalStructure(struct, 'Master')
    expect(Object.keys(raw).sort()).toEqual(['Master', 'Master~in', 'Master~out'])
    expect(raw['Master~in'].ports).toEqual([{ port: 'Guard.cmd', direct: 'output' }])
    expect(raw['Master~out'].ports).toEqual([{ port: 'Guard.receive', direct: 'input' }])
    // Ключ порта = id устройства + порт, поэтому группы колонок — это устройства.
    expect(raw['Master~in'].ports[0].port.split('.')[0]).toBe('Guard')
  })

  it('namespaces port keys so equal ports of different devices stay unique', () => {
    const struct = {
      Master: {
        id: 'Master',
        type: 'demo.Master',
        ports: [{ port: 'in1', direct: 'input' }, { port: 'in2', direct: 'input' }],
        inputs: {
          in1: [{ device: 'A', port: 'out' }],
          in2: [{ device: 'B', port: 'out' }]
        },
        outputs: {}
      },
      A: { id: 'A', type: 'demo.A', ports: [{ port: 'out', direct: 'output' }], inputs: {}, outputs: { out: [{ device: 'Master', port: 'in1' }] } },
      B: { id: 'B', type: 'demo.B', ports: [{ port: 'out', direct: 'output' }], inputs: {}, outputs: { out: [{ device: 'Master', port: 'in2' }] } }
    }
    const raw = toLocalStructure(struct, 'Master')
    expect(raw['Master~in'].ports).toEqual([
      { port: 'A.out', direct: 'output' },
      { port: 'B.out', direct: 'output' }
    ])
    expect(raw.Master.inputs.in1).toEqual([{ device: 'Master~in', port: 'A.out' }])
    expect(raw.Master.inputs.in2).toEqual([{ device: 'Master~in', port: 'B.out' }])
  })

  it('marks column cards headerless/footerless and leaves the center full', () => {
    const raw = toLocalStructure(structure(), 'Master')
    expect(raw.Master.chrome).toBeUndefined()
    expect(raw['Master~in'].chrome).toEqual({ header: false, footer: false })
    expect(raw['Master~out'].chrome).toEqual({ header: false, footer: false })
    expect(raw['Master~in'].compact).toBeUndefined()
  })

  it('omits a side column when the center has no connections on it', () => {
    const struct = structure()
    struct.Master.inputs = {}
    const raw = toLocalStructure(struct, 'Master')
    expect(Object.keys(raw).sort()).toEqual(['Master', 'Master~out'])
  })

  it('drops connections between other devices', () => {
    const struct = structure()
    struct.HttpServer.outputs.request.push({ device: 'TrackManager', port: 'tracks' })
    const raw = toLocalStructure(struct, 'Master')
    expect(raw['Master~in'].outputs['HttpServer.request']).toEqual([
      { device: 'Master', port: 'request' }
    ])
    expect(Object.keys(raw['Master~out'].inputs)).toEqual(['TrackManager.tracks'])
  })

  it('normalizes single-object and null connections and dedupes column ports', () => {
    const struct = {
      A: {
        id: 'A',
        type: 'demo.A',
        ports: [{ port: 'in', direct: 'input' }],
        inputs: { in: { device: 'B', port: 'out' } },
        outputs: {}
      },
      B: {
        id: 'B',
        type: 'demo.B',
        ports: [{ port: 'out', direct: 'output' }],
        inputs: {},
        outputs: { out: [{ device: 'A', port: 'in' }, { device: 'A', port: 'in' }] }
      }
    }
    const raw = toLocalStructure(struct, 'A')
    expect(raw.A.inputs.in).toEqual([{ device: 'A~in', port: 'B.out' }])
    expect(raw['A~in'].ports).toEqual([{ port: 'B.out', direct: 'output' }])
    expect(raw['A~in'].outputs['B.out']).toEqual([{ device: 'A', port: 'in' }])
  })
})
