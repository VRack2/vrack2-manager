import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import ServiceJournalPanel from './ServiceJournalPanel.vue'

const DAY = 86400000
const T0 = 1700000000000

function statsData() {
  return {
    ok: true,
    data: {
      start: T0,
      end: T0 + 7 * DAY,
      interval: '1d',
      total: 12,
      buckets: [
        { start: T0, end: T0 + DAY, senders: [{ device: 'DevA', byType: { port: 3, error: 1 } }] },
        { start: T0 + DAY, end: T0 + 2 * DAY, senders: [{ device: 'DevB', byType: { status: 2 } }] }
      ]
    }
  }
}

function logData() {
  return {
    ok: true,
    data: {
      enabled: true,
      entries: [
        { t: T0 + 1000, l: T0 + 1000, n: 1, type: 'port', device: 'DevA', value: 'open' },
        { t: T0 + DAY + 2000, l: T0 + DAY + 2000, n: 1, type: 'status', device: 'DevB', value: 'ok' }
      ],
      total: 2,
      dropped: 0
    }
  }
}

function makeSession(stats = statsData(), log = logData()) {
  return {
    command: vi.fn(async (cmd) => {
      if (cmd === 'serviceLogStats') return stats
      if (cmd === 'serviceLog') return log
      return { ok: true, data: {} }
    })
  }
}

function mountPanel(session, sid = 'svc-a') {
  return mount(ServiceJournalPanel, {
    props: { command: (c, p) => session.command(c, p), sid, devices: [{ id: 'DevA' }, { id: 'DevB' }] }
  })
}

// Brush-жест: mousedown по области столбцов + window mousemove/mouseup.
// В jsdom clientWidth=0 -> slotW=MIN_SLOT(24), 2 бакета -> 48px, span=2 дня.
async function brush(w, from, to) {
  await w.find('.tl-bars').trigger('mousedown', { clientX: from, button: 0 })
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: to }))
  window.dispatchEvent(new MouseEvent('mouseup', { clientX: to }))
  await flushPromises()
}

