import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ServicePanel from './ServicePanel.vue'

const devices = [
  { id: 'WithOut', type: 'svc.WithOut', ports: [{ port: 'req', direct: 'output' }] },
  { id: 'NoOut', type: 'svc.NoOut', ports: [{ port: 'req', direct: 'input' }] },
  { id: 'NoPorts', type: 'svc.NoPorts', ports: null },
]

function mountPanel() {
  return mount(ServicePanel, {
    props: {
      serviceName: 'Music Stream',
      serviceId: 'music-stream',
      run: true,
      devices,
      expanded: ['WithOut', 'NoOut', 'NoPorts'],
    },
  })
}

function subtabLabels(w, id) {
  const li = w.findAll('.svc-panel__devices > li').find((el) => el.find('.svc-panel__device-id').text() === id)
  return li.findAll('.svc-panel__subtab').map((b) => b.text())
}

describe('ServicePanel (дерево устройств)', () => {
  it('shows the «Порты» subtab only for devices with output ports', () => {
    const w = mountPanel()
    expect(subtabLabels(w, 'WithOut')).toContain('Порты')
    expect(subtabLabels(w, 'NoOut')).not.toContain('Порты')
    expect(subtabLabels(w, 'NoPorts')).not.toContain('Порты')
    // Схема и События остаются всегда.
    expect(subtabLabels(w, 'NoOut')).toEqual(expect.arrayContaining(['Схема', 'События & Данные']))
    w.unmount()
  })
})
