<script setup>
import { computed, ref, onMounted } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import DeviceInfoPort from './DeviceInfoPort.vue'
import DeviceInfoEntry from './DeviceInfoEntry.vue'
import { VendorDeviceInfo } from '../../../utils/vendor-device-info.js'
import MarkdownDoc from '../../Markdown/MarkdownDoc.vue'
import './device-info-panel.css'

// Карточка «Информация об устройстве»: описание, входы/выходы, экшены,
// метрики и опции из команды `vendorDeviceInfo` (vendor/device — из type).
// Нормализация payload'а — VendorDeviceInfo (общая с DeviceDetail).
const props = defineProps({
  command: { type: Function, required: true },
  device: { type: Object, required: true }
})

const { t } = useI18n()
const info = ref(null)
const error = ref('')

const SECTION_LABELS = {
  inputs: 'svc.devInputs',
  outputs: 'svc.devOutputs',
  actions: 'svc.devActions',
  metrics: 'svc.devMetrics',
  options: 'svc.devOptions',
}
const SECTION_ICONS = {
  inputs: 'arrow-in',
  outputs: 'arrow-out',
  actions: 'restart',
  metrics: 'api',
  options: 'settings',
}

const model = computed(() => new VendorDeviceInfo(props.device.type, info.value))
const sections = computed(() => model.value.sections())

onMounted(async () => {
  const res = await props.command('vendorDeviceInfo', { vendor: model.value.vendor, device: model.value.device })
  if (res.ok && res.data && typeof res.data === 'object') info.value = res.data
  else error.value = res.error || t('svc.devError')
})
</script>

<template>
  <div class="dev-info">
    <p v-if="!info && !error" class="dev-info__notice">{{ t('svc.devLoading') }}</p>
    <p v-else-if="error" class="dev-info__notice">{{ error }}</p>
    <section v-else class="dev-info__card">
      <h2 class="dev-info__title">
        <span class="dev-info__vendor">{{ model.vendor }}</span
        ><span class="dev-info__name">.{{ model.device }}</span>
      </h2>
      <MarkdownDoc v-if="model.description" class="dev-info__desc" :text="model.description" />

      <template v-for="sec in sections" :key="sec.key">
        <hr class="dev-info__hr" />
        <h3 class="dev-info__section-title">
          <Icon :name="SECTION_ICONS[sec.key]" :size="18" /> {{ t(SECTION_LABELS[sec.key]) }}
        </h3>
        <template v-if="sec.port">
          <DeviceInfoPort v-for="r in sec.rows" :key="sec.key + '-' + r.name" :name="r.name" :port="r.item" />
        </template>
        <template v-else>
          <DeviceInfoEntry v-for="r in sec.rows" :key="sec.key + '-' + r.name" :name="r.name" :item="r.item" />
        </template>
      </template>
    </section>
  </div>
</template>
