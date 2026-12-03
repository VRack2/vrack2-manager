<script setup>
import { inject, ref, onMounted } from 'vue'
import VendorList from '../components/Devices/VendorList.vue'
import DeviceList from '../components/Devices/DeviceList.vue'
import DeviceDetail from '../components/Devices/DeviceDetail.vue'
import { useI18n } from '../composables/useI18n.js'
import '../styles/devices.css'

const session = inject('session')
const { t } = useI18n()

const vendors = ref([])
const selectedVendor = ref(null)
const devices = ref([])
const selectedDevice = ref(null)
const deviceInfo = ref(null)
const error = ref('')

async function loadVendors() {
  const res = await session.command('vendorList', {})
  if (res.ok) {
    const raw = res.data
    vendors.value = Array.isArray(raw) ? raw : []
    if (vendors.value.length) await selectVendor(vendors.value[0])
  } else {
    error.value = res.error || t('devices.loadError')
  }
}

async function selectVendor(vendor) {
  selectedVendor.value = vendor
  selectedDevice.value = null
  deviceInfo.value = null
  devices.value = []
  const res = await session.command('vendorDevices', { vendor })
  if (res.ok) {
    const raw = res.data
    devices.value = Array.isArray(raw) ? raw : []
    if (devices.value.length) await selectDevice(devices.value[0])
  } else {
    error.value = res.error || t('devices.loadError')
  }
}

async function selectDevice(device) {
  selectedDevice.value = device
  deviceInfo.value = null
  const res = await session.command('vendorDeviceInfo', { vendor: selectedVendor.value, device })
  if (res.ok) {
    deviceInfo.value = res.data
  } else {
    error.value = res.error || t('devices.infoError')
  }
}

onMounted(loadVendors)
</script>

<template>
  <div class="devices-view">
    <VendorList :vendors="vendors" :selected="selectedVendor" @select="selectVendor" />
    <DeviceList
      :vendor="selectedVendor"
      :devices="devices"
      :selected="selectedDevice"
      @select="selectDevice"
    />
    <div class="devices-view__right">
      <DeviceDetail
        v-if="deviceInfo"
        :vendor="selectedVendor"
        :device="selectedDevice"
        :info="deviceInfo"
      />
      <div v-else class="devices-view__empty">{{ t('devices.select') }}</div>
    </div>
    <p v-if="error" class="view-error">{{ error }}</p>
  </div>
</template>