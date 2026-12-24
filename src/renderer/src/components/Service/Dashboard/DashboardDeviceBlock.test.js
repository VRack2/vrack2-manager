import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import DashboardDeviceBlock from './DashboardDeviceBlock.vue'

const command = vi.fn(async () => ({ ok: true, data: { rows: [] } }))

function mountBlock(block, over = {}) {
  return mount(DashboardDeviceBlock, { props: { block, sid: 'svc-a', command, ...over } })
}

describe('DashboardDeviceBlock', () => {
  it('block weight sets the card border class: major/minor; normal and no weight keep the base border', () => {
    expect(mountBlock({ id: 'D1' }, { weight: 'major' }).classes()).toContain('dash-block--major')
    expect(mountBlock({ id: 'D1' }, { weight: 'minor' }).classes()).toContain('dash-block--minor')

    const normal = mountBlock({ id: 'D1' }, { weight: 'normal' })
    expect(normal.classes()).not.toContain('dash-block--major')
    expect(normal.classes()).not.toContain('dash-block--minor')
    normal.unmount()

    const none = mountBlock({ id: 'D1' })
    expect(none.classes()).not.toContain('dash-block--major')
    expect(none.classes()).not.toContain('dash-block--minor')
    none.unmount()
  })

  it('weight classes reach share and metric cards; element weight overrides the block weight', () => {
    const block = {
      id: 'D1',
      shares: [{ path: 'a' }, { path: 'b', weight: 'minor' }],
      metrics: [{ metric: 'm' }]
    }
    const w = mountBlock(block, { weight: 'major' })
    const shares = w.findAll('.dash-share')
    // Share без своего weight наследует блочный major; element-ный minor переопределяет.
    expect(shares[0].classes()).toContain('dash-share--major')
    expect(shares[1].classes()).toContain('dash-share--minor')
    // Метрика без своего weight наследует блочный major.
    expect(w.find('.dash-metric').classes()).toContain('dash-metric--major')
    w.unmount()
  })

  it('weight border CSS: major mixes --border with --text, minor mixes with transparent', async () => {
    const { readFileSync } = await import('node:fs')
    // happy-dom не применяет импортируемый CSS — правила бордера проверяем
    // по исходникам css-файлов всех трёх виджетов.
    const dir = 'src/renderer/src/components/Service/Dashboard/'
    const rules = [
      ['dashboard-device-block.css', '.dash-block.dash-block--major', '.dash-block.dash-block--minor'],
      ['dashboard-share-card.css', '.dash-share.dash-share--major', '.dash-share.dash-share--minor'],
      ['dashboard-metric-card.css', '.dash-metric.dash-metric--major', '.dash-metric.dash-metric--minor']
    ]
    for (const [file, majorSel, minorSel] of rules) {
      const css = readFileSync(dir + file, 'utf8')
      const major = css.match(new RegExp(`${majorSel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))
      const minor = css.match(new RegExp(`${minorSel.replace(/\./g, '\\.')}\\s*\\{([^}]*)\\}`))
      expect(major[1]).toContain('border-color: color-mix(in srgb, var(--border)')
      expect(major[1]).toContain('var(--text)')
      expect(minor[1]).toContain('border-color: color-mix(in srgb, var(--border)')
      expect(minor[1]).toContain('transparent')
    }
  })
})