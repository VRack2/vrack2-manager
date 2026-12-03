<script setup>
import { computed } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import { VendorDeviceInfo } from '../../utils/vendor-device-info.js'
import MarkdownDoc from '../Markdown/MarkdownDoc.vue'

const { t } = useI18n()
const props = defineProps({
  vendor: { type: String, default: '' },
  device: { type: String, default: '' },
  info: { type: Object, default: null }
})

const LABEL_KEYS = {
  inputs: 'devices.inputs',
  outputs: 'devices.outputs',
  actions: 'devices.actions',
  metrics: 'devices.metrics',
  options: 'devices.options'
}

const model = computed(() => new VendorDeviceInfo(`${props.vendor}.${props.device}`, props.info))
const sections = computed(() => model.value.sections())
</script>

<template>
  <section v-if="info" class="device-detail">
    <div class="device-detail__head">
      <h2 class="device-detail__name">
        <span class="device-detail__name-vendor">{{ vendor }}.</span><span class="device-detail__name-device">{{ device }}</span>
      </h2>
    </div>

    <template v-if="model.description">
      <h3 class="device-detail__h">{{ t('devices.description') }}</h3>
      <MarkdownDoc class="device-detail__desc" :text="model.description" />
    </template>

    <template v-for="sec in sections" :key="sec.key">
      <h3 class="device-detail__h">{{ t(LABEL_KEYS[sec.key]) }}</h3>
      <ul class="device-detail__list">
        <li v-for="r in sec.rows" :key="r.name" class="device-detail__row">
          <code class="device-detail__field-name">{{ r.name }}<span v-if="sec.port && r.item.required" class="device-detail__req">*</span></code>
          <template v-if="sec.key === 'metrics'">
            <span v-if="r.item.interval !== undefined && r.item.interval !== null" class="device-detail__field-type">[{{ r.item.interval }}]</span>
            <span v-if="r.item.tType" class="device-detail__field-type">t: {{ r.item.tType }}</span>
            <span v-if="r.item.vType" class="device-detail__field-type">v: {{ r.item.vType }}</span>
          </template>
          <span v-else-if="r.item.type" class="device-detail__field-type">{{ r.item.type }}</span>
          <span v-if="r.item.description && sec.key !== 'options'" class="device-detail__field-desc">{{ r.item.description }}</span>
        </li>
      </ul>
    </template>
  </section>
</template>
