<script setup>
import { computed } from 'vue'
import LevelBadge from '../Keys/LevelBadge.vue'
import { useI18n } from '../../composables/useI18n.js'
import { JsonHighlighter } from '../../utils/json-highlight.js'

const { t } = useI18n()
const props = defineProps({
  item: { type: Object, default: null }
})

const highlighter = new JsonHighlighter()

// --- хелперы (используются только в этом компоненте) ---

function paramList(cmd) {
  const rules = (cmd && cmd.rules) || {}
  return Object.entries(rules).map(([name, r]) => ({
    name,
    type: (r && r.type) || 'any',
    require: !!(r && r.require),
    description: (r && r.description) || ''
  }))
}

function exampleRequest(cmd) {
  const rules = (cmd && cmd.rules) || {}
  const data = {}
  for (const [name, r] of Object.entries(rules)) {
    data[name] = r && r.example !== undefined ? r.example : null
  }
  return { command: cmd.command, data }
}

function fieldsFromArgs(args) {
  return Object.entries(args || {}).map(([name, f]) => ({
    name,
    type: (f && f.rule && f.rule.type) || 'any',
    description: (f && f.rule && f.rule.description) || ''
  }))
}

// return: object -> rules[].name==='fields'; array -> rules[].name==='contain' -> args.rule.
function returnFields(ret) {
  if (!ret || !Array.isArray(ret.rules)) return []
  const fieldsRule = ret.rules.find((r) => r.name === 'fields')
  if (fieldsRule) return fieldsFromArgs(fieldsRule.args)
  const containRule = ret.rules.find((r) => r.name === 'contain')
  if (containRule && containRule.args && containRule.args.rule) {
    const el = containRule.args.rule
    const elFields = (el.rules || []).find((r) => r.name === 'fields')
    if (elFields) return fieldsFromArgs(elFields.args)
    return [{ name: 'element', type: el.type || 'any', description: el.description || '' }]
  }
  return []
}

function exampleReturn(cmd) {
  const ret = cmd && cmd.return
  if (!ret) return {}
  const rules = ret.rules || []
  const fieldsRule = rules.find((r) => r.name === 'fields')
  if (fieldsRule) {
    const obj = {}
    for (const [name, f] of Object.entries(fieldsRule.args || {})) {
      if (f && f.rule && f.rule.example !== undefined) obj[name] = f.rule.example
    }
    return obj
  }
  const containRule = rules.find((r) => r.name === 'contain')
  if (containRule && containRule.args && containRule.args.rule) {
    const el = containRule.args.rule
    const elFields = (el.rules || []).find((r) => r.name === 'fields')
    if (elFields) {
      const item = {}
      for (const [name, f] of Object.entries(elFields.args || {})) {
        if (f && f.rule && f.rule.example !== undefined) item[name] = f.rule.example
      }
      return [item]
    }
    return []
  }
  return ret.type === 'array' ? [] : {}
}

// --- computed ---
const ownerPart = computed(() => (props.item && props.item.owner) || 'default')
const cmdName = computed(() => (props.item && props.item.command) || '')
const params = computed(() => paramList(props.item))
const requestExample = computed(() => highlighter.html(exampleRequest(props.item)))
const retType = computed(() => (props.item && props.item.return && props.item.return.type) || '—')
const retDesc = computed(() => (props.item && props.item.return && props.item.return.description) || '')
const fields = computed(() => returnFields(props.item && props.item.return))
const returnExample = computed(() => highlighter.html(exampleReturn(props.item)))
</script>

<template>
  <section v-if="item" class="cmd-detail">
    <div class="cmd-detail__head">
      <div class="cmd-detail__title">
        <span class="cmd-icon cmd-icon--lg"></span>
        <h2 class="cmd-detail__name">
          <span class="cmd-detail__name-owner">{{ ownerPart }}.</span><span class="cmd-detail__name-cmd">{{ cmdName }}</span>
        </h2>
      </div>
      <LevelBadge :level="item.level || 1" />
    </div>

    <h3 class="cmd-detail__h">{{ t('api.detail.description') }}</h3>
    <p class="cmd-detail__desc">{{ item.description || '—' }}</p>

    <h3 class="cmd-detail__h">{{ t('api.detail.params') }}</h3>
    <ul v-if="params.length" class="cmd-detail__params">
      <li v-for="p in params" :key="p.name" class="cmd-detail__param">
        <code class="cmd-detail__param-name">{{ p.name }}</code>
        <span class="cmd-detail__param-type">{{ p.type }}</span>
        <span class="cmd-detail__param-desc">{{ p.description }}</span>
      </li>
    </ul>
    <p v-else class="cmd-detail__muted">{{ t('api.detail.noParams') }}</p>

    <h3 class="cmd-detail__h">{{ t('api.detail.exampleRequest') }}</h3>
    <pre class="cmd-detail__code"><code v-html="requestExample"></code></pre>

    <h3 class="cmd-detail__h">{{ t('api.detail.returns') }}</h3>
    <p class="cmd-detail__ret-line">
      <em>{{ retType }}</em><span v-if="retDesc"> — {{ retDesc }}</span>
    </p>
    <ul v-if="fields.length" class="cmd-detail__fields">
      <li v-for="f in fields" :key="f.name" class="cmd-detail__field">
        <code class="cmd-detail__field-name">{{ f.name }}</code>
        <span class="cmd-detail__field-type">: {{ f.type }}</span>
        <span v-if="f.description" class="cmd-detail__field-desc"> — {{ f.description }}</span>
      </li>
    </ul>

    <h3 class="cmd-detail__h">{{ t('api.detail.exampleReturn') }}</h3>
    <pre class="cmd-detail__code"><code v-html="returnExample"></code></pre>
  </section>
</template>
