<script setup>
import { computed, inject, shallowRef } from 'vue'
import { useI18n } from '../../composables/useI18n.js'
import Icon from '../Icon.vue'
import EventsViewer from '../Events/EventsViewer.vue'
import ConsoleActionCard from './ConsoleActionCard.vue'
import ConsoleMetricCard from './ConsoleMetricCard.vue'
import ConsolePortCard from './ConsolePortCard.vue'
import ConsoleChannelsCard from './ConsoleChannelsCard.vue'
import ConsoleSharesCard from './ConsoleSharesCard.vue'
import './console-panel.css'
import './console-events.css'

// «Консоль» сессии — кнопка в топбаре (Teleport в слот App.vue, рядом с
// настройками) открывает панель-оверлей. Две половины, как в эталоне:
// слева — «данные» сессии (рабочие каналы, лента событий, онлайн-данные из
// ChannelsFeed), справа — прикреплённые виджеты (ConsoleWidgets: экшены,
// метрики и выходы-«захваты»). Пины и ленты живут, пока жива сессия: переходы по страницам и
// смена вкладок (v-show) их не сбрасывают.
const consoleWidgets = inject('console')
const channelsFeed = inject('channelsFeed')
const session = inject('session')

const { t } = useI18n()

const open = shallowRef(false)
const leftTab = shallowRef('channels')
const rightTab = shallowRef('actions')

const actions = computed(() => consoleWidgets.actions)
const metrics = computed(() => consoleWidgets.metrics)
const ports = computed(() => consoleWidgets.ports)
const channels = computed(() => channelsFeed.state.channels)
const events = computed(() => channelsFeed.state.events)
const shares = computed(() => channelsFeed.state.shares)
const sharesCount = computed(() =>
  Object.values(shares.value || {}).reduce((n, devs) => n + Object.keys(devs || {}).length, 0)
)
const command = (cmd, payload) => session.command(cmd, payload)
</script>

<template>
  <Teleport to="#topbar-console-slot" defer>
    <button
      type="button"
      class="topbar__console"
      :class="{ 'is-open': open }"
      :title="t('console.open')"
      @click="open = !open"
    >
      <Icon name="console" :size="18" />
      <span class="topbar__console-badge" v-if="actions.length + metrics.length + ports.length">{{
        actions.length + metrics.length + ports.length
      }}</span>
    </button>
  </Teleport>

  <div v-show="open" class="console">
    <header class="console__head">
      <div class="console__tabs console__tabs--left">
        <button
          type="button"
          class="console__tab console__tab--channels"
          :class="{ 'is-active': leftTab === 'channels' }"
          @click="leftTab = 'channels'"
        >
          {{ t('console.channels') }} ({{ channels.length }})
        </button>
        <button
          type="button"
          class="console__tab console__tab--events"
          :class="{ 'is-active': leftTab === 'events' }"
          @click="leftTab = 'events'"
        >
          {{ t('console.eventsTab') }} ({{ events.length }})
        </button>
        <button
          type="button"
          class="console__tab console__tab--shares"
          :class="{ 'is-active': leftTab === 'shares' }"
          @click="leftTab = 'shares'"
        >
          {{ t('console.sharesTab') }} ({{ sharesCount }})
        </button>
      </div>
      <div class="console__tabs console__tabs--right">
        <button
          type="button"
          class="console__tab console__tab--actions"
          :class="{ 'is-active': rightTab === 'actions' }"
          @click="rightTab = 'actions'"
        >
          {{ t('console.actions') }} ({{ actions.length }})
        </button>
        <button
          type="button"
          class="console__tab console__tab--metrics"
          :class="{ 'is-active': rightTab === 'metrics' }"
          @click="rightTab = 'metrics'"
        >
          {{ t('console.metrics') }} ({{ metrics.length }})
        </button>
        <button
          type="button"
          class="console__tab console__tab--ports"
          :class="{ 'is-active': rightTab === 'ports' }"
          @click="rightTab = 'ports'"
        >
          {{ t('console.ports') }} ({{ ports.length }})
        </button>
      </div>
      <button type="button" class="console__close" :title="t('console.close')" @click="open = false">
        <Icon name="close" :size="16" />
      </button>
    </header>

    <div class="console__grid">
      <div class="console__col console__col--left">
        <div v-show="leftTab === 'channels'" class="console__body console__body--channels">
          <ConsoleChannelsCard :channels="channels" @disconnect="(c) => channelsFeed.unsubscribe(c.service, c.device, c.target)" />
          <p v-if="!channels.length" class="console__empty">{{ t('console.channelsEmpty') }}</p>
        </div>
        <div v-show="leftTab === 'events'" class="console__body console__body--events">
          <EventsViewer v-if="events.length" class="console-events" :events="events" @clear="channelsFeed.clear()" />
          <p v-if="!events.length" class="console__empty">{{ t('console.eventsEmpty') }}</p>
        </div>
        <div v-show="leftTab === 'shares'" class="console__body console__body--shares">
          <ConsoleSharesCard :shares="shares" />
          <p v-if="!sharesCount" class="console__empty">{{ t('console.sharesEmpty') }}</p>
        </div>
      </div>

      <div class="console__col console__col--right">
        <div v-show="rightTab === 'actions'" class="console__body console__body--actions">
          <ConsoleActionCard
            v-for="pin in actions"
            :key="pin.id"
            :pin="pin"
            :command="command"
            @remove="consoleWidgets.removeAction(pin.id)"
          />
          <p v-if="!actions.length" class="console__empty">{{ t('console.empty') }}</p>
        </div>
        <div v-show="rightTab === 'metrics'" class="console__body console__body--metrics">
          <ConsoleMetricCard
            v-for="pin in metrics"
            :key="pin.id"
            :pin="pin"
            :command="command"
            @remove="consoleWidgets.removeMetrics(pin.id)"
          />
          <p v-if="!metrics.length" class="console__empty">{{ t('console.emptyMetrics') }}</p>
        </div>
        <div v-show="rightTab === 'ports'" class="console__body console__body--ports">
          <ConsolePortCard
            v-for="pin in ports"
            :key="pin.id"
            :pin="pin"
            :command="command"
            @remove="consoleWidgets.removePort(pin.id)"
          />
          <p v-if="!ports.length" class="console__empty">{{ t('console.emptyPorts') }}</p>
        </div>
      </div>
    </div>
  </div>
</template>
