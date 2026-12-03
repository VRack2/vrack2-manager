// Файловые диалоги renderer'а — замена Electron `dialog.showSaveDialog` и
// `showOpenDialog`. В приложении диалог нативный: Tauri IPC (invoke) →
// Rust → NSOpenPanel/Win32; возвращается путь, а файл читает sidecar.
// В обычном браузере (dev без оболочки) пути нет, поэтому резервный путь —
// download и <input type=file> с содержимым файла в теле запроса.
// Функция invoke, если renderer запущен внутри Tauri (withGlobalTauri).
const tauriInvoke = () => {
  const tauri = typeof window !== 'undefined' ? window.__TAURI__ : null
  if (!tauri || !tauri.core || typeof tauri.core.invoke !== 'function') return null
  return tauri.core.invoke.bind(tauri.core)
}

export class FileDialogs {
  get native() {
    return !!tauriInvoke()
  }

  // null — пользователь отменил выбор (или Tauri-диалогов нет).
  async savePath(defaultName) {
    const call = tauriInvoke()
    if (!call) return null
    return (await call('save_json_file', { defaultName })) || null
  }

  async pickPath() {
    const call = tauriInvoke()
    if (!call) return null
    return (await call('open_json_file')) || null
  }

  download(fileName, text) {
    if (typeof document === 'undefined') return
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    link.click()
    // Blob-ссылка выбирается асинхронно: снять URL сразу = отменить загрузку.
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  // Браузерный резерв: выбор файла с его содержимым (null — отмена).
  pickText() {
    if (typeof document === 'undefined') return Promise.resolve(null)
    return new Promise((resolve) => {
      const input = document.createElement('input')
      input.type = 'file'
      input.accept = 'application/json,.json'
      input.onchange = async () => {
        const file = input.files && input.files[0]
        if (!file) return resolve(null)
        try {
          resolve({ name: file.name, text: await file.text() })
        } catch {
          resolve(null)
        }
      }
      input.click()
    })
  }
}
