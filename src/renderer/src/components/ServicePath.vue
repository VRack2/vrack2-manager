<script setup>
import './service-path.css'

// Цветной путь «services.<sid>.devices.<did>[.<target>][: action]» — переиспользуется
// карточкой экшена, панелью метрик, карточкой консоли и строкой события.
// devicesOnly=true — групповой заголовок «services.<sid>.devices:».
defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, default: '' },
  target: { type: String, default: '' },
  action: { type: String, default: '' },
  devicesOnly: { type: Boolean, default: false },
})
</script>

<template>
  <span class="svc-path"
  ><span class="svc-path__static">services</span>.<span class="svc-path__sid">{{ sid }}</span
  ><template v-if="devicesOnly">.<span class="svc-path__static">devices:</span></template
  ><template v-else
    >.<span class="svc-path__static">devices</span>.<span class="svc-path__did">{{ deviceId }}</span
    ><template v-if="target">.<span class="svc-path__target">{{ target }}</span></template
  ></template
  ><template v-if="action">: <span class="svc-path__action">{{ action }}</span></template></span>
</template>
