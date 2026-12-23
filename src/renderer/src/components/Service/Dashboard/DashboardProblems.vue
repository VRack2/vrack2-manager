<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../composables/useI18n.js'
import './dashboard-problems.css'

// Отчёт квалификации дашборда: problems (красным) и warnings (жёлтым) —
// платформы приходят уже человекочитаемыми строками, выводим как есть,
// ничего не вычисляем и не режем по лимитам.
const props = defineProps({
  problems: { type: Array, default: () => [] },
  warnings: { type: Array, default: () => [] }
})

const { t } = useI18n()

const sections = computed(() => {
  const out = []
  if (props.problems.length) out.push({ key: 'problems', titleKey: 'svc.dash.problems', items: props.problems })
  if (props.warnings.length) out.push({ key: 'warnings', titleKey: 'svc.dash.warnings', items: props.warnings })
  return out
})
</script>

<template>
  <div v-if="sections.length" class="dash-problems">
    <section v-for="s in sections" :key="s.key" class="dash-problems__section" :class="'dash-problems__section--' + s.key">
      <h2 class="dash-problems__title">{{ t(s.titleKey) }}</h2>
      <ul class="dash-problems__list">
        <li v-for="(item, i) in s.items" :key="i">{{ item }}</li>
      </ul>
    </section>
  </div>
</template>