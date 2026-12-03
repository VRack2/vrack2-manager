<script setup>
import { inject, reactive, ref } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import ModalBase from '../Modal/ModalBase.vue'
import './key-form-modal.css'

const { t } = useI18n()
const props = defineProps({
  mode: { type: String, required: true }, // 'add' | 'edit'
  item: { type: Object, default: null }
})
const emit = defineEmits(['close', 'saved'])
const session = inject('session')

const form = reactive({
  name: '',
  description: '',
  level: 1,
  cipher: false
})
const busy = ref(false)
const message = ref('')
const created = ref(null) // результат apiKeyAdd: KID + private (показывается один раз)

if (props.mode === 'edit' && props.item) {
  form.name = props.item.name || ''
  form.description = props.item.description || ''
}

async function submit() {
  if (!form.name.trim()) {
    message.value = t('keys.form.nameRequired')
    return
  }
  busy.value = true
  message.value = ''
  try {
    if (props.mode === 'add') {
      const res = await session.command('apiKeyAdd', {
        name: form.name.trim(),
        description: form.description.trim(),
        level: Number(form.level),
        cipher: form.cipher
      })
      if (res.ok) {
        created.value = res.data
        emit('saved')
      } else {
        message.value = res.error || t('keys.form.createError')
      }
    } else {
      const res = await session.command('apiKeyUpdate', {
        id: props.item.id,
        name: form.name.trim(),
        description: form.description.trim()
      })
      if (res.ok) {
        emit('saved')
        emit('close')
      } else {
        message.value = res.error || t('keys.form.saveError')
      }
    }
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <ModalBase
    :title="created ? t('keys.form.created') : mode === 'add' ? t('keys.form.add') : t('keys.form.edit')"
    width="440px"
    :close-label="t('keys.form.cancel')"
    @close="emit('close')"
  >
    <!-- Этап 1: форма -->
    <template v-if="!created">
      <label class="field">
        <span>{{ t('keys.form.name') }}</span>
        <input v-model="form.name" type="text" :placeholder="t('keys.form.namePh')" @keyup.enter="submit" />
      </label>
      <label class="field">
        <span>{{ t('keys.form.description') }}</span>
        <textarea v-model="form.description" rows="3" :placeholder="t('keys.form.descriptionPh')"></textarea>
      </label>
      <label v-if="mode === 'add'" class="field">
        <span>{{ t('keys.form.level') }}</span>
        <select v-model.number="form.level">
          <option :value="1">{{ t('keys.form.level1') }}</option>
          <option :value="2">{{ t('keys.form.level2') }}</option>
          <option :value="3">{{ t('keys.form.level3') }}</option>
        </select>
      </label>
      <label v-if="mode === 'add'" class="field check">
        <input v-model="form.cipher" type="checkbox" />
        <span>{{ t('keys.form.cipher') }}</span>
      </label>
      <p v-if="message" class="key-form__error">{{ message }}</p>
    </template>

    <!-- Этап 2: ключ создан, показываем одноразовые данные -->
    <template v-else>
      <p class="key-form__note">{{ t('keys.form.createdNote') }}</p>
      <div class="field">
        <span>{{ t('keys.form.kid') }}</span>
        <div class="onetime"><code class="mono">{{ created.key }}</code></div>
      </div>
      <div v-if="created.private" class="field">
        <span>{{ t('keys.form.privateKey') }}</span>
        <div class="onetime"><pre class="mono">{{ created.private }}</pre></div>
      </div>
    </template>

    <template #foot>
      <template v-if="!created">
        <button class="btn" @click="emit('close')">{{ t('keys.form.cancel') }}</button>
        <button class="btn primary" :disabled="busy" @click="submit">
          {{ busy ? t('keys.form.saving') : mode === 'add' ? t('keys.form.create') : t('keys.form.save') }}
        </button>
      </template>
      <button v-else class="btn primary" @click="emit('close')">{{ t('keys.form.backToList') }}</button>
    </template>
  </ModalBase>
</template>