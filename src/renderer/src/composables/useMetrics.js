import { reactive, onBeforeUnmount } from 'vue'
import { RefreshGate } from './refresh-gate.js'

// Поллинг метрик через MetricFeed: история точек + настройки графиков.
export function useMetrics({ feed, periodMs = 6 * 3600 * 1000, intervalMs = 15000 }) {
  const state = reactive({
    periodMs,
    intervalMs,
    chartSize: 'middle',
    vAlign: 1,
    history: [],
    error: null,
    loading: false,
    running: false
  })

  // Запрос во время незавершённой загрузки (быстрый выбор нескольких метрик)
  // догружается сразу после текущей, не дожидаясь следующего тика.
  const gate = new RefreshGate(
    async () => {
      const { points, error } = await feed.load(state.periodMs)
      state.history = points
      state.error = error
    },
    (v) => {
      state.loading = v
    }
  )

  function refresh() {
    return gate.run()
  }

  let timer = null

  function start() {
    if (state.running) return
    state.running = true
    refresh()
    timer = setInterval(refresh, state.intervalMs)
  }

  function stop() {
    state.running = false
    if (timer) {
      clearInterval(timer)
      timer = null
    }
  }

  function setPeriod(ms) {
    state.periodMs = ms
    refresh()
  }

  function setIntervalMs(ms) {
    state.intervalMs = ms
    if (state.running && timer) {
      clearInterval(timer)
      timer = setInterval(refresh, state.intervalMs)
    }
  }

  function setChartSize(size) {
    if (size !== 'low' && size !== 'middle' && size !== 'high') return
    state.chartSize = size
  }

  function setVAlign(mode) {
    state.vAlign = mode === 2 ? 2 : 1
  }

  onBeforeUnmount(stop)

  return { state, start, stop, refresh, setPeriod, setIntervalMs, setChartSize, setVAlign }
}
