// Логика трёх MCP-инструментов (по образцу устройства vrack2-mcp из платформы):
//   commands_list   — таблица команд текущей связи,
//   command_info    — компактная карточка команды (параметры и форма return),
//   command_execute — прямое выполнение команды текущим подключением и ключом.
// Все команды идут через SessionManager — то есть ровно через ту же живую
// WebSocket-связь и тот же API-ключ, что и весь интерфейс V2 Manager;
// валидацию параметров и уровень доступа обеспечивает Master платформы.

// Внутренние команды платформы скрыты из каталога и отклоняются при выполнении
// (тот же набор, что в эталонном Mcp).
export const HIDDEN_COMMANDS = new Set([
  'apiKeyAuth',
  'apiPrivateAuth',
  'channelJoin',
  'channelLeave',
  'structureUpdate',
  'commandsList',
])

export class McpTools {
  constructor(sessionManager) {
    this.session = sessionManager
  }

  async exec(command, data = {}) {
    const res = await this.session.command(command, data)
    if (!res || !res.ok) throw new Error((res && res.error) || `Команда "${command}" не выполнена`)
    return res.data
  }

  async listCommands() {
    const data = (await this.exec('commandsList', {})) || {}
    const rows = Object.keys(data)
      .filter((name) => !HIDDEN_COMMANDS.has(name))
      .sort()
      .map((name) => [name, data[name].description || data[name].short || '', data[name].level])
    return { count: rows.length, captions: ['name', 'description', 'level'], rows }
  }

  async commandInfo(name) {
    if (HIDDEN_COMMANDS.has(name)) {
      throw new Error(`Команда "${name}" недоступна через MCP (внутренняя команда платформы)`)
    }
    const data = (await this.exec('commandsList', {})) || {}
    const raw = data[name]
    if (!raw) {
      const available = Object.keys(data).filter((n) => !HIDDEN_COMMANDS.has(n)).sort().join(', ')
      throw new Error(`Команда "${name}" не найдена. Доступны: ${available}`)
    }
    return this.commandCard(name, raw)
  }

  async commandExecute(name, data = {}) {
    if (!name) throw new Error('Не указано имя команды (see commands_list)')
    if (HIDDEN_COMMANDS.has(name)) {
      throw new Error(`Команда "${name}" недоступна через MCP (внутренняя команда платформы)`)
    }
    // Как в эталонном Mcp: catalog of a running service comes back as a huge
    // raw map — compact it to the same table format as commands_list; and a
    // single service command card is built from that catalog on the fly.
    if (name === 'serviceCommandsList') {
      return this.compactList(await this.exec(name, data))
    }
    if (name === 'serviceCommandInfo') {
      const catalog = await this.exec('serviceCommandsList', { service: data.service })
      const raw = catalog && catalog[data.command]
      if (!raw) throw new Error(`Команда "${data.command}" не найдена в сервисе "${data.service}"`)
      return this.commandCard(data.command, raw)
    }
    return this.exec(name, data || {})
  }

  compactList(data) {
    const rows = Object.keys(data || {})
      .sort()
      .map((name) => [name, data[name].description || data[name].short || '', data[name].level])
    return { count: rows.length, captions: ['name', 'description', 'level'], rows }
  }

  // --- Компакция карточек команд — как в эталонном vrack2-mcp ---

  paramType(p) {
    let t = (p && p.type) || 'any'
    for (const r of (p && p.rules) || []) {
      if (r && r.name === 'maxLength' && r.args) t = `${t}(${r.args})`
    }
    return t
  }

  compactRule(rule) {
    const out = {}
    if (!rule) return out
    if (rule.type) out.t = rule.type
    if (rule.description) out.d = rule.description
    if (rule.default !== undefined) out.def = rule.default
    for (const r of rule.rules || []) {
      if (r && r.name === 'fields' && r.args && typeof r.args === 'object') {
        const rows = []
        for (const [name, field] of Object.entries(r.args)) {
          const fr = (field && field.rule) || field
          if (!fr || typeof fr !== 'object' || !fr.type) continue
          const nested = (fr.rules || []).some((cr) => cr && (cr.name === 'fields' || cr.name === 'contain'))
          rows.push([name, fr.type, fr.description || '', nested ? this.compactRule(fr) : null])
        }
        if (rows.length) {
          out.captions = ['field', 'type', 'description', 'detail']
          out.rows = rows
        }
      } else if (r && r.name === 'contain' && r.args && r.args.rule) {
        out.item = this.compactRule(r.args.rule)
      }
    }
    return out
  }

  commandCard(name, raw) {
    const cmd = JSON.parse(JSON.stringify(raw))
    const rows = []
    for (const [pname, p] of Object.entries(cmd.rules || {})) {
      let d = (p && p.description) || ''
      if (p && p.default !== undefined) d = d ? `${d} (default: ${JSON.stringify(p.default)})` : `default: ${JSON.stringify(p.default)}`
      rows.push([pname, this.paramType(p), !!(p && p.require), d, p && p.example !== undefined && p.example !== '' ? p.example : null])
    }
    const card = {
      n: cmd.command || name,
      d: cmd.description || cmd.short || '',
      lvl: cmd.level,
      owner: cmd.owner || '',
      params: { captions: ['name', 'type', 'required', 'description', 'example'], rows },
    }
    if (cmd.return) card.return = this.compactRule(cmd.return)
    return card
  }
}
