import { describe, it, expect } from 'vitest'
import { GraphEngine } from './GraphEngine.js'

function twoDeviceStructure() {
  return {
    A: {
      type: 'demo.A',
      ports: [{ port: 'out', direct: 'output' }],
      outputs: { out: [{ device: 'B', port: 'in' }] }
    },
    B: {
      type: 'demo.B',
      ports: [{ port: 'in', direct: 'input' }],
      inputs: { in: [{ device: 'A', port: 'out' }] }
    }
  }
}

describe('GraphEngine', () => {
  it('lays out nodes left-to-right and resolves edge anchors into paths', () => {
    const scene = new GraphEngine(twoDeviceStructure(), { unit: 44 }).layout()
    expect(scene.nodes).toHaveLength(2)
    const a = scene.nodes.find((n) => n.id === 'A')
    const b = scene.nodes.find((n) => n.id === 'B')
    expect(b.x).toBeGreaterThan(a.x + a.width)
    expect(scene.edges).toHaveLength(1)
    expect(scene.edges[0].d).toMatch(/^M /)
    expect(scene.width).toBeGreaterThan(0)
    expect(scene.height).toBeGreaterThan(0)
  })

  it('orders a connected chain strictly left-to-right, one column per device', () => {
    const engine = new GraphEngine({
      A: { outputs: { out: [{ device: 'B', port: 'in' }] } },
      B: { inputs: { in: [{ device: 'A', port: 'out' }] }, outputs: { out: [{ device: 'C', port: 'in' }] } },
      C: { inputs: { in: [{ device: 'B', port: 'out' }] } }
    })
    const scene = engine.layout()
    const pos = Object.fromEntries(scene.nodes.map((n) => [n.id, n.x]))
    expect(pos.A).toBeLessThan(pos.B)
    expect(pos.B).toBeLessThan(pos.C)
  })

  it('orders a chain left-to-right even when inputs/outputs arrive with phantom endpoints', () => {
    const engine = new GraphEngine({
      A: { outputs: { out: [{ device: 'B', port: 'in' }] } },
      B: { inputs: { in: [{ device: 'A', port: 'out' }] }, outputs: { out: [{ port: 'in' }] } },
      C: { inputs: { in: [{ device: 'Ghost', port: 'out' }, { device: 'B', port: 'out' }] } }
    })
    const scene = engine.layout()
    const pos = Object.fromEntries(scene.nodes.map((n) => [n.id, n.x]))
    expect(pos.A).toBeLessThan(pos.B)
    expect(pos.B).toBeLessThan(pos.C)
  })

  it('gives devices in a provider/client cycle one shared column with no empty layers', () => {
    const engine = new GraphEngine({
      WS: { outputs: { out: [{ device: 'Clients', port: 'cmd' }] } },
      Clients: {
        inputs: { cmd: [{ device: 'WS', port: 'out' }] },
        outputs: { back: [{ device: 'WS', port: 'in' }] }
      }
    })
    const scene = engine.layout()
    const ws = scene.nodes.find((n) => n.id === 'WS')
    const clients = scene.nodes.find((n) => n.id === 'Clients')
    expect(ws.x).toBe(clients.x)
    // One shared column: the scene ends right after it (only the margin).
    // Before cycle contraction the pair escalated layer by layer and the
    // scene width grew by a full layerGap per pass.
    expect(scene.width - (ws.x + ws.width)).toBeLessThanOrEqual(2.5)
  })

  it('does not let cycles push downstream devices far apart', () => {
    const engine = new GraphEngine({
      Master: { outputs: { cmd: [{ device: 'Guard', port: 'in' }] } },
      Guard: {
        inputs: { cmd: [{ device: 'Master', port: 'cmd' }] },
        outputs: { send: [{ device: 'WS', port: 'in' }] }
      },
      WS: {
        inputs: { send: [{ device: 'Guard', port: 'send' }] },
        outputs: { cmd: [{ device: 'Clients', port: 'in' }] }
      },
      Clients: {
        inputs: { cmd: [{ device: 'WS', port: 'cmd' }] },
        outputs: { up: [{ device: 'Guard', port: 'in' }] }
      }
    })
    const scene = engine.layout()
    const xs = [...new Set(scene.nodes.map((n) => n.x))].sort((a, b) => a - b)
    // Master, then the {Guard, WS, Clients} cycle: two columns only.
    expect(xs).toHaveLength(2)
  })

  it('sizes compact nodes without footer or group-title rows', () => {
    const struct = twoDeviceStructure()
    struct.A.compact = true
    const scene = new GraphEngine(struct).layout()
    const a = scene.nodes.find((n) => n.id === 'A')
    const b = scene.nodes.find((n) => n.id === 'B')
    expect(a.compact).toBe(true)
    expect(a.height).toBe(2.4) // header + one port row + endPad (no footer)
    expect(b.height).toBe(4) // header + group title + port + footer
  })

  it('anchors edge ends on the matching side when a port name is reused on both sides', () => {
    // vrack2-owen.OwenSlaveRTU exposes "buffer" as both an input and an
    // output; the edge leaving it must bind to the OUTPUT handle, and the
    // edge entering "buffer" on Virt1 must bind to the INPUT handle —
    // never input->input or output->output.
    const engine = new GraphEngine({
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
        ],
        inputs: { buffer: [{ device: 'Sim8DF', port: 'buffer' }] }
      }
    })
    const scene = engine.layout()
    const sim = scene.nodes.find((n) => n.id === 'Sim8DF')
    const virt = scene.nodes.find((n) => n.id === 'Virt1')
    const simInput = sim.inputGroups.flatMap((g) => g.ports).find((p) => p.key === 'buffer')
    const simOutput = sim.outputGroups.flatMap((g) => g.ports).find((p) => p.key === 'buffer')
    const virtInput = virt.inputGroups.flatMap((g) => g.ports).find((p) => p.key === 'buffer')

    const outEdge = scene.edges.find((e) => e.id === 'Sim8DF:buffer→Virt1:buffer')
    expect(outEdge.from.x).toBe(simOutput.anchor.x)
    expect(outEdge.from.y).toBe(simOutput.anchor.y)
    expect(outEdge.to.x).toBe(virtInput.anchor.x)
    expect(outEdge.to.y).toBe(virtInput.anchor.y)
    // Sanity: the input anchor is on the other side of the node.
    expect(simInput.anchor.x).not.toBe(simOutput.anchor.x)
  })

  it('keeps a user-dragged position on relayout and clears it back', () => {
    const engine = new GraphEngine(twoDeviceStructure())
    const before = engine.layout()
    const a = before.nodes.find((n) => n.id === 'A')
    engine.setNodePosition('A', 20, 15)
    const after = engine.layout()
    const moved = after.nodes.find((n) => n.id === 'A')
    expect([moved.x, moved.y]).toEqual([20, 15])
    engine.clearPositions()
    const reset = engine.layout()
    expect(reset.nodes.find((n) => n.id === 'A').x).toBe(a.x)
  })
})
