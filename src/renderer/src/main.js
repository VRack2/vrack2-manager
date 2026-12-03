// Мост window.v2 (WS → Node-sidecar) ставится первым: он обязан существовать
// до монтирования UI, потому что виджеты читают window.v2 в своём setup.
import './bridge/install-bridge.js'
import { createApp } from 'vue'
import router from './router/index.js'
import './styles/tokens.css'
import './styles/reset.css'
import './styles/buttons.css'
import './styles/json-tokens.css'
import './styles/cards.css'
import './styles/list-items.css'
import './styles/notice.css'
import './styles/view-error.css'
import App from './App.vue'

// На macOS окно Tauri создаётся с titleBarStyle: Overlay, поэтому traffic lights
// занимают левую часть topbar. Помечаем <html> флагом, чтобы CSS сдвинул контент
// и сделал topbar областью перетаскивания. Только в настоящем окне (__V2_BRIDGE__
// вкладывает оболочка): в браузере-деве отступ под traffic lights не нужен.
if (window.__V2_BRIDGE__ && window.v2 && window.v2.platform === 'darwin') {
  document.documentElement.setAttribute('data-frameless', 'true')
}

createApp(App).use(router).mount('#app')
