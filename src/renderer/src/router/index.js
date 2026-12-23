import { createRouter, createWebHashHistory } from 'vue-router'
import ConnectionsView from '../views/ConnectionsView.vue'
import SessionLayout from '../components/Session/SessionLayout.vue'
import SessionHomeView from '../views/SessionHomeView.vue'
import KeysView from '../views/KeysView.vue'
import DevicesView from '../views/DevicesView.vue'
import ApiView from '../views/ApiView.vue'
import McpView from '../views/McpView.vue'
import AboutView from '../views/AboutView.vue'
import ServiceView from '../views/ServiceView.vue'
import ServiceInfoPanel from '../components/Service/Info/ServiceInfoPanel.vue'
import ServiceErrorsPanel from '../components/Service/Errors/ServiceErrorsPanel.vue'
import ServiceJournalPanel from '../components/Service/Journal/ServiceJournalPanel.vue'
import ServiceAiVerifyPanel from '../components/Service/AiVerify/ServiceAiVerifyPanel.vue'
import ServiceDashboardPanel from '../components/Service/Dashboard/ServiceDashboardPanel.vue'
import ServiceApiPanel from '../components/Service/Api/ServiceApiPanel.vue'
import DeviceView from '../components/Service/Device/DeviceView.vue'
import DeviceInfoPanel from '../components/Service/Device/DeviceInfoPanel.vue'
import DeviceSchemePanel from '../components/Service/Device/DeviceSchemePanel.vue'
import DeviceEventsPanel from '../components/Service/Device/Events/DeviceEventsPanel.vue'
import DeviceActionsPanel from '../components/Service/Device/Actions/DeviceActionsPanel.vue'
import DeviceMetricsPanel from '../components/Service/Device/Metrics/DeviceMetricsPanel.vue'
import DevicePortsPanel from '../components/Service/Device/Ports/DevicePortsPanel.vue'

const routes = [
  { path: '/', name: 'connections', component: ConnectionsView },
  {
    path: '/session/:id',
    component: SessionLayout,
    children: [
      { path: '', name: 'session-home', component: SessionHomeView },
      { path: 'keys', name: 'session-keys', component: KeysView },
      { path: 'devices', name: 'session-devices', component: DevicesView },
      { path: 'api', name: 'session-api', component: ApiView },
      { path: 'mcp', name: 'session-mcp', component: McpView },
      { path: 'about', name: 'session-about', component: AboutView },
      {
        path: 'service/:sid',
        name: 'session-service',
        component: ServiceView,
        props: (route) => ({ sid: String(route.params.sid) }),
        children: [
          { path: '', name: 'service-info', component: ServiceInfoPanel },
          { path: 'errors', name: 'service-errors', component: ServiceErrorsPanel },
          { path: 'journal', name: 'service-journal', component: ServiceJournalPanel },
          { path: 'aiverify', name: 'service-aiverify', component: ServiceAiVerifyPanel },
          { path: 'dashboard', name: 'service-dashboard', component: ServiceDashboardPanel },
          { path: 'api', name: 'service-api', component: ServiceApiPanel },
          {
            path: 'device/:did',
            name: 'service-device',
            component: DeviceView,
            children: [
              { path: '', name: 'service-device-info', component: DeviceInfoPanel },
              { path: 'scheme', name: 'service-device-scheme', component: DeviceSchemePanel },
              { path: 'ports', name: 'service-device-ports', component: DevicePortsPanel },
              { path: 'events', name: 'service-device-events', component: DeviceEventsPanel },
              { path: 'actions', name: 'service-device-actions', component: DeviceActionsPanel },
              { path: 'metrics', name: 'service-device-metrics', component: DeviceMetricsPanel }
            ]
          }
        ]
      }
    ]
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

export default router