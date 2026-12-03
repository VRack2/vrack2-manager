import { ref } from 'vue'

// Глобальное хранилище темы. Токены определены в styles/tokens.css
// для селекторов [data-theme='dark'] и [data-theme='light'].
const STORAGE_KEY = 'v2manager.theme'
const THEMES = ['dark', 'light', 'phpbb', 'monokai', 'rp-green']

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && THEMES.includes(saved)) return saved
  } catch (e) {}
  return 'dark'
}

const theme = ref(load())

function apply() {
  document.documentElement.setAttribute('data-theme', theme.value)
}

function setTheme(next) {
  if (!THEMES.includes(next)) return
  theme.value = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch (e) {}
  apply()
}

apply()

export function useTheme() {
  return { theme, setTheme, themes: THEMES }
}