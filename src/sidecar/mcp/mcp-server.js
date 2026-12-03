import { McpJournal } from './mcp-journal.js'

// Stateless HTTP-сервер Model Context Protocol (как в эталонном vrack2-mcp):
// один POST /mcp — один сервер+транспорт, сессии не ведутся. Транспорт —
// streamable HTTP из @modelcontextprotocol/sdk. Инструменты (commands_list,
// command_info, command_execute) выполняет McpTools через текущую сессию,
// каждый вызов пишется в McpJournal и пушится окну как 'mcp:event'.
// Зависимости MCP грузятся лениво — только при старте сервера. Динамический
// import() с литералом понимают и Node (dev: sidecar запускается из исходников),
// и сборщик prod-sidecar'а (inlineDynamicImports ⇒ всё в одном файле).
async function loadDeps() {
  const [sdk, transportMod, expressMod, zodMod] = await Promise.all([
    import('@modelcontextprotocol/sdk/server/mcp.js'),
    import('@modelcontextprotocol/sdk/server/streamableHttp.js'),
    import('express'),
    import('zod')
  ])
  return { sdk, transportMod, express: expressMod.default || expressMod, z: zodMod.z || zodMod }
}

export class McpServer {
  constructor(tools, settingsStore, events, info) {
    this.tools = tools
    this.settingsStore = settingsStore
    this.events = events
    this.info = info
    this.journal = new McpJournal()
    this.http = null
    this.error = null
  }

  settings() {
    return this.settingsStore.get()
  }

  status() {
    const s = this.settings()
    return {
      running: !!this.http,
      port: s.port,
      host: s.host || '0.0.0.0',
      tokenProtected: !!s.token,
      endpoint: `http://${s.host || '127.0.0.1'}:${s.port}/mcp`,
      error: this.error,
    }
  }

  _push(event, payload) {
    this.events.send('mcp:event', { event, payload })
  }

  // Записывает вызов в журнал, шлёт событие окну и отдаёт MCP-ответ.
  async runTool(name, args, call) {
    const started = Date.now()
    try {
      const result = await call()
      const entry = this.journal.add({
        tool: name,
        args: args ?? null,
        ok: true,
        ms: Date.now() - started,
        summary: JSON.stringify(result ?? {}),
      })
      this._push('journal', entry)
      return { content: [{ type: 'text', text: JSON.stringify(result ?? {}, null, 2) }] }
    } catch (e) {
      const entry = this.journal.add({
        tool: name,
        args: args ?? null,
        ok: false,
        ms: Date.now() - started,
        summary: (e && e.message) || String(e),
      })
      this._push('journal', entry)
      return {
        content: [{ type: 'text', text: JSON.stringify({ error: (e && e.message) || String(e) }) }],
        isError: true,
      }
    }
  }

  // Определения инструментов — отделены от HTTP-обвязки, чтобы логику можно
  // было тестировать без транспорта.
  toolDefinitions(z) {
    const tools = this.tools
    return [
      {
        name: 'commands_list',
        meta: {
          title: 'Platform commands list',
          description:
            'Compact table of all commands available on the CURRENT V2 Manager session (current connection and API key): ' +
            'the commands registered in the platform Master plus service submaster commands (serviceCommandsList, ...). ' +
            'Use it to discover what can be called. For the full card of one command use command_info. ' +
            'Execute commands with command_execute.',
          inputSchema: {},
        },
        handler: () => this.runTool('commands_list', {}, () => tools.listCommands()),
      },
      {
        name: 'command_info',
        meta: {
          title: 'Platform command info',
          description:
            'Full compact card of a command: description, level, owner, parameters (name, type, required, description, example) ' +
            'and the return shape (object fields or array item, recursively). Command names — see commands_list.',
          inputSchema: { name: z.string().describe('Command name (see commands_list), e.g. "serviceStart", "serviceCommandsList"') },
        },
        handler: ({ name }) => this.runTool('command_info', { name }, () => tools.commandInfo(name)),
      },
      {
        name: 'command_execute',
        meta: {
          title: 'Platform command execute',
          description:
            'Execute a platform command on the current V2 Manager session by name with its parameters. ' +
            'Command names — from commands_list or from the return of serviceCommandsList {service}. ' +
            'Service submaster commands require the "service" parameter (the service must be running). ' +
            'The platform Master validates the parameters and enforces the access level of the current key.',
          inputSchema: {
            name: z.string().describe('Command name (see commands_list or serviceCommandsList), e.g. "serviceStart", "serviceLog", "serviceCommandsList"'),
            data: z.record(z.any()).describe('Command parameters as a JSON object ({} if the command takes none)').optional(),
          },
        },
        handler: ({ name, data }) => this.runTool('command_execute', { name, data: data ?? {} }, () => tools.commandExecute(name, data || {})),
      },
    ]
  }

