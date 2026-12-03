// Метаданные приложения для sidecar'а: версия и платформа.
// В Electron их давали `app.getVersion()` и `process.platform`; теперь их
// передаёт Tauri-оболочка переменными V2_APP_VERSION / V2_PLATFORM, а без
// оболочки (dev в браузере, тесты) берются значения по умолчанию.
export class AppInfo {
  constructor(version, platform) {
    this.version = version
    this.platform = platform
  }

  static fromEnv(env = process.env, fallbackVersion = '0.1.0') {
    return new AppInfo(
      String(env.V2_APP_VERSION || fallbackVersion),
      String(env.V2_PLATFORM || process.platform)
    )
  }

  snapshot() {
    return { version: this.version, platform: this.platform }
  }
}
