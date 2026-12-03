<script setup>
import { computed } from 'vue'
import { useI18n } from '../../../../composables/useI18n.js'
import ActionFieldRow from './ActionFieldRow.vue'
import './action-field-row.css'

// Одно поле динамической формы экшена. Рекурсивен: object разворачивает
// вложенные поля (fieldset), array — список элементов (contain) с +/−.
// Скалярные значения читаются/пишутся через scope + ключ (name или index).
const props = defineProps({
  field: { type: Object, required: true },
  scope: { type: Object, required: true }, // родительский объект или массив
  index: { type: Number, default: null }, // элемент массива (ключ = index)
  error: { type: Boolean, default: false },
})

const { t } = useI18n()
const key = computed(() => (props.index === null ? props.field.name : props.index))

const get = () => props.scope[key.value]
const set = (v) => {
  props.scope[key.value] = v
}

const scalar = computed(() => ['number', 'string', 'boolean'].includes(props.field.type))

function onScalar(e) {
  if (props.field.type === 'boolean') set(e.target.checked)
  else set(e.target.value)
}

function ensureObject() {
  if (typeof props.scope[key.value] !== 'object' || props.scope[key.value] === null) {
    props.scope[key.value] = {}
  }
  return props.scope[key.value]
}
function ensureArray() {
  if (!Array.isArray(props.scope[key.value])) props.scope[key.value] = []
  return props.scope[key.value]
}
const addItem = () => ensureArray().push('')
const removeItem = (i) => ensureArray().splice(i, 1)
</script>

<template>
  <div class="act-field" :class="{ 'act-field--error': error }">
    <!-- Скаляр -->
    <template v-if="scalar">
      <label class="act-field__label">
        {{ index === null ? field.name : `[${index}]` }}
        <span v-if="field.required" class="act-field__req">*</span>
      </label>
      <input
        v-if="field.type === 'boolean'"
        type="checkbox"
        class="act-field__check"
        :checked="Boolean(get())"
        @change="onScalar"
      />
      <input
        v-else
        :type="field.type === 'number' ? 'number' : 'text'"
        class="act-field__input"
        :value="get() ?? ''"
        :min="field.attrs.min"
        :max="field.attrs.max"
        :step="field.attrs.step"
        :minlength="field.attrs.minLength"
        :maxlength="field.attrs.maxLength"
        @input="onScalar"
      />
      <small v-if="field.description" class="act-field__desc">{{ field.description }}</small>
      <small v-if="error" class="act-field__err">{{ t('svc.actRequired') }}</small>
    </template>

    <!-- Массив -->
    <fieldset v-else-if="field.type === 'array'" class="act-field__group">
      <legend class="act-field__legend">
        {{ index === null ? field.name : `[${index}]` }}
        <span v-if="field.required" class="act-field__req">*</span>
        <button type="button" class="act-field__add" @click="addItem">+ {{ t('svc.actAddItem') }}</button>
      </legend>
      <div v-for="(item, i) in get() || []" :key="'it' + i" class="act-field__item">
        <ActionFieldRow
          v-if="field.contain"
          :field="{ ...field.contain, name: String(i) }"
          :scope="get()"
          :index="i"
        />
        <button type="button" class="act-field__del" @click="removeItem(i)">−</button>
      </div>
      <small v-if="field.description" class="act-field__desc">{{ field.description }}</small>
    </fieldset>

    <!-- Объект -->
    <fieldset v-else-if="field.type === 'object' && field.fields" class="act-field__group">
      <legend class="act-field__legend">
        {{ field.name }}
        <span v-if="field.required" class="act-field__req">*</span>
      </legend>
      <ActionFieldRow
        v-for="sub in field.fields"
        :key="'sub-' + sub.name"
        :field="sub"
        :scope="ensureObject()"
      />
      <small v-if="field.description" class="act-field__desc">{{ field.description }}</small>
    </fieldset>

    <!-- any / прочее: свободный текст -->
    <template v-else>
      <label class="act-field__label">
        {{ field.name }}
        <span v-if="field.required" class="act-field__req">*</span>
      </label>
      <textarea class="act-field__input act-field__textarea" :value="get() ?? ''" @input="set($event.target.value)"></textarea>
      <small v-if="field.description" class="act-field__desc">{{ field.description }}</small>
    </template>
  </div>
</template>
