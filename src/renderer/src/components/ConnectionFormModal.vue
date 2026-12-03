<script setup>
import { reactive, ref, watch } from 'vue'
import { useI18n } from '../composables/useI18n.js'
import ModalBase from './Modal/ModalBase.vue'
import './connection-form-modal.css'

const { t } = useI18n()
const props = defineProps({
  // { mode: 'add' } | { mode: 'edit', conn: {...} }
  model: { type: Object, required: true }
})
const emit = defineEmits(['close', 'save'])

const form = reactive({
  name: '',
  address: '',
  secret: '',
  private: '',
  description: ''
})
const error = ref('')

function reset() {
  form.name = ''
  form.address = ''
  form.secret = ''
  form.private = ''
  form.description = ''
  error.value = ''
}

watch(
  () => props.model,
  (m) => {
    if (!m) return
    reset()
    if (m.mode === 'edit' && m.conn) {
      Object.assign(form, {
        name: m.conn.name || '',
        address: m.conn.address || '',
        secret: m.conn.secret || '',
        private: m.conn.private || '',
        description: m.conn.description || ''
      })
    } else {
      form.name = 'localhost'
      form.address = 'ws://127.0.0.1:4044'
      form.secret = 'default'
    }
  },
  { immediate: true }
)

function submit() {
  if (!form.address.trim()) {
    error.value = t('conn.form.addressRequired')
    return
  }
  if (!form.secret.trim()) {
    error.value = t('conn.form.kidRequired')
    return
  }
  emit('save', {
    id: props.model.mode === 'edit' ? props.model.conn.id : undefined,
    name: form.name.trim() || form.address.trim(),
    address: form.address.trim(),
    secret: form.secret.trim(),
    private: form.private,
    description: form.description.trim()
  })
}
</script>

<template>
  <ModalBase
    :title="model.mode === 'edit' ? t('conn.form.edit') : t('conn.form.add')"
    width="520px"
    :close-label="t('conn.form.close')"
    @close="emit('close')"
  >
    <div class="conn-form__field">
      <label>{{ t('conn.form.name') }}</label>
      <input v-model="form.name" type="text" placeholder="localhost" />
      <small>{{ t('conn.form.nameHint') }}</small>
    </div>

    <div class="conn-form__field">
      <label>{{ t('conn.form.address') }}</label>
      <input v-model="form.address" type="text" placeholder="ws://127.0.0.1:4404" />
      <small>{{ t('conn.form.addressHint') }}</small>
    </div>

    <div class="conn-form__field">
      <label>{{ t('conn.form.kid') }}</label>
      <input v-model="form.secret" type="text" placeholder="default" />
      <small>{{ t('conn.form.kidHint') }}</small>
    </div>

    <div class="conn-form__field">
      <label>{{ t('conn.form.private') }}</label>
      <textarea
        v-model="form.private"
        rows="3"
        placeholder="-----BEGIN PRIVATE KEY-----"
      ></textarea>
      <small>{{ t('conn.form.privateHint') }}</small>
    </div>

    <div class="conn-form__field">
      <label>{{ t('conn.form.description') }}</label>
      <textarea v-model="form.description" rows="2" placeholder="—"></textarea>
    </div>

    <p v-if="error" class="conn-form__error">{{ error }}</p>

    <template #foot>
      <button class="btn ghost" @click="emit('close')">{{ t('conn.form.cancel') }}</button>
      <button class="btn primary" @click="submit">
        {{ model.mode === 'edit' ? t('conn.form.save') : t('conn.form.addBtn') }}
      </button>
    </template>
  </ModalBase>
</template>
