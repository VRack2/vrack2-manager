<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import ServicePath from '../../../ServicePath.vue'
import ActionFieldRow from './ActionFieldRow.vue'
import ActionStructBlock from './ActionStructBlock.vue'
import ActionJsonBlock from './ActionJsonBlock.vue'
import './action-form-card.css'

// Карточка выбранного экшена: путь-заголовок, поля формы по requirements,
// «Структура запроса», «Данные для отправки», «Результат выполнения», «Отправить».
const props = defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, required: true },
  action: { type: String, required: true },
  description: { type: String, default: '' },
  descriptors: { type: Array, required: true },
  requirements: { type: Object, required: true },
  model: { type: Object, required: true },
  result: { type: null, default: null },
  error: { type: String, default: '' },
  sending: { type: Boolean, default: false },
  builder: { type: Object, required: true },
})
defineEmits(['send'])

const { t } = useI18n()

const struct = computed(() => props.builder.describe(props.requirements))
const payload = computed(() => {
  const { data } = props.builder.payload(props.descriptors, props.model)
  return data
})
</script>

<template>
  <section class="act-form card">
    <header class="act-form__path">
      <slot name="head"></slot>
      <ServicePath :sid="sid" :device-id="deviceId" :action="action" />
    </header>

    <div class="act-form__body">
      <h3 v-if="description" class="act-form__title">{{ description }}</h3>

      <ActionFieldRow
        v-for="f in descriptors"
        :key="'f-' + f.name"
        :field="f"
        :scope="model"
      />

      <ActionStructBlock :rows="struct" :requirements="requirements" />

      <ActionJsonBlock :title="t('svc.actPayload')" :value="payload" :json="true" />

      <ActionJsonBlock
        v-if="result !== null"
        :title="t('svc.actResult')"
        :value="result"
        :json="true"
      />

      <p v-if="error" class="act-form__error">{{ error }}</p>
    </div>

    <footer class="act-form__footer">
      <button type="button" class="act-form__submit" :disabled="sending" @click="$emit('send')">
        {{ t('svc.actSend') }}
      </button>
    </footer>
  </section>
</template>
