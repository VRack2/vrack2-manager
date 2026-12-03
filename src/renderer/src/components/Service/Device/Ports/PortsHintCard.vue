<script setup>
import { useI18n } from '../../../../composables/useI18n.js'
import './ports-hint-card.css'

// Правая панель вкладки «Порты», пока ничего не выбрано: объясняет, зачем
// вкладка нужна — выходы прикрепляются к консоли и там «слушаются» командой
// serviceDeviceOutputListen до первого пакета.
const { t } = useI18n()
</script>

<template>
  <section class="ports-hint">
    <h3 class="ports-hint__title">{{ t('svc.portsHintTitle') }}</h3>
    <p class="ports-hint__text">{{ t('svc.portsHintConsole') }}</p>
    <p class="ports-hint__text">{{ t('svc.portsHintCapture') }}</p>
    <p class="ports-hint__text">{{ t('svc.portsHintOnce') }}</p>
    <p class="ports-hint__text">{{ t('svc.portsHintUnique') }}</p>
  </section>
</template>
