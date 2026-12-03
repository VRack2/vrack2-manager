<script setup>
import LevelBadge from './LevelBadge.vue'
import Icon from '../Icon.vue'
import { useI18n } from '../../composables/useI18n.js'

defineProps({
  item: { type: Object, default: null }
})
const emit = defineEmits(['edit', 'delete'])
const { t } = useI18n()
</script>

<template>
  <section v-if="item" class="key-detail">
    <div class="key-detail__head">
      <h2 class="key-detail__name">{{ item.name }}</h2>
      <LevelBadge :level="item.level || 1" />
    </div>

    <dl class="key-detail__rows">
      <div class="key-detail__row">
        <dt>{{ t('keys.detail.kid') }}</dt>
        <dd class="mono">{{ item.key }}</dd>
      </div>
      <div class="key-detail__row">
        <dt>{{ t('keys.detail.description') }}</dt>
        <dd>{{ item.description || '—' }}</dd>
      </div>
    </dl>

    <div class="key-detail__private">
      <p class="key-detail__private-note">
        <Icon name="warning" :size="15" class="key-detail__warning" />
        {{ t('keys.detail.privateNote') }}
      </p>
    </div>

    <div class="key-detail__actions">
      <button class="btn" @click="emit('edit', item)">{{ t('keys.detail.edit') }}</button>
      <button class="btn danger" @click="emit('delete', item)">{{ t('keys.detail.delete') }}</button>
    </div>
  </section>
</template>