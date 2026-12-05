// Состояние раздела «AI Проверки»: лента отчётов ведёт сам фид
// (aiVerifyReportList), здесь — спецификация (aiVerifySpec) и ручная
// пересборка бандла улик (aiVerifyEvidence). Вердикты пишет аналитик по MCP
// (aiVerifyReportAdd), UI наблюдает.
export class AiVerifyState {
  constructor(sid) {
    this.sid = sid
    this.spec = null
    this.specError = null
  }

  async loadSpec(command) {
    const res = await command('aiVerifySpec', { service: this.sid })
    if (res.ok) {
      this.spec = res.data && typeof res.data === 'object' ? res.data : null
      this.specError = null
    } else {
      this.spec = null
      this.specError = res.error || 'aiVerifySpec failed'
    }
    return res
  }

  // Ручная пересборка бандла улик (чистое чтение, во ленте не оставляет
  // следа): например после рестарта мастера, пока аналитика не дёрнули.
  async collectEvidence(command) {
    return command('aiVerifyEvidence', { service: this.sid, window: 'now-1h:now' })
  }
}
