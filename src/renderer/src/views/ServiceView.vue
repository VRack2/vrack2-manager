<script setup>
import { inject, ref, computed, onMounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from '../composables/useI18n.js'
import ServicePanel from '../components/Service/ServicePanel.vue'
import ServiceStructureModal from '../components/Service/Structure/ServiceStructureModal.vue'
import { StructureLayout } from '../graph/structure-layout.js'
import '../components/Service/service-panel.css'

// /session/:id/service/:sid — средняя панель сервиса по образцу скрина.
// Разделы (информация/ошибки/журнал/api/устройство) — вложенные маршруты
// vue-router, поэтому Ctrl+R и прямые ссылки восстанавливают открытую страницу.
// Живое состояние сервиса (run/errors) берётся из ServicesStore: его обновляет
// канал 'manager.service', поэтому после start/stop интерфейс сходится сам.
const props = defineProps({ sid: { type: String, required: true } })

const session = inject('session')
const services = inject('services')
const route = useRoute()
const router = useRouter()
const { t } = useI18n()
const live = computed(() => services.get(props.sid))
const running = computed(() => Boolean(live.value && live.value.run))
const devices = ref([])
const structure = ref({})
const showStructure = ref(false)
const busy = ref(false)
const error = ref('')

const sectionRoute = {
  'svc.information': 'service-info',
  'svc.errors': 'service-errors',
  'svc.journal': 'service-journal',
  'svc.aiverify': 'service-aiverify',
  'svc.dashboard': 'service-dashboard',
  'svc.serviceApi': 'service-api'
}
const routeSection = {
  'service-info': 'svc.information',
  'service-errors': 'svc.errors',
  'service-journal': 'svc.journal',
  'service-aiverify': 'svc.aiverify',
  'service-dashboard': 'svc.dashboard',
  'service-api': 'svc.serviceApi'
}

function isDeviceRoute(name) {
  return String(name).startsWith('service-device')
}

// Дочерние вкладки устройства в дереве левой панели: ключ -> имя маршрута
// service-device-<key> (совпадает с табами DeviceView).
const deviceTabRoutes = {
  info: 'service-device-info',
  scheme: 'service-device-scheme',
  ports: 'service-device-ports',
  metrics: 'service-device-metrics',
  events: 'service-device-events',
  actions: 'service-device-actions'
}
const deviceTab = computed(() => {
  const entry = Object.entries(deviceTabRoutes).find(([, name]) => name === route.name)
  return entry ? entry[0] : null
})

// Развернутые узлы дерева устройств: остаются открытыми при переключении
// разделов и чистятся только при смене сервиса/остановке.
const expanded = ref([])

// Фильтр списка устройств (по id и типу, без регистра) — «быстрый поиск».
const deviceFilter = ref('')
const visibleDevices = computed(() => {
  const q = deviceFilter.value.trim().toLowerCase()
  if (!q) return devices.value
  return devices.value.filter((d) => d.id.toLowerCase().includes(q) || d.type.toLowerCase().includes(q))
})

function isExpanded(id) {
  return expanded.value.includes(id)
}

function setExpanded(id, on) {
  if (isExpanded(id) === on) return
  expanded.value = on ? [...expanded.value, id] : expanded.value.filter((x) => x !== id)
}

function toggleExpand(id) {
  setExpanded(id, !isExpanded(id))
}

function expandAll() {
  expanded.value = visibleDevices.value.map((d) => d.id)
}

function collapseAll() {
  expanded.value = []
}

const section = computed(() => (isDeviceRoute(route.name) ? 'svc.device' : routeSection[route.name] || 'svc.information'))
const selected = computed(() => (isDeviceRoute(route.name) ? route.params.did : null))
const selectedDevice = computed(() => devices.value.find((d) => d.id === route.params.did) || null)
// Страница устройства ждёт загрузку структуры: без объекта устройства не рендерим.
const contentReady = computed(() => !isDeviceRoute(route.name) || Boolean(selectedDevice.value))

function goInfo() {
  router.replace({ name: 'service-info', params: { id: route.params.id, sid: props.sid } })
}

async function loadStructure() {
  const res = await session.command('structureGet', { id: props.sid })
  if (res.ok && res.data && typeof res.data === 'object') {
    structure.value = res.data
    devices.value = Object.values(res.data).map((d) => ({
      id: d.id,
      type: d.type || '',
      metrics: d.metrics || null,
      actions: d.actions || null,
      ports: Array.isArray(d.ports) ? d.ports : null
    }))
  } else {
    error.value = res.error || t('svc.loadError')
  }
  // Прямая ссылка на несуществующее устройство — возвращаем «Информацию».
  if (isDeviceRoute(route.name) && !selectedDevice.value) goInfo()
  return res
}

// Кнопка «подгрузить с сервера» в модалке структуры: перечитываем structureGet
// и отдаём его в модалку — канвас сидируется клетками display заново
// (несохранённые перемещения сбрасываются).
async function reloadLayout() {
  const res = await loadStructure()
  if (!res.ok || !Object.keys(structure.value).length) {
    return { ok: false, error: res.error || t('svc.structureReloadError') }
  }
  return { ok: true }
}

async function run(cmd) {
  busy.value = true
  error.value = ''
  const res = await session.command(cmd, { service: props.sid })
  if (!res.ok) error.value = res.error || t('svc.loadError')
  // Ответ serviceStart/Stop содержит объект сервиса — применяем сразу,
  // канал manager.service подтвердит состояние отдельно.
  else if (res.data && res.data.id) services.applyUpdate(res.data)
  busy.value = false
}

async function restart() {
  busy.value = true
  error.value = ''
  const stopRes = await session.command('serviceStop', { service: props.sid })
  if (stopRes.ok && stopRes.data && stopRes.data.id) services.applyUpdate(stopRes.data)
  const startRes = await session.command('serviceStart', { service: props.sid })
  if (startRes.ok && startRes.data && startRes.data.id) services.applyUpdate(startRes.data)
  if (!stopRes.ok) error.value = stopRes.error || t('svc.loadError')
  busy.value = false
}

function openDeviceTab(d, tab) {
  setExpanded(d.id, true)
  router.push({ name: deviceTabRoutes[tab], params: { id: route.params.id, sid: props.sid, did: d.id } })
}

// Дефолт/прямая ссылка на страницу устройства — раскрываем его в дереве.
watch(
  () => route.params.did,
  (did) => {
    if (isDeviceRoute(route.name) && did) setExpanded(String(did), true)
  },
  { immediate: true }
)

// «Структура Сервиса» — не раздел, а действие: открывает модалку со схемой
// (структура уже загружена для запущенного сервиса).
function onSection(key) {
  if (key === 'svc.serviceStructure') showStructure.value = true
  else router.push({ name: sectionRoute[key], params: { id: route.params.id, sid: props.sid } })
}

// Сохранение раскладки (кнопка в модалке структуры): перечитываем
// structureGet — единственный источник с display — вливаем клетки канваса
// в существующие display-объекты (фоны/повороты сохраняются) и отправляем
// structureUpdate { id, structure }: сервер пишет display из присланной
// структуры в structure/<id>.json. Полный набор устройств чистит display
// удалённых девайсов.
async function saveLayout(positions) {
  const fresh = await session.command('structureGet', { id: props.sid })
  if (!fresh.ok || !fresh.data) return { ok: false, error: fresh.error || t('svc.structureSaveError') }
  const next = StructureLayout.apply(fresh.data, positions)
  const res = await session.command('structureUpdate', { id: props.sid, structure: next })
  if (!res.ok) return { ok: false, error: res.error || t('svc.structureSaveError') }
  structure.value = next
  return { ok: true }
}

function clearDevices() {
  devices.value = []
  structure.value = {}
  showStructure.value = false
  expanded.value = []
  deviceFilter.value = ''
}

function panelProps(r) {
  const command = (cmd, payload) => session.command(cmd, payload)
  if (r.name === 'service-errors') return { command, sid: props.sid, errors: (live.value && live.value.errors) || 0 }
  if (r.name === 'service-journal') return { command, sid: props.sid, devices: devices.value }
  if (r.name === 'service-aiverify') return { command, sid: props.sid }
  // Дашборд — команда мастера (работает и на остановленном сервисе), но
  // гашение блоков устройств берёт структуру и состояние сервиса.
  if (r.name === 'service-dashboard')
    return { command, sid: props.sid, devices: devices.value, run: Boolean(live.value && live.value.run) }
  if (r.name === 'service-api') return { command, sid: props.sid }
  if (isDeviceRoute(r.name))
    return { sid: props.sid, device: selectedDevice.value, command, structure: structure.value }
  return { command, sid: props.sid, service: live.value }
}

// Структура сервиса известна только пока он запущен: на старте запрашиваем
// её заново, на остановке — убираем список устройств. Внутренний API и
// страница устройства остановленного сервиса недоступны (сервер отвечает
// «Service not run») — возвращаем «Информацию». Журнал — команды мастера,
// остаётся открытым: история читается независимо от состояния сервиса.
watch(
  () => running.value,
  (now) => {
    if (now) loadStructure()
    else {
      clearDevices()
      if (route.name === 'service-api' || isDeviceRoute(route.name)) goInfo()
    }
  }
)

onMounted(() => {
  if (running.value) loadStructure()
})

// Смена сервиса внутри той же сессии не пересоздаёт компонент (тот же роут,
// другой :sid) — перезагружаем структуру и сбрасываем выбор вручную.
watch(
  () => props.sid,
  () => {
    clearDevices()
    error.value = ''
    if (isDeviceRoute(route.name)) goInfo()
    if (running.value) loadStructure()
  }
)
</script>

<template>
  <div class="svc-page">
    <div class="svc-view">
      <ServicePanel
        :service-name="(live && live.name) || sid"
        :service-id="sid"
        :run="Boolean(live && live.run)"
        :errors="(live && live.errors) || 0"
        :busy="busy"
        :devices="visibleDevices"
        :selected="selected"
        :expanded="expanded"
        :device-tab="deviceTab"
        :filter="deviceFilter"
        @update:filter="deviceFilter = $event"
        @check="run('serviceCheck')"
        @start="run('serviceStart')"
        @stop="run('serviceStop')"
        @restart="restart"
        @clear="run('serviceErrorsClear')"
        @open-device-tab="openDeviceTab"
        @toggle-expand="toggleExpand"
        @expand-all="expandAll"
        @collapse-all="collapseAll"
        :section="section"
        @section="onSection"
      />
      <p v-if="error" class="svc-view__error">{{ error }}</p>
    </div>
    <router-view v-if="contentReady" v-slot="{ Component, route: r }">
      <component :is="Component" :key="r.name + '/' + (r.params.did || '')" v-bind="panelProps(r)" />
    </router-view>
    <ServiceStructureModal
      v-if="showStructure && Object.keys(structure).length"
      :structure="structure"
      :save-layout="saveLayout"
      :reload-layout="reloadLayout"
      @close="showStructure = false"
    />
  </div>
</template>
