<script setup>
import { useI18n } from '../../../composables/useI18n.js'
import Icon from '../../Icon.vue'
import './ai-verify-spec-card.css'

// Справочник «что считается здоровьем»: намерение спеки, точки с правилами,
// проблемы битой спеки и области вне покрытия.
const props = defineProps({
  spec: { type: Object, required: true }
})

const { t } = useI18n()
</script>

<template>
  <div class="ai-spec">
    <p v-if="!spec.hasSpec" class="notice">{{ t('svc.ai.noSpec') }}</p>
    <template v-else>
      <p v-if="spec.problems && spec.problems.length" class="ai-spec__problems">
        <Icon name="warning" :size="14" />
        {{ t('svc.ai.specProblems') }}
      </p>
      <p v-if="spec.problems && spec.problems.length" class="ai-spec__problem-list">
        <code v-for="(p, i) in spec.problems" :key="i">{{ p }}</code>
      </p>
      <p v-if="spec.intent" class="ai-spec__intent">{{ spec.intent }}</p>
      <ul v-if="spec.points && spec.points.length" class="ai-spec__list card">
        <li v-for="p in spec.points" :key="p.id" class="ai-spec__item">
          <div class="ai-spec__row">
            <code class="ai-spec__id" :title="p.id">{{ p.id }}</code>
            <span v-if="p.severity" class="ai-spec__sev" :class="'is-' + p.severity">
              {{ t('svc.ai.sev.' + p.severity) }}
            </span>
            <span
              v-if="p.kind || p.rule"
              class="ai-spec__tag"
              :title="[p.rule, (p.evidence || []).join(', ')].filter(Boolean).join('\n')"
            >{{ p.kind || p.rule }}</span>
            <span class="ai-spec__spacer" />
            <span v-if="p.tier" class="ai-spec__tier">{{ p.tier }}</span>
          </div>
          <p class="ai-spec__claim" :title="p.failMeans || ''">{{ p.claim || '—' }}</p>
        </li>
      </ul>
      <p v-else class="notice">{{ t('svc.ai.specEmpty') }}</p>
      <div v-if="spec.notCovered && spec.notCovered.length" class="ai-spec__covered card">
        <span class="ai-spec__covered-title">{{ t('svc.ai.notCovered') }}</span>
        <span v-for="(c, i) in spec.notCovered" :key="i" class="ai-spec__covered-item">{{ c }}</span>
      </div>
    </template>
  </div>
</template>
