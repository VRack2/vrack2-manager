import fs from 'node:fs'
import path from 'node:path'
import { Result } from '../session/result.js'

// connections:* — CRUD подключений + импорт/экспорт.
// Диалог выбора файла делает оболочка (нативный Tauri-диалог), sidecar
// оперирует готовым путём. Методы *-data — тот же импорт/экспорт по содержимому
// файла: резервный путь для запуска renderer'а в обычном браузере.
export class ConnectionsRoutes {
  constructor({ store, testConnection }) {
    this.store = store
    this.testConnection = testConnection
  }

  register(routes) {
    routes.register('connections:list', () => Result.ok(this.store.list()))
    routes.register('connections:add', (conn) => Result.run(() => this.store.add(conn)))
    routes.register('connections:update', (conn) => Result.run(() => this.store.update(conn)))
    routes.register('connections:remove', (id) => Result.run(() => this.store.remove(id)))
    routes.register('connections:test', (conn) => this.test(conn))
    routes.register('connections:export-to', (file) => Result.run(() => this.writeTo(file)))
    routes.register('connections:import-from', (file) => Result.run(() => this.readFrom(file)))
    routes.register('connections:export-data', () => Result.ok(this.exportData()))
    routes.register('connections:import-data', (text) => Result.run(() => this.readText(text)))
  }

  async test(conn) {
    // Берём подключение из стора (как session:open), чтобы данные были актуальными.
    const stored = (conn && this.store.get(conn.id)) || conn
    return this.testConnection(stored)
  }

  writeTo(file) {
    if (!file) throw new Error('Файл для экспорта не выбран')
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(this.store.exportTo(), null, 2), 'utf8')
    return file
  }

  readFrom(file) {
    if (!file) throw new Error('Файл для импорта не выбран')
    const total = this.store.importFrom(this.parse(fs.readFileSync(file, 'utf8')))
    return { total, file }
  }

  exportData() {
    return { fileName: 'vrack2-connections.json', json: JSON.stringify(this.store.exportTo(), null, 2) }
  }

  readText(text) {
    return { total: this.store.importFrom(this.parse(text)) }
  }

  parse(text) {
    let parsed
    try {
      parsed = JSON.parse(text)
    } catch (e) {
      throw new Error('Некорректный JSON: ' + e.message)
    }
    if (!Array.isArray(parsed)) throw new Error('Ожидался массив подключений')
    return parsed
  }
}
