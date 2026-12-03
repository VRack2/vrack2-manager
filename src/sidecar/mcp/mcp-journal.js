// Кольцевой журнал обмена MCP-сервера: одна запись на каждый вызов инструмента
// (имя, аргументы, статус, краткий итог). Старые записи вытесняются новыми.
export const MAX_ENTRIES = 500

let nextId = 1

export class McpJournal {
  constructor(max = MAX_ENTRIES) {
    this.max = max
    this.items = []
  }

  add(entry) {
    const item = {
      id: nextId++,
      time: Date.now(),
      tool: entry.tool || '',
      args: entry.args ?? null,
      ok: !!entry.ok,
      ms: entry.ms ?? null,
      // Для журнала важна лишь суть ответа/ошибки — полный payload не храним.
      summary: String(entry.summary ?? '').slice(0, 800),
    }
    this.items.push(item)
    if (this.items.length > this.max) this.items.splice(0, this.items.length - this.max)
    return item
  }

  // Новые сверху — так удобнее читать в UI.
  entries() {
    return [...this.items].reverse()
  }

  clear() {
    this.items = []
  }
}
