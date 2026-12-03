<script setup>
import { provide, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import { useSession } from '../../composables/useSession.js'
import { ServicesStore } from '../../stores/services-store.js'
import { ChannelsFeed } from '../../stores/channels-feed.js'
import { ConsoleWidgets } from '../../stores/console-widgets.js'
import SessionNav from './SessionNav.vue'
import SessionTopNav from './SessionTopNav.vue'
import ConsolePanel from '../Console/ConsolePanel.vue'
import '../../styles/session.css'

const route = useRoute()
const { state, command } = useSession(route.params.id)

// Единый список сервисов сессии: снимок + обновления канала manager.service.
const services = new ServicesStore()
services.attach()
// Сессия могла открыться (и выслать снимок) до монтирования layout —
// забираем актуальный снимок из main один раз.
services.pull()
onBeforeUnmount(() => services.detach())

// Зеркало активных каналов сессии для «Консоли» (рабочие каналы/события/
// онлайн-данные). Подписки создаёт вкладка «События & Данные»; здесь только
// push-поток + снимок для позднего захода.
const channelsFeed = new ChannelsFeed()
channelsFeed.attach()
channelsFeed.pull()
onBeforeUnmount(() => channelsFeed.detach())

// Контекст сессии для дочерних панелей (provide/inject).
provide('session', { state, command })
provide('services', services)
// Прикреплённые виджеты «Консоли» живут на уровне сессии: переключение
// страниц их не сбрасывает, пины читают кнопки «В консоль» и ConsolePanel.
provide('console', new ConsoleWidgets())
provide('channelsFeed', channelsFeed)
</script>

<template>
  <div class="sess-layout">
    <SessionNav />
    <main class="sess-content">
      <router-view :key="route.params.id" />
    </main>
    <!-- Панель секций телепортирует иконки в слот топбара App.vue. -->
    <SessionTopNav />
    <ConsolePanel />
  </div>
</template>