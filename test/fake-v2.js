// Fake window.v2 bridge for renderer tests.
// Records every call and returns configurable responses, so UI tests can
// assert both the DOM and exactly which IPC method was invoked with what.
export function makeFakeV2({ connections = [], responses = {}, session } = {}) {
  const calls = []
  const data = connections.map((c) => ({ ...c }))
  const sessionListeners = []
  let seq = 1

  const api = {
    list: async () => {
      calls.push('list')
      return responses.list ?? { ok: true, data: data.map((c) => ({ ...c })) }
    },
    add: async (conn) => {
      calls.push('add')
      const item = { id: 'gen' + seq++, ...conn }
      data.push(item)
      return responses.add ?? { ok: true, data: { ...item } }
    },
    update: async (conn) => {
      calls.push('update')
      const i = data.findIndex((c) => c.id === conn.id)
      if (i !== -1) data[i] = { ...data[i], ...conn }
      return responses.update ?? { ok: true, data: { ...conn } }
    },
    remove: async (id) => {
      calls.push('remove')
      const i = data.findIndex((c) => c.id === id)
      if (i !== -1) data.splice(i, 1)
      return responses.remove ?? { ok: true, data: data.length }
    },
    test: async () => {
      calls.push('test')
      return (
        responses.test ?? {
          ok: true,
          level: 1,
          clientId: 25,
          info: { os: { platform: 'darwin' }, node: { version: 'v26.12.1' } }
        }
      )
    },
    export: async () => {
      calls.push('export')
      return responses.export ?? { ok: true, data: '/tmp/connections.json' }
    },
    import: async () => {
      calls.push('import')
      return responses.import ?? { ok: true, data: { total: data.length, file: '/tmp/connections.json' } }
    }
  }

  const defaultSnapshot = { id: 'c1', status: 'connected', level: 1, clientId: 1, systemInfo: null, error: null }
  const sessionApi = {
    open: async (id) => {
      calls.push('session.open')
      if (session && session.open) return session.open(id)
      return { ok: true, data: (session && session.snapshot) || { ...defaultSnapshot, id } }
    },
    close: async () => {
      calls.push('session.close')
      return { ok: true }
    },
    sync: async () => {
      calls.push('session.sync')
      if (session && session.sync) return session.sync()
      return { ok: false, error: 'Нет активной сессии' }
    },
    command: async (cmd, payload) => {
      calls.push('session.command:' + cmd)
      if (session && session.command) return session.command(cmd, payload)
      return { ok: true, data: null }
    },
    on: (cb) => {
      sessionListeners.push(cb)
      return () => {
        const i = sessionListeners.indexOf(cb)
        if (i !== -1) sessionListeners.splice(i, 1)
      }
    },
    // test helper: simulate a main -> renderer push
    emit: (event, payload) => sessionListeners.forEach((cb) => cb({ event, payload }))
  }

  return { v2: { connections: api, session: sessionApi }, calls, data }
}
