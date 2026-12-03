<script setup>
import { computed, inject, reactive, shallowRef, watch } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import { ActionExec } from './action-exec.js'
import ActionListCard from './ActionListCard.vue'
import ActionFormCard from './ActionFormCard.vue'
import './device-actions-panel.css'

// Вкладка «Экшены»: две панели — слева список экшенов устройства, справа
// выполнение выбранного (динамическая форма аргументов). Экшен берётся из
// structure[deviceId].actions (уже загружен структурой сервиса).
// Форма живёт только пока выбран экшен и активна вкладка: смена экшена или
// уход с вкладки (размонтирование роутером) сбрасывают модель.
// Модель выполнения вынесена в ActionExec — её так же использует карточка
// прикреплённого экшена в консоли. «В консоль» кладёт пин в ConsoleWidgets.
const props = defineProps({
  sid: { type: String, required: true },
  deviceId: { type: String, required: true },
  structure: { type: Object, default: () => ({}) },
  command: { type: Function, required: true },
})

const { t } = useI18n()
const consoleWidgets = inject('console', null)

const actions = computed(() => {
  const dev = (props.structure ?? {})[props.deviceId]
  return dev && dev.actions ? dev.actions : {}
})

const selected = shallowRef('')
// reactive(ActionExec): поля формы пишутся в вложенные ключи модели —
// payload-превью, результат и ошибки должны реагировать на каждое изменение.
const exec = shallowRef(null)

watch(
  selected,
  (name) => {
    exec.value = name
      ? reactive(new ActionExec({ command: props.command, service: props.sid, device: props.deviceId, action: name, spec: actions.value[name] }))
      : null
  }
)

const actionDescription = computed(() => exec.value?.spec?.description ?? '')
const errorText = computed(() => {
  const err = exec.value?.error ?? ''
  if (err === 'required') return t('svc.actRequired')
  if (err === 'failed') return t('svc.actError')
  return err
})

function pin(name) {
  if (!consoleWidgets) return
  consoleWidgets.addAction(props.sid, props.deviceId, name, actions.value[name] ?? {})
}
</script>

<template>
  <div class="dev-act">
    <div class="dev-act__left">
      <ActionListCard
        :actions="actions"
        :model-value="selected"
        :can-pin="Boolean(consoleWidgets)"
        @update:model-value="selected = $event"
        @pin="pin"
      />
    </div>

    <div class="dev-act__right">
      <p v-if="selected" class="dev-act__notice">{{ t('svc.actNotice') }}</p>

      <ActionFormCard
        v-if="exec"
        :sid="sid"
        :device-id="deviceId"
        :action="selected"
        :description="actionDescription"
        :descriptors="exec.descriptors"
        :requirements="exec.spec.requirements ?? {}"
        :model="exec.model"
        :result="exec.result"
        :error="errorText"
        :sending="exec.sending"
        :builder="exec.builder"
        @send="exec.send()"
      />
      <p v-else class="dev-act__pick">{{ t('svc.actPick') }}</p>
    </div>
  </div>
</template>
