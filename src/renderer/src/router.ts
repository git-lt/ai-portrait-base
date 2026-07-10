import { createRouter, createWebHashHistory } from 'vue-router';
import WorkspaceLayout from './layouts/WorkspaceLayout.vue';
import GeneratePage from './pages/GeneratePage.vue';
import HistoryPage from './pages/HistoryPage.vue';
import DashboardPage from './pages/DashboardPage.vue';
import ConfigPage from './pages/ConfigPage.vue';
import TemplatePage from './pages/TemplatePage.vue';
import SettingsPage from './pages/SettingsPage.vue';
import StyleExtractionPage from './pages/StyleExtractionPage.vue';
import PromptConversionPage from './pages/PromptConversionPage.vue';
import PhotoRestorationPage from './pages/PhotoRestorationPage.vue';
import GridDesignPage from './pages/GridDesignPage.vue';
import OutfitChangePage from './pages/OutfitChangePage.vue';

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
        { path: 'workshop/style-extraction', name: 'style-extraction', component: StyleExtractionPage, meta: { title: '创意工坊' } },
        { path: 'workshop/prompt-conversion', name: 'prompt-conversion', component: PromptConversionPage, meta: { title: '创意工坊' } },
        { path: 'workshop/photo-restoration', name: 'photo-restoration', component: PhotoRestorationPage, meta: { title: '高清修复' } },
        { path: 'workshop/hairstyle', name: 'hairstyle', component: GridDesignPage, meta: { title: '发型设计' } },
        { path: 'workshop/emoji-pack', name: 'emoji-pack', component: GridDesignPage, meta: { title: '表情包设计' } },
        { path: 'workshop/avatar', name: 'avatar', component: GridDesignPage, meta: { title: '头像设计' } },
        { path: 'workshop/outfit-change', name: 'outfit-change', component: OutfitChangePage, meta: { title: '换装' } },
        { path: 'history', name: 'history', component: HistoryPage, meta: { title: '生成历史' } },
        { path: 'dashboard', name: 'dashboard', component: DashboardPage, meta: { title: '使用统计' } },
        { path: 'settings', name: 'settings', component: SettingsPage, meta: { title: '设置' } }
      ]
    }
  ]
});
