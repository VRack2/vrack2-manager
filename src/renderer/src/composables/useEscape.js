import { onMounted, onBeforeUnmount } from 'vue'

// Закрытие по Escape: навешивает keydown-слушатель на document при монтаже
// компонента и снимает при размонтировании.
export function useEscape(onEscape) {
  function handler(e) {
    if (e.key === 'Escape') onEscape()
  }
  onMounted(() => document.addEventListener('keydown', handler))
  onBeforeUnmount(() => document.removeEventListener('keydown', handler))
}