  makeSdkServer(mod, z) {
    const server = new mod.McpServerImpl(
      { name: 'vrack2-manager', version: (this.info && this.info.version) || '0.0.0' },
      { capabilities: { tools: {} } }
    )
    for (const def of this.toolDefinitions(z)) {
      server.registerTool(def.name, def.meta, def.handler)
    }
    return server
  }

  async start() {
    if (this.http) return this.status()
    const settings = this.settings()
    const { sdk, transportMod, express, z } = await loadDeps()
    const { McpServer: McpServerImpl } = sdk
    const { StreamableHTTPServerTransport } = transportMod

    const app2 = express()
    app2.use(express.json({ limit: '1mb' }))
    if (settings.token) {
      app2.use('/mcp', (req, res, next) => {
        if ((req.headers['authorization'] || '') !== `Bearer ${settings.token}`) {
          return res.status(401).json({ error: 'Unauthorized' })
        }
        return next()
      })
    }

    const handlePost = async (req, res) => {
      let transport = null
      let server = null
      try {
        transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined })
        server = this.makeSdkServer({ McpServerImpl }, z)
        await server.connect(transport)
        await transport.handleRequest(req, res, req.body)
      } catch (e) {
        this.error = (e && e.message) || String(e)
        this._push('status', this.status())
        if (!res.headersSent) {
          res.status(500).json({ jsonrpc: '2.0', id: null, error: { code: -32603, message: this.error } })
        }
      } finally {
        try { await transport?.close() } catch { /* cleanup */ }
        try { await server?.close() } catch { /* cleanup */ }
      }
    }

    app2.post('/mcp', (req, res) => { void handlePost(req, res) })
    app2.get('/mcp', (_req, res) => res.status(405).json({ error: 'Stateless MCP server: use POST /mcp' }))
    app2.delete('/mcp', (_req, res) => res.status(405).json({ error: 'Stateless MCP server: sessions are not supported' }))

    await new Promise((resolve, reject) => {
      const http = app2.listen(settings.port, settings.host, () => {
        this.http = http
        this.error = null
        this._push('status', this.status())
        resolve()
      })
      http.once('error', (e) => {
        this.http = null
        this.error = (e && e.message) || String(e)
        this._push('status', this.status())
        reject(e)
      })
    })
    return this.status()
  }

  async stop() {
    if (!this.http) return this.status()
    const http = this.http
    this.http = null
    await new Promise((resolve) => http.close(resolve))
    this.error = null
    this._push('status', this.status())
    return this.status()
  }

  // Смена настроек — единственный авторитетный путь: сохраняем, затем
  // сверяем состояние: выключен — остановить, включён — стартовать
  // (с новым портом/хостом/токеном, если уже слушал).
  async saveSettings(next) {
    const saved = this.settingsStore.save(next)
    if (this.http) await this.stop()
    if (saved.enabled) await this.start()
    return this.status()
  }

  log() {
    return this.journal.entries()
  }

  clearLog() {
    this.journal.clear()
    return { ok: true }
  }
}