describe('ServiceJournalPanel', () => {
  it('loads stats and log on mount, renders controls, timeline and journal', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    expect(w.find('.svc-jrn__notice').text()).toBe('Загрузка журнала…')
    await flushPromises()
    expect(session.command).toHaveBeenCalledWith(
      'serviceLogStats',
      expect.objectContaining({ service: 'svc-a', period: 'now-7d:now', interval: '1d' })
    )
    expect(session.command).toHaveBeenCalledWith('serviceLog', expect.objectContaining({ service: 'svc-a' }))
    expect(w.find('.tl-title-name').text()).toBe('1d — бакеты')
    expect(w.findAll('.tl-col')).toHaveLength(2)
    expect(w.find('.jrn-count').text()).toBe('последних 2 из 12')
    expect(w.findAll('.jrn-list .event-item')).toHaveLength(2)
    // Payload скрыт в строке — дерево раскрывается только по клику.
    expect(w.findAll('.jrn-list .event-item__trace')).toHaveLength(0)
  })

  it('raw toggle re-queries the log with raw=true', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    const box = w.find('.svc-jrn__field--checkbox input')
    await box.setValue(true)
    await box.trigger('change')
    await flushPromises()
    const logCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLog').at(-1)
    expect(logCall[1]).toEqual(expect.objectContaining({ raw: true }))
  })

  it('device filter select lists service devices and re-queries on change', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    const deviceSelect = w.findAll('.svc-jrn__field-select')[2]
    expect(deviceSelect.findAll('option').map((o) => o.text())).toEqual(['Все', 'DevA', 'DevB'])
    await deviceSelect.setValue('DevA')
    await deviceSelect.trigger('change')
    await flushPromises()
    const statsCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').at(-1)
    expect(statsCall[1].devices).toEqual(['DevA'])
  })

  it('preset change reloads stats with the preset period and interval', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    const periodSelect = w.findAll('.svc-jrn__field-select')[0]
    await periodSelect.setValue('1h')
    await periodSelect.trigger('change')
    await flushPromises()
    const statsCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').at(-1)
    expect(statsCall[1]).toEqual(expect.objectContaining({ period: 'now-1h:now', interval: '5m' }))
  })

  it('brush drag zooms into the range and shows breadcrumbs', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    expect(w.find('.jrn-bc').exists()).toBe(false)
    await brush(w, 0, 24)
    // 48px = 2 дня: рамка 0..24px -> [T0, T0+1d], интервал подбирается 1h.
    const bc = w.find('.jrn-bc')
    expect(bc.exists()).toBe(true)
    expect(bc.text()).toContain('7d')
    expect(bc.findAll('.jrn-bc__crumb')).toHaveLength(2)
    const statsCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').at(-1)
    expect(statsCall[1].interval).toBe('2h')
    expect(statsCall[1].period).toBe(`${T0}:${T0 + DAY}`)
    const logCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLog').at(-1)
    expect(logCall[1].since).toBe(T0)
    expect(logCall[1].until).toBe(T0 + DAY)
  })

  it('tiny drag is ignored, double-click resets the zoom', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await brush(w, 10, 12)
    expect(w.find('.jrn-bc').exists()).toBe(false)
    await brush(w, 0, 24)
    expect(w.find('.jrn-bc').exists()).toBe(true)
    await w.find('.tl-bars').trigger('dblclick')
    await flushPromises()
    expect(w.find('.jrn-bc').exists()).toBe(false)
    const statsCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').at(-1)
    expect(statsCall[1].interval).toBe('1d')
  })

  it('breadcrumb root click resets the zoom history', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await brush(w, 0, 24)
    await w.findAll('.jrn-bc__crumb')[0].trigger('click')
    await flushPromises()
    expect(w.find('.jrn-bc').exists()).toBe(false)
    const statsCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').at(-1)
    expect(statsCall[1].interval).toBe('1d')
  })

  it('legend type selection re-queries the log with the server types filter', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await w.find('.tl-legend-chip').trigger('click')
    await flushPromises()
    const logCall = session.command.mock.calls.filter((c) => c[0] === 'serviceLog').at(-1)
    expect(logCall[1].types).toEqual(['port'])
    // Один запрос на обновление: сервер сам отдаёт единый хронологический поток.
    expect(session.command.mock.calls.filter((c) => c[0] === 'serviceLog')).toHaveLength(2)
  })

  it('journal row expands the entry tree and collapses back', async () => {
    const w = mountPanel(makeSession())
    await flushPromises()
    expect(w.find('.event-item__trace').exists()).toBe(false)
    await w.find('.event-item__head').trigger('click')
    expect(w.find('.event-item__trace').text()).toContain('ok')
    await w.find('.event-item__head').trigger('click')
    expect(w.find('.event-item__trace').exists()).toBe(false)
  })

  it('clicking the row body opens the payload once', async () => {
    const w = mountPanel(makeSession())
    await flushPromises()
    await w.find('.event-item__head').trigger('click')
    expect(w.findAll('.event-item__trace')).toHaveLength(1)
    expect(w.find('.event-item__trace').text()).toContain('ok')
  })

  it('highlights JSON payloads with token spans', async () => {
    const objLog = {
      ok: true,
      data: {
        enabled: true,
        entries: [
          {
            t: T0,
            l: T0,
            n: 1,
            type: 'port',
            device: 'DevA',
            value: { name: 'x', count: 3, flag: true, none: null }
          }
        ],
        total: 1,
        dropped: 0
      }
    }
    const w = mountPanel(makeSession(statsData(), objLog))
    await flushPromises()
    await w.find('.event-item__head').trigger('click')
    const tree = w.find('.event-item__trace')
    // У port-события раскрывается само value: root + 4 поля.
    expect(tree.findAll('.jv-node__key')).toHaveLength(5)
    expect(tree.find('.jv-node__head').text()).toContain('4')
    expect(tree.findAll('.jv-node__value--str')).toHaveLength(1)
    expect(tree.findAll('.jv-node__value--num')).toHaveLength(1)
    expect(tree.findAll('.jv-node__value--bool')).toHaveLength(1)
    expect(tree.findAll('.jv-node__value--null')).toHaveLength(1)
  })

  it('shows empty notice when stats has no entries', async () => {
    const emptyLog = { ok: true, data: { enabled: true, entries: [], total: 0, dropped: 0 } }
    const w = mountPanel(makeSession(statsData(), emptyLog))
    await flushPromises()
    expect(w.find('.svc-jrn__notice').text()).toBe('Записей за выбранный период нет')
  })

  it('shows the error text when a command fails', async () => {
    const session = { command: vi.fn(async () => ({ ok: false, error: 'journal off' })) }
    const w = mountPanel(session)
    await flushPromises()
    expect(w.find('.svc-jrn__notice--error').text()).toBe('journal off')
  })

  it('reloads when the sid changes and resets the zoom history', async () => {
    const session = makeSession()
    const w = mountPanel(session)
    await flushPromises()
    await brush(w, 0, 24)
    await w.setProps({ sid: 'svc-b' })
    await flushPromises()
    expect(w.find('.jrn-bc').exists()).toBe(false)
    const calls = session.command.mock.calls.filter((c) => c[0] === 'serviceLogStats').map((c) => c[1].service)
    expect(calls).toEqual(['svc-a', 'svc-a', 'svc-b'])
  })
})
