<script setup>
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import ServicePath from '../ServicePath.vue'
import './console-channels-card.css'

// «Рабочие каналы» консоли: активные подписки сессии (services.<sid>.devices
// .<did>.<target>) с кнопкой «Отключить» (отписка через main).
defineProps({
  channels: { type: Array, required: true },
})
defineEmits(['disconnect'])

const { t } = useI18n()
</script>

<template>
  <ul class="console-ch">
    <li v-for="c in channels" :key="c.service + '|' + c.device + '|' + c.target" class="console-ch__row">
      <span class="console-ch__path"><ServicePath :sid="c.service" :device-id="c.device" :target="c.target" /></span>
      <button type="button" class="console-ch__off" @click="$emit('disconnect', c)">
        <Icon name="close" :size="12" />
        {{ t('console.disconnect') }}
      </button>
    </li>
  </ul>
</template>
