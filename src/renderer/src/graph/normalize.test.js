import { describe, it, expect } from 'vitest'
import { normalize, groupTitle } from './normalize.js'

describe('normalize', () => {
  it('splits ports into group and label, inputs left of the first dot are the group', () => {
    const model = normalize({
      A: { ports: [{ port: 'db.in', direct: 'input' }, { port: 'plain', direct: 'output' }] }
    })
    expect(model.nodes[0].ports).toEqual([
      expect.objectContaining({ key: 'db.in', label: 'in', groupKey: 'db', direction: 'input' }),
      expect.objectContaining({ key: 'plain', label: 'plain', groupKey: 'main', direction: 'output' })
    ])
  })

  it('collects edges from outputs and inputs and de-duplicates both views', () => {
    const model = normalize({
      A: { outputs: { out: [{ device: 'B', port: 'in' }] } },
      B: { inputs: { in: [{ device: 'A', port: 'out' }] } }
    })
    expect(model.edges).toHaveLength(1)
    expect(model.edges[0]).toMatchObject({
      from: { nodeId: 'A', portKey: 'out', dir: 'output' },
      to: { nodeId: 'B', portKey: 'in', dir: 'input' }
    })
  })

  it('uses the optional label, falling back to the node id', () => {
    const model = normalize({
      'A~src': { label: 'A', type: 'demo.A' },
      B: {}
    })
    const byId = Object.fromEntries(model.nodes.map((n) => [n.id, n]))
    expect(byId['A~src'].label).toBe('A')
    expect(byId['A~src'].type).toBe('demo.A')
    expect(byId.B.label).toBe('B')
  })

  it('passes the chrome descriptor through, defaulting to null', () => {
    const model = normalize({
      A: { chrome: { header: false, footer: false } },
      B: {}
    })
    const byId = Object.fromEntries(model.nodes.map((n) => [n.id, n]))
    expect(byId.A.chrome).toEqual({ header: false, footer: false })
    expect(byId.B.chrome).toBeNull()
  })

  it('marks each endpoint with its side, distinguishing same-named ports', () => {
    // VRack2 devices can reuse one port name on both sides (e.g.
    // vrack2-owen.OwenSlaveRTU "buffer"). VRack2 always describes a
    // connection output -> input, so the source end is the output and the
    // target end the input even when both sides carry the same port name.
    const model = normalize({
      Sim8DF: {
        ports: [
          { port: 'buffer', direct: 'input' },
          { port: 'buffer', direct: 'output' }
        ],
        inputs: { buffer: [{ device: 'Virt1', port: 'buffer' }] },
        outputs: { buffer: [{ device: 'Virt1', port: 'buffer' }] }
      },
      Virt1: {
        ports: [
          { port: 'buffer', direct: 'input' },
          { port: 'buffer', direct: 'output' }
        ]
      }
    })
    for (const e of model.edges) {
      expect(e.from.dir).toBe('output')
      expect(e.to.dir).toBe('input')
    }
  })

  it('skips self-connections', () => {
    const model = normalize({ A: { outputs: { out: [{ device: 'A', port: 'in' }] } } })
    expect(model.edges).toHaveLength(0)
  })

  it('drops edges pointing to unknown devices (phantom connections)', () => {
    const model = normalize({
      A: { outputs: { out: [{ port: 'in' }] } },
      B: { inputs: { in: [{ device: 'Ghost', port: 'out' }] } }
    })
    expect(model.edges).toHaveLength(0)
  })
})

describe('groupTitle', () => {
  it('names main groups after the direction and uppercases the rest', () => {
    expect(groupTitle('main', 'input')).toBe('MAIN INPUTS')
    expect(groupTitle('main', 'output')).toBe('MAIN OUTPUTS')
    expect(groupTitle('db', 'input')).toBe('DB')
  })
})
