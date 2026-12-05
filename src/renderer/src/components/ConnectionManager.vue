<script setup>
import { onMounted, reactive, ref } from 'vue'
import ConnectionFormModal from './ConnectionFormModal.vue'
import Icon from './Icon.vue'
import { useI18n } from '../composables/useI18n.js'

const api = window.v2.connections
const emit = defineEmits(['open'])
const { t } = useI18n()

const connections = ref([])
const loading = ref(true)
const modal = ref(null) // { mode } | { mode, conn }
const tests = reactive({}) // id -> { busy, ok, message }
const toast = ref(null) // { type, text }
let toastTimer = null

function showToast(type, text) {
  toast.value = { type, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = null), 4000)
}

async function load() {
  loading.value = true
  try {
    const res = await api.list()
    if (res.ok) connections.value = res.data
    else showToast('error', res.error || t('conn.loadError'))
  } catch (e) {
    showToast('error', e.message)
  } finally {
    loading.value = false
  }
}

function openAdd() {
  modal.value = { mode: 'add' }
}

function openEdit(conn) {
  modal.value = { mode: 'edit', conn: { ...conn } }
}

async function save(conn) {
  const res =
    modal.value.mode === 'add' ? await api.add(conn) : await api.update(conn)
  if (!res.ok) {
    showToast('error', res.error || t('conn.saveError'))
    return
  }
  if (modal.value.mode === 'add') {
    connections.value.push(res.data)
  } else {
    const i = connections.value.findIndex((c) => c.id === conn.id)
    if (i !== -1) connections.value[i] = res.data
  }
  modal.value = null
  showToast('success', t('conn.saved'))
}

async function remove(conn) {
  const ok = window.confirm(t('conn.deleteConfirm', { name: conn.name }))
  if (!ok) return
  const res = await api.remove(conn.id)
  if (res.ok) {
    connections.value = connections.value.filter((c) => c.id !== conn.id)
    showToast('success', t('conn.deleted'))
  } else {
    showToast('error', res.error || t('conn.deleteError'))
  }
}

async function doExport() {
  const res = await api.export()
  if (res.ok) showToast('success', t('conn.exported', { path: res.data }))
  else if (!res.canceled) showToast('error', res.error || t('conn.exportError'))
}

async function doImport() {
  const res = await api.import()
  if (res.ok) {
    await load()
    showToast('success', t('conn.imported', { n: res.data.total }))
  } else if (!res.canceled) showToast('error', res.error || t('conn.importError'))
}

async function doTest(conn) {
  tests[conn.id] = { busy: true }
  try {
    const res = await api.test({ id: conn.id })
    if (res.ok) {
      const info = res.info || {}
      const host = info.os ? `${info.os.platform} · node ${info.node?.version || ''}` : ''
      tests[conn.id] = { busy: false, ok: true, message: t('conn.connected', { host }) }
    } else {
      tests[conn.id] = { busy: false, ok: false, message: res.error || t('conn.testError') }
    }
  } catch (e) {
    tests[conn.id] = { busy: false, ok: false, message: e.message || t('conn.testError') }
  }
}

function launch(conn) {
  emit('open', conn.id)
}

onMounted(load)
</script>

