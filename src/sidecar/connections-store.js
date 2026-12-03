import fs from 'node:fs'
import crypto from 'node:crypto'

// Файл подключений живёт в каталоге данных (AppPaths) и не попадает в renderer:
// приватные ключи читаются только здесь. Импорт/экспорт — путь даёт оболочка
// (Tauri показывает нативный диалог), sidecar только читает/пишет файл.
const FILE = 'connections.json'

function uid(len = 12) {
  return crypto.randomUUID().replace(/-/g, '').slice(0, len)
}

export class ConnectionsStore {
  constructor(paths) {
    this.paths = paths
  }

  file() {
    return this.paths.file(FILE)
  }

  list() {
    try {
      const data = JSON.parse(fs.readFileSync(this.file(), 'utf8'))
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  }

  get(id) {
    return this.list().find((c) => c.id === id) || null
  }

  add(conn) {
    const list = this.list()
    const item = this.normalize({ ...conn, id: uid() })
    list.push(item)
    this.save(list)
    return item
  }

  update(conn) {
    const list = this.list()
    const i = list.findIndex((c) => c.id === conn.id)
    if (i === -1) throw new Error('Подключение не найдено: ' + conn.id)
    list[i] = this.normalize({ ...list[i], ...conn })
    this.save(list)
    return list[i]
  }

  remove(id) {
    const list = this.list().filter((c) => c.id !== id)
    this.save(list)
    return list.length
  }

  // Слияние по id: существующие обновляются, новые добавляются.
  importFrom(items) {
    if (!Array.isArray(items)) throw new Error('Ожидался массив подключений')
    const byId = new Map(this.list().map((c) => [c.id, c]))
    for (const c of items) {
      const item = this.normalize({ ...c, id: c.id || uid() })
      byId.set(item.id, item)
    }
    const merged = [...byId.values()]
    this.save(merged)
    return merged.length
  }

  exportTo() {
    return this.list()
  }

  save(list) {
    this.paths.ensure()
    fs.writeFileSync(this.file(), JSON.stringify(list, null, 2), 'utf8')
  }

  // Нормализация полей — защита от случайных/несуществующих полей.
  normalize(c) {
    return {
      id: c.id || uid(),
      name: String(c.name || '').trim(),
      address: String(c.address || '').trim(),
      secret: String(c.secret || '').trim(),
      private: String(c.private || ''),
      description: String(c.description || '').trim()
    }
  }
}
