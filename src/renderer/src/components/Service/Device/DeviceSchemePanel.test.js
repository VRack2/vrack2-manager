import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import DeviceSchemePanel from './DeviceSchemePanel.vue'
import GraphCanvas from '../../Graph/GraphCanvas.vue'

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
        { port: 'tracks', direct: 'output' }
      ],
      inputs: { request: [{ device: 'HttpServer', port: 'request' }] },
      outputs: { tracks: [{ device: 'TrackManager', port: 'tracks' }] }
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

describe('DeviceSchemePanel (локальная схема устройства)', () => {
  it('passes the local substructure (center + merged side columns) to the canvas', () => {
    const w = mount(DeviceSchemePanel, { props: { structure: structure(), deviceId: 'Master' } })
    const raw = w.findComponent(GraphCanvas).props('structure')
    expect(Object.keys(raw).sort()).toEqual(['Master', 'Master~in', 'Master~out'])
    expect(raw.Master.ports).toHaveLength(2)
    expect(w.findComponent(GraphCanvas).props('draggable')).toBe(false)
  })

  it('renders one graph card per node, with a header only on the center card', () => {
    const w = mount(DeviceSchemePanel, { props: { structure: structure(), deviceId: 'Master' } })
    const cards = w.findAll('.graph-device')
    expect(cards).toHaveLength(3)
    // Карточки закреплены: перетаскивание в схеме устройства выключено.
    for (const c of cards) expect(c.classes()).toContain('is-static')
    const headers = cards
      .map((c) => c.find('.graph-device-header'))
      .filter((h) => h.exists())
      .map((h) => h.text())
    expect(headers).toEqual(['Master'])
    // Группы-соседи внутри колонок подписаны именами устройств.
    expect(cards.map((c) => c.find('.graph-group-title').text())).toEqual(
      expect.arrayContaining(['HTTPSERVER', 'TRACKMANAGER'])
    )
  })

  it('renders only the center card when the device has no connections', () => {
    const struct = structure()
    struct.Master.inputs = {}
    struct.Master.outputs = {}
    const w = mount(DeviceSchemePanel, { props: { structure: struct, deviceId: 'Master' } })
    expect(w.findAll('.graph-device')).toHaveLength(1)
  })
})