<template>
  <div class="wrap">
    <div class="head">
      <div>
        <h1>{{ t('conn.title') }}</h1>
        <p class="sub">
          {{ connections.length ? t('conn.count', { n: connections.length }) : t('conn.empty') }}
        </p>
      </div>
      <div class="toolbar">
        <button class="btn primary" @click="openAdd"><span class="plus">+</span> {{ t('conn.add') }}</button>
        <button class="btn" @click="doImport">{{ t('conn.import') }}</button>
        <button class="btn" @click="doExport">{{ t('conn.export') }}</button>
      </div>
    </div>

    <div v-if="loading" class="empty">{{ t('conn.loading') }}</div>

    <div v-else-if="connections.length === 0" class="empty">
      <p>{{ t('conn.emptyList') }}</p>
      <p class="hint">{{ t('conn.emptyHint') }}</p>
    </div>

    <ul v-else class="list">
      <li v-for="conn in connections" :key="conn.id" class="card">
        <div class="card-main">
          <div class="card-info">
            <div class="name-row">
              <span
                class="dot"
                :class="{ ok: tests[conn.id]?.ok === true, err: tests[conn.id]?.ok === false }"
                :title="tests[conn.id] ? tests[conn.id].message : ''"
              ></span>
              <span class="name">{{ conn.name }}</span>
            </div>
            <div class="address">{{ conn.address }}</div>
            <div v-if="conn.description" class="desc">{{ conn.description }}</div>
            <div v-if="tests[conn.id]" class="test" :class="tests[conn.id].ok ? 'ok' : 'err'">
              <span v-if="tests[conn.id].busy">{{ t('conn.checking') }}</span>
              <span v-else>{{ tests[conn.id].message }}</span>
            </div>
          </div>

          <div class="card-actions">
            <button class="btn primary" @click="launch(conn)">
              {{ t('conn.launch') }}
            </button>
            <button class="btn" :disabled="tests[conn.id]?.busy" @click="doTest(conn)">{{ t('conn.test') }}</button>
            <button class="icon-btn" :title="t('conn.edit')" @click="openEdit(conn)">
              <Icon name="edit" :size="15" />
            </button>
            <button class="icon-btn danger" :title="t('conn.delete')" @click="remove(conn)">
              <Icon name="delete" :size="15" />
            </button>
          </div>
        </div>
      </li>
    </ul>

    <div v-if="toast" class="toast" :class="toast.type">{{ toast.text }}</div>

    <ConnectionFormModal v-if="modal" :model="modal" @close="modal = null" @save="save" />
  </div>
</template>
<style scoped>
.wrap {
  max-width: 1040px;
  margin: 0 auto;
}

.head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}

.head h1 {
  margin: 0;
  font-size: 22px;
}

.sub {
  margin: 4px 0 0;
  color: var(--text-dim);
  font-size: 13px;
}

.toolbar {
  display: flex;
  gap: 10px;
}

.plus {
  font-size: 17px;
  line-height: 1;
}

.empty {
  padding: 60px 20px;
  text-align: center;
  color: var(--text-dim);
  background: var(--bg-panel);
  border: 1px dashed var(--border);
  border-radius: var(--radius);
}

.empty .hint {
  margin: 8px 0 0;
  color: var(--text-faint);
  font-size: 13px;
}

.list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card {
  background: var(--bg-panel);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 16px 18px;
  transition: border-color 0.15s, box-shadow 0.15s;
}

.card:hover {
  border-color: var(--text-faint);
  box-shadow: var(--shadow-sm);
}

.card-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.name-row {
  display: flex;
  align-items: center;
  gap: 9px;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--text-faint);
}

.dot.ok {
  background: var(--ok);
}

.dot.err {
  background: var(--danger);
}

.name {
  font-size: 16px;
  font-weight: 600;
}

.address {
  margin-top: 4px;
  font-family: ui-monospace, 'SF Mono', Menlo, monospace;
  font-size: 13px;
  color: var(--text-dim);
}

.desc {
  margin-top: 4px;
  font-size: 13px;
  color: var(--text-dim);
}

.test {
  margin-top: 8px;
  font-size: 13px;
}

.test.ok {
  color: var(--green);
}

.test.err {
  color: var(--red);
}

.card-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 0 0 auto;
}

.icon-btn {
  background: transparent;
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  color: var(--text-dim);
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 15px;
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
}

.icon-btn:hover {
  background: var(--bg-hover);
  color: var(--text);
}

.icon-btn.danger:hover {
  color: var(--danger);
  border-color: var(--danger);
  background: var(--danger-soft);
}

.toast {
  position: fixed;
  bottom: 22px;
  left: 50%;
  transform: translateX(-50%);
  padding: 11px 18px;
  border-radius: var(--radius-sm);
  font-size: 14px;
  background: var(--bg-elevated);
  border: 1px solid var(--border);
  box-shadow: var(--shadow);
  z-index: 60;
}

.toast.success {
  border-color: var(--green);
  color: var(--green);
}

.toast.error {
  border-color: var(--red);
  color: var(--red);
}

.toast.info {
  border-color: var(--blue);
  color: var(--blue);
}
</style>

