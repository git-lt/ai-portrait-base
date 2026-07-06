import { createRouter, createWebHashHistory } from 'vue-router';
import WorkspaceLayout from './layouts/WorkspaceLayout.vue';
import GeneratePage from './pages/GeneratePage.vue';
import HistoryPage from './pages/HistoryPage.vue';
import DashboardPage from './pages/DashboardPage.vue';
import ConfigPage from './pages/ConfigPage.vue';
import TemplatePage from './pages/TemplatePage.vue';
import SettingsPage from './pages/SettingsPage.vue';

export default createRouter({
  history: createWebHashHistory(),
  routes: [
    {
      path: '/',
      component: WorkspaceLayout,
      children: [
        { path: '', redirect: '/generate' },
        { path: 'generate', name: 'generate', component: GeneratePage, meta: { title: '证件照' } },
        { path: 'templates', name: 'templates', component: TemplatePage, meta: { title: '模板管理' } },
        { path: 'workshop', name: 'workshop', component: ConfigPage, meta: { title: '创意工坊' } },
        { path: 'history', name: 'history', component: HistoryPage, meta: { title: '生成历史' } },
        { path: 'dashboard', name: 'dashboard', component: DashboardPage, meta: { title: '使用统计' } },
        { path: 'settings', name: 'settings', component: SettingsPage, meta: { title: '设置' } }
      ]
    }
  ]
});
