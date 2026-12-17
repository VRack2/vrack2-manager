<script setup>
import { useI18n } from '../composables/useI18n.js'
import Icon from '../components/Icon.vue'
import logo from '../assets/vrack2.svg'
import '../styles/about.css'

const { t } = useI18n()

const AUTHOR = 'Boris Bobylev'
const version = (window.v2 && window.v2.appVersion) || '0.0.0'

const repos = [
  { name: 'VRack2 Manager', url: 'https://github.com/VRack2/vrack2-manager' },
  { name: 'VRack2', url: 'https://github.com/VRack2/vrack2' }
]
</script>

<template>
  <div class="about-view">
    <section class="about-card card">
      <header class="about-card__head">
        <img class="about-card__logo" :src="logo" alt="VRack2" />
        <h1 class="about-card__title">VRack2 Manager</h1>
      </header>

      <dl class="about-card__rows">
        <div class="about-card__row">
          <dt class="about-card__k">{{ t('about.version') }}</dt>
          <dd class="about-card__v">{{ version }}</dd>
        </div>
        <div class="about-card__row">
          <dt class="about-card__k">{{ t('about.author') }}</dt>
          <dd class="about-card__v">{{ AUTHOR }}</dd>
        </div>
      </dl>

      <h2 class="about-card__section">{{ t('about.repos') }}</h2>
      <ul class="about-card__repos">
        <li v-for="r in repos" :key="r.url">
          <a class="about-card__repo" :href="r.url" target="_blank" rel="noopener">
            <Icon name="link" :size="15" />
            <span class="about-card__repo-name">{{ r.name }}</span>
            <code class="about-card__repo-url">{{ r.url }}</code>
          </a>
        </li>
      </ul>
    </section>
  </div>
</template>