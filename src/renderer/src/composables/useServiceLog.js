// Машина состояния журнала сервиса: фильтры, история brush-зума и цикл
// обновления за ServiceJournalPanel. Пока запрос в полёте, элементы управления
// заблокированы флагом `loading`, поэтому обновление не может быть потеряно или
// перемешано вводом пользователя. Единственное событие, способное прийти в
// полёте, — смена сервиса; коалесинг перезагрузок делает RefreshGate.
import { computed, ref, watch } from 'vue'
import { normalizeLog, normalizeStats, mergeLogs, filterJournal } from '../journal/journal-adapter.js'
import { PRESETS, LIMITS, pickInterval, BUCKET_FETCH_LIMIT } from '../journal/journal-presets.js'
import { formatRange } from '../utils/format-time.js'
import { RefreshGate } from './refresh-gate.js'

export function useServiceLog({ sid, command, devices = computed(() => []) }) {
  const preset = ref('7d')
  const limit = ref(50)
  const device = ref('')
  // Выбор в легенде таймлайна — он же фильтр строк журнала.
  const typeFilter = ref([])
  // История brush-зума: каждый уровень — выбранное рамкой окно { t, e };
  // последний уровень — текущий вид, корень — период пресета.
  const zoomStack = ref([])
  const loading = ref(false)
  const error = ref('')
  const stats = ref(false)
  const journal = ref(false)

  const sortedDevices = computed(() => [...devices.value].sort((a, b) => a.localeCompare(b)))

  const presetOf = () => PRESETS.find((p) => p.value === preset.value) || PRESETS[0]
  const sinceOf = () => presetOf().since || 'now'
  const userLimit = () => {
    // Сервер отклоняет нечисловые limit; fallback на значение по умолчанию.
    const lim = Number(limit.value)
    return Number.isFinite(lim) && lim > 0 ? lim : 50
  }

  // Текущий вид: верх истории brush-зума или корень пресета. Интервал бакетов
  // всегда подбирается по длительности окна — фиксированного бакета нет.
  const currentLevel = computed(() => {
    if (zoomStack.value.length) {
      const l = zoomStack.value[zoomStack.value.length - 1]
      return { period: `${l.t}:${l.e}`, interval: pickInterval(l.e - l.t) }
    }
    const p = presetOf()
    return { period: p.period, interval: pickInterval(p.span) }
  })

  // Окно журнала: самый узкий выбранный brush-уровень.
  const journalWindow = computed(() => {
    if (zoomStack.value.length) {
      const l = zoomStack.value[zoomStack.value.length - 1]
      return { t: l.t, e: l.e }
    }
    return null
  })

  const rootLabel = computed(() => presetOf().value)

  /**
   * Загрузка журнала с серверным фильтром по выбранным типам (до limit):
   * API принимает один тип за вызов, поэтому несколько типов запрашиваются
   * параллельно и сливаются (см. mergeLogs).
   */
  // command — обёртка приложения: отвечает {ok, data|error}; приводим к данным.
  const unwrap = (res) => {
    if (res && res.ok === false) throw new Error(res.error || 'command failed')
    return res && res.data !== undefined ? res.data : res
  }

  const fetchLog = (id) => {
    const jw = journalWindow.value
    const base = {
      service: id,
      // Окно zoom сужается brush'ем — выбираем более широкую выборку.
      limit: jw ? Math.max(userLimit(), BUCKET_FETCH_LIMIT) : userLimit(),
      device: device.value,
      since: jw ? jw.t : sinceOf()
    }
    if (jw) base.until = jw.e
    const types = typeFilter.value
    if (types.length === 0) return command('serviceLog', base).then(unwrap)
    if (types.length === 1) return command('serviceLog', { ...base, type: types[0] }).then(unwrap)
    return Promise.all(types.map((ty) => command('serviceLog', { ...base, type: ty }).then(unwrap))).then(
      (results) => mergeLogs(results, base.limit)
    )
  }

  const refresh = async () => {
    if (!sid()) return
    return gate.run()
  }

  const gate = new RefreshGate(
    async () => {
      const id = sid()
      error.value = ''
      try {
        const level = currentLevel.value
        const [statsRaw, logRaw] = await Promise.all([
          command('serviceLogStats', {
            service: id,
            period: level.period,
            interval: level.interval,
            devices: device.value ? [device.value] : []
          }),
          fetchLog(id)
        ])
        stats.value = normalizeStats(unwrap(statsRaw))
        const jRaw = filterJournal(normalizeLog(unwrap(logRaw)), {
          window: journalWindow.value,
          device: device.value,
          limit: userLimit()
        })
        // Всегда используем total из stats (точный для периода): total серверного
        // serviceLog — это счётчик за всё время.
        jRaw.total = stats.value.total
        journal.value = jRaw
      } catch (e) {
        stats.value = false
        journal.value = false
        error.value = e && e.message ? e.message : String(e)
      }
    },
    (v) => {
      loading.value = v
    }
  )

  const onBrush = (t0, t1) => {
    if (!Number.isFinite(t0) || !Number.isFinite(t1)) return
    zoomStack.value = [...zoomStack.value, { t: Math.round(t0), e: Math.round(t1) }]
    refresh()
  }
  const onBreadcrumbClick = (levelIndex) => {
    if (levelIndex < 0) zoomStack.value = []
    else zoomStack.value = zoomStack.value.slice(0, levelIndex + 1)
    refresh()
  }
  const onZoomReset = () => {
    zoomStack.value = []
    refresh()
  }
  const onPresetChange = () => {
    // История zoom принадлежит конкретной разбивке — новый пресет её сбрасывает.
    zoomStack.value = []
    refresh()
  }
  // Легенда фильтрует журнал: перезагружаем, чтобы в журнале был полный набор
  // строк выбранных типов. Повторный фильтр загруженной пачки неверен: например,
  // «Notify 28» покажет лишь те notify, что попали в последние 50 строк.
  const onTypesChange = (v) => {
    typeFilter.value = v
    refresh()
  }

  // Перезагрузка при смене сервиса (тот же компонент, другой :sid).
  watch(
    () => sid(),
    (id) => {
      if (!id) return
      // Устройства, выбор легенды и история zoom специфичны для сервиса — сбрасываем.
      device.value = ''
      typeFilter.value = []
      zoomStack.value = []
      refresh()
    },
    { immediate: true }
  )

  return {
    PRESETS,
    LIMITS,
    preset,
    limit,
    device,
    devices: sortedDevices,
    typeFilter,
    zoomStack,
    loading,
    error,
    stats,
    journal,
    rootLabel,
    formatRange,
    refresh,
    onTypesChange,
    onBrush,
    onZoomReset,
    onBreadcrumbClick,
    onPresetChange
  }
}
