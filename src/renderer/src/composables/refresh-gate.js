// Коалесинг перезагрузок: пока load() в полёте, повторный run() не запускает
// второй запрос, а помечает pending — загрузка повторяется сразу после
// текущей. Флаг loading пробрасывается в реактивное состояние через onLoading.
export class RefreshGate {
  constructor(load, onLoading) {
    this.load = load
    this.onLoading = onLoading
    this.loading = false
    this.pending = false
  }

  async run() {
    if (this.loading) {
      this.pending = true
      return
    }
    this.loading = true
    this.onLoading(true)
    try {
      await this.load()
    } finally {
      this.loading = false
      this.onLoading(false)
      if (this.pending) {
        this.pending = false
        this.run()
      }
    }
  }
}
