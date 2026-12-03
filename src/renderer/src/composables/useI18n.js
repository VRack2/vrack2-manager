import { ref } from 'vue'
import { messages, SUPPORTED } from '../i18n/messages.js'

// Глобальный i18n: reactive `locale`, `t(key, vars)` и `setLocale`.
// `t` читает `locale.value` в момент вызова, поэтому компоненты,
// использующие t() в шаблоне, перерисовываются при смене языка.
const STORAGE_KEY = 'v2manager.locale'

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved && SUPPORTED.includes(saved)) return saved
  } catch (e) {}
  return 'ru'
}

const locale = ref(load())

function apply() {
  document.documentElement.setAttribute('lang', locale.value)
}

function setLocale(next) {
  if (!SUPPORTED.includes(next)) return
  locale.value = next
  try {
    localStorage.setItem(STORAGE_KEY, next)
  } catch (e) {}
  apply()
}

function t(key, vars) {
  const table = messages[locale.value] || messages.ru
  let str = key in table ? table[key] : key in messages.ru ? messages.ru[key] : key
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.split('{' + k + '}').join(String(v))
    }
  }
  return str
}

apply()

export function useI18n() {
  return { locale, setLocale, t, supported: SUPPORTED }
}