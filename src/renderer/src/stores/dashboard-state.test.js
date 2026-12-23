// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { DashboardState } from '../stores/dashboard-state.js'

let calls
let responder

function mockSession(reply) {
  calls = []
  responder = reply
  window.v2 = {
    session: {
      command: async (cmd, payload) => {
        calls.push({ cmd, payload })
        return typeof responder === 'function' ? responder(cmd, payload) : responder
      },
    },
  }
}

const dashboard = { version: 1, devices: [{ id: 'Counter1' }] }

describe('DashboardState', () => {
  beforeEach(() => mockSession({ ok: true }))
  afterEach(() => delete window.v2)

  it('hasDashboard:false → status empty, no error (absent file is not an error)', async () => {
    mockSession({ ok: true, data: { service: 'svc', hasDashboard: false, valid: false, dashboardPath: 'services/svc.dashboard.json', problems: [], warnings: [], dashboard: null } })
    const state = new DashboardState()
    await state.load('svc')
    expect(state.state.status).toBe('empty')
    expect(state.state.dashboard).toBeNull()
    expect(state.state.error).toBeNull()
  })

  it('hasDashboard && !valid → status invalid with problems, dashboard null', async () => {
    mockSession({ ok: true, data: { service: 'svc', hasDashboard: true, valid: false, dashboardPath: 'services/svc.dashboard.json', problems: ['version must be 1'], warnings: [], dashboard: null } })
    const state = new DashboardState()
    await state.load('svc')
    expect(state.state.status).toBe('invalid')
    expect(state.state.dashboard).toBeNull()
    expect(state.state.problems).toEqual(['version must be 1'])
    expect(state.state.error).toBeNull()
  })

  it('hasDashboard && valid → status ready, dashboard passthrough with warnings', async () => {
    mockSession({ ok: true, data: { service: 'svc', hasDashboard: true, valid: true, dashboardPath: 'services/svc.dashboard.json', problems: [], warnings: ['metric not declared'], dashboard } })
    const state = new DashboardState()
    await state.load('svc')
    expect(state.state.status).toBe('ready')
    expect(state.state.dashboard).toEqual(dashboard)
    expect(state.state.warnings).toEqual(['metric not declared'])
    expect(state.state.error).toBeNull()
  })

  it('command error resolves to status error without rejecting', async () => {
    mockSession({ ok: false, error: 'MASTER_NO_ACCESS' })
    const state = new DashboardState()
    await expect(state.load('svc')).resolves.toBe(state.state)
    expect(state.state.status).toBe('error')
    expect(state.state.error).toBe('MASTER_NO_ACCESS')
  })

  it('missing session resolves to status error', async () => {
    delete window.v2
    const state = new DashboardState()
    await state.load('svc')
    expect(state.state.status).toBe('error')
    expect(state.state.error).toBeTruthy()
  })

  it('caches the load per service; reload re-requests; another service re-requests', async () => {
    mockSession({ ok: true, data: { service: 'svc', hasDashboard: true, valid: true, dashboardPath: null, problems: [], warnings: [], dashboard } })
    const state = new DashboardState()
    await state.load('svc')
    await state.load('svc')
    expect(calls).toHaveLength(1)
    await state.reload('svc')
    expect(calls).toHaveLength(2)
    await state.load('other')
    expect(calls).toHaveLength(3)
    expect(calls[2].payload).toEqual({ service: 'other' })
  })
})