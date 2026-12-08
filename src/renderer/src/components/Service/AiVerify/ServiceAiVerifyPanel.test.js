import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ServiceAiVerifyPanel from './ServiceAiVerifyPanel.vue'

const spec = {
  hasSpec: true,
  valid: true,
  problems: [],
  specPath: '/spec/svc-a.json',
  intent: 'worker должен оставаться живым',
  points: [{ id: 'worker.alive', claim: 'heartbeat < 30s', tier: 'auto', severity: 'critical', kind: 'metric', rule: 'gt', failMeans: 'fail', evidence: ['worker.lastBeat'], enforce: true, test: true, since: 1 }],
  notCovered: ['license']
}

const checks = {
  relevant: true,
  total: 2,
  rows: [
    { id: 'c1', service: 'svc-a', ts: 1000, window: 'now-1h:now', author: 'kilo', bundleHash: 'aaa', hasBundle: true, verdicts: { ok: 4, fail: 1, skipped: 1 }, summary: 'provider down' },
    { id: 'c2', service: 'svc-a', ts: 2000, window: 'now-1h:now', author: 'kilo', bundleHash: '', hasBundle: false, verdicts: { 'no-data': 1 }, summary: 'TERM probe' }
  ]
}
const reportOne = {
  found: true,
  report: { id: 'c1', service: 'svc-a', ts: 1000, window: 'now-1h:now', author: 'kilo', bundleHash: 'aaa', summary: 'provider down', verdicts: { ok: 4, fail: 1, skipped: 1 } },
  verdicts: [
    { ts: 1000, point: 'upstream-not-silent-dead', verdict: 'fail', reason: 'upstream 502', note: '', bundleHash: 'aaa' },
    { ts: 1000, point: 'worker.alive', verdict: 'skipped', reason: 'not answered in this report', note: '', bundleHash: '' }
  ],
  bundle: {
    bundleHash: 'aaa',
    window: 'now-1h:now',
    devices: [{ id: 'Provider1', state: 'started', alertCount: 0, errorCount: 1 }],
    metrics: {},
    logs: [{ t: 1, type: 'alert', device: 'Provider1', value: 'upstream' }],
    autoVerdicts: {},
    specErrors: [],
    missing: [],
    truncated: []
  }
}

function makeSession() {
  return {
    command: vi.fn(async (cmd) => {
      if (cmd === 'aiVerifySpec') return { ok: true, data: spec }
      if (cmd === 'aiVerifyReportList') return { ok: true, data: checks }
      if (cmd === 'aiVerifyReportGet') return { ok: true, data: reportOne }
      if (cmd === 'aiVerifyEvidence')
        return {
          ok: true,
          data: {
            bundleHash: 'cafe0002',
            window: 'now-1h:now',
            specVersion: 3,
            serviceState: { run: true, startedAt: 1, errors: 0 },
            structure: { source: 'runtime', digest: 'd1g3st00', devices: 2, edges: 1 },
            devices: [{ id: 'Counter1', state: 'run', alertCount: 0, errorCount: 1 }],
            metrics: { 'Counter1.beat': { period: '1h', precision: '1m', func: 'min', relevant: true, summary: {}, rows: [{ time: 1, value: 1 }] } },
            logs: [{ t: Date.now(), type: 'alert', device: 'Counter1', value: 'beat slow' }],
            autoVerdicts: { 'memory.bounded': 'ok' },
            specErrors: [],
            missing: [],
            truncated: []
          }
        }
      return { ok: false, error: 'unexpected ' + cmd }
    })
  }
}

function mountPanel(session) {
  return mount(ServiceAiVerifyPanel, { props: { command: (c, p) => session.command(c, p), sid: 'svc-a' } })
}

describe('ServiceAiVerifyPanel', () => {
  it('loads spec and feed on mount without health', async () => {
    const session = makeSession()
    mountPanel(session)
    await flushPromises()
    expect(session.command).not.toHaveBeenCalledWith('aiVerifyHealth', expect.anything())
    expect(session.command).toHaveBeenCalledWith('aiVerifySpec', { service: 'svc-a' })
    expect(session.command).toHaveBeenCalledWith('aiVerifyReportList', { service: 'svc-a', period: 'now-7d:now', limit: 50 })
  })

  it('feed lists reports newest first, fail row highlighted', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    expect(w.find('.ai-feed__count').text()).toContain('2 из 2')
    const items = w.findAll('.ai-feed__item')
    expect(items.length).toBe(2)
    expect(items[0].text()).toContain('без улик')
    expect(items[0].classes()).not.toContain('is-fail')
    expect(items[1].classes()).toContain('is-fail')
    expect(items[1].text()).toContain('kilo')
    expect(items[1].text()).toContain('fail 1/6')
    expect(items[1].text()).toContain('provider down')
  })

  it('feed period select reloads with the chosen window', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await w.findAll('.ai-feed__field-select')[0].setValue('now-1d:now')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('aiVerifyReportList', { service: 'svc-a', period: 'now-1d:now', limit: 50 })
  })

  it('feed row click opens aiVerifyReportGet with verdicts and evidence', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await w.findAll('.ai-feed__row')[1].trigger('click')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('aiVerifyReportGet', { id: 'c1' })
    const modal = w.find('.ai-check')
    expect(modal.text()).toContain('kilo')
    expect(modal.text()).toContain('provider down')
    await w.findAll('.ai-tabs--fill .sess-nav__item')[1].trigger('click')
    expect(modal.text()).toContain('upstream-not-silent-dead')
    expect(modal.text()).toContain('точка не проверялась в этом отчёте')
    expect(modal.text()).not.toContain('not answered in this report')
    expect(modal.text()).toContain('worker.alive')
    expect(modal.text()).toContain('обоснование вердикта')
    await w.findAll('.ai-tabs--fill .sess-nav__item')[2].trigger('click')
    expect(modal.text()).toContain('Provider1')
  })

  it('rebuild button runs aiVerifyEvidence and opens evidence bundle', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    const calls = session.command.mock.calls.length
    await w.find('.ai-panel__btn').trigger('click')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith('aiVerifyEvidence', { service: 'svc-a', window: 'now-1h:now' })
    expect(session.command.mock.calls.length).toBe(calls + 1)
    const modal = w.find('.ai-bundle')
    expect(modal.exists()).toBe(true)
    expect(modal.text()).toContain('memory.bounded: ok')
    await w.findAll('.ai-tabs--fill .sess-nav__item')[1].trigger('click')
    expect(modal.text()).toContain('Counter1')
    await w.findAll('.ai-tabs--fill .sess-nav__item')[2].trigger('click')
    expect(modal.text()).toContain('beat slow')
  })

  it('spec tab lists points and notCovered', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    expect(w.findAll('.ai-panel__tabs .sess-nav__item').length).toBe(2)
    await w.findAll('.ai-panel__tabs .sess-nav__item')[1].trigger('click')
    expect(w.find('.ai-spec__item').text()).toContain('worker.alive')
    expect(w.find('.ai-spec__covered').text()).toContain('license')
  })
})
