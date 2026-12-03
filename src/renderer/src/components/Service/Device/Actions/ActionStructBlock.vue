<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import ActionJsonBlock from './ActionJsonBlock.vue'
import './action-struct-block.css'

// «Структура запроса»: рекурсивное дерево правил экшена (тип, require, default,
// описание, вложенные fields/contain). Рекурсия — через обращение к себе по имени.
const props = defineProps({
  rows: { type: Array, required: true },
  requirements: { type: Object, required: true },
})

const { t } = useI18n()
const expandable = computed(() => props.rows.length > 0)
</script>

<template>
  <ActionJsonBlock :title="t('svc.actStruct')" :json="false" :default-open="false">
    <ul v-if="expandable" class="act-struct">
      <li v-for="row in rows" :key="row.name" class="act-struct__row">
        <b class="act-struct__name">{{ row.name }}</b>
        <span class="act-struct__type">: {{ row.text }}</span>
        <ul v-if="row.children.length" class="act-struct act-struct--nested">
          <li v-for="child in row.children" :key="child.name" class="act-struct__row">
            <b class="act-struct__name">{{ child.name }}</b>
            <span class="act-struct__type">: {{ child.text }}</span>
            <ul v-if="child.children.length" class="act-struct act-struct--nested">
              <li v-for="deep in child.children" :key="deep.name" class="act-struct__row">
                <b class="act-struct__name">{{ deep.name }}</b>
                <span class="act-struct__type">: {{ deep.text }}</span>
              </li>
            </ul>
          </li>
        </ul>
      </li>
    </ul>
    <p v-else class="act-struct__empty">{{ t('svc.actNoArgs') }}</p>
  </ActionJsonBlock>
</template>
