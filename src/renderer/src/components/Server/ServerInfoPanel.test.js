import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import ServerInfoPanel from './ServerInfoPanel.vue'

// Реальная структура systemInfo с VRack2-сервера (см. task: поправка отображения «Сервер»).
const realInfo = {
  os: { platform: 'darwin', type: 'Darwin', release: '24.3.0', arch: 'arm64' },
  cpu: { model: 'Apple M4 Pro', cores: 14, speed: '2400 MHz' },
  node: {
    version: 'v26.12.1',
    v8: '14.6.202.34-node.40',
    openssl: '4.0.3',
    pid: 88837,
    uptime: '5256.54 minutes'
  },
  user: { hostname: 'MacBook-Pro-Boris.local', homedir: '/Users/borisbobylev' }
}

function mountPanel(info) {
  return mount(ServerInfoPanel, { props: { info } })
}

describe('ServerInfoPanel', () => {
  it('renders hostname from user.hostname', () => {
    const w = mountPanel(realInfo)
    expect(w.text()).toContain('MacBook-Pro-Boris.local')
  })

  it('renders CPU from the cpu object (model, cores, speed)', () => {
    const w = mountPanel(realInfo)
    expect(w.text()).toContain('Apple M4 Pro')
    expect(w.text()).toContain('2400 MHz')
    // количество ядер
    const values = [...w.findAll('.svc-card__value')].map((v) => v.text())
    expect(values).toContain('14')
  })

  it('renders node v8 / openssl from flat fields', () => {
    const w = mountPanel(realInfo)
    expect(w.text()).toContain('14.6.202.34-node.40')
    expect(w.text()).toContain('4.0.3')
  })

  it('shows uptime string as-is, never NaN', () => {
    const w = mountPanel(realInfo)
    expect(w.text()).toContain('5256.54 minutes')
    expect(w.text()).not.toContain('NaN')
  })

  it('falls back to dashes when info is empty', () => {
    const w = mountPanel({})
    const values = [...w.findAll('.svc-card__value')].map((v) => v.text())
    expect(values.every((v) => v === '—')).toBe(true)
  })
})