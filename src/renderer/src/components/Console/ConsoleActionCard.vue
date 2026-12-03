<script setup>
import { computed, reactive, shallowRef } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import { ActionExec } from '../Service/Device/Actions/action-exec.js'
import ActionFormCard from '../Service/Device/Actions/ActionFormCard.vue'
import Icon from '../Icon.vue'
import '../../styles/unpin-button.css'

// Карточка одного прикреплённого экшена в консоли: тот же ActionFormCard,
// но со своей моделью выполнения (reactive ActionExec на пин — поля не
// сбрасываются при уходе со страницы устройства). Отдельной строки-заголовка
// нет: кнопка «Открепить» встаёт слева в хедер панели, перед путём
// services.<sid>.devices.<did>: <action>.
const props = defineProps({
  pin: { type: Object, required: true },
  command: { type: Function, required: true },
})
defineEmits(['remove'])

const { t } = useI18n()

const exec = shallowRef(
  reactive(
    new ActionExec({
      command: props.command,
      service: props.pin.service,
      device: props.pin.device,
      action: props.pin.action,
      spec: props.pin.spec,
    })
  )
)

const description = computed(() => props.pin.spec?.description ?? '')
const errorText = computed(() => {
  const err = exec.value.error
  if (err === 'required') return t('svc.actRequired')
  if (err === 'failed') return t('svc.actError')
  return err
})
</script>

<template>
  <section class="console-act">
    <ActionFormCard
      :sid="pin.service"
      :device-id="pin.device"
      :action="pin.action"
      :description="description"
      :descriptors="exec.descriptors"
      :requirements="exec.spec.requirements ?? {}"
      :model="exec.model"
      :result="exec.result"
      :error="errorText"
      :sending="exec.sending"
      :builder="exec.builder"
      @send="exec.send()"
    >
      <template #head>
        <button type="button" class="unpin-btn" :title="t('console.unpin')" @click="$emit('remove')">
          <Icon name="close" :size="14" />
        </button>
      </template>
    </ActionFormCard>
  </section>
</template>
