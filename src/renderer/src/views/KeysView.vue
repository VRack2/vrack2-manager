<script setup>
import { inject, ref, onMounted } from 'vue'
import KeyList from '../components/Keys/KeyList.vue'
import KeyDetail from '../components/Keys/KeyDetail.vue'
import KeyFormModal from '../components/Keys/KeyFormModal.vue'
import { useI18n } from '../composables/useI18n.js'
import '../styles/keys.css'

const session = inject('session')
const { t } = useI18n()
const keys = ref([])
const selected = ref(null)
const modal = ref(null) // null | { mode } | { mode, key }
const error = ref('')

async function load() {
  const res = await session.command('apiKeyList', {})
  if (res.ok) {
    const raw = res.data
    keys.value = Array.isArray(raw) ? raw : raw && Array.isArray(raw.list) ? raw.list : []
    if (selected.value) {
      const still = keys.value.find((k) => k.id === selected.value.id)
      selected.value = still || keys.value[0] || null
    } else if (keys.value.length) {
      selected.value = keys.value[0]
    }
  } else {
    error.value = res.error || t('keys.loadError')
  }
}

function select(k) {
  selected.value = k
}

function openAdd() {
  modal.value = { mode: 'add' }
}

function openEdit(k) {
  modal.value = { mode: 'edit', key: k }
}

async function doDelete(k) {
  const ok = window.confirm(t('keys.deleteConfirm', { name: k.name }))
  if (!ok) return
  const res = await session.command('apiKeyDelete', { id: k.id })
  if (res.ok) {
    selected.value = null
    await load()
  } else {
    error.value = res.error || t('keys.deleteError')
  }
}

onMounted(load)
</script>

<template>
  <div class="keys-view">
    <div class="keys-view__middle">
      <KeyList :keys="keys" :selected-id="selected && selected.id" @select="select" @add="openAdd" />
    </div>
    <div class="keys-view__right">
      <KeyDetail
        v-if="selected"
        :item="selected"
        @edit="openEdit"
        @delete="doDelete"
      />
      <div v-else class="keys-view__empty">{{ t('keys.select') }}</div>
    </div>

    <p v-if="error" class="view-error">{{ error }}</p>

    <KeyFormModal
      v-if="modal"
      :mode="modal.mode"
      :item="modal.key || null"
      @close="modal = null"
      @saved="load"
    />
  </div>
</template>