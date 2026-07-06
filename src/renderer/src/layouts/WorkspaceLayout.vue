<template>
    <div
    class="shell"
    :class="['flex flex-1', 'bg-default', side === 'right' && 'flex-row-reverse']"
  >
    <USidebar
      v-model:open="open"
      collapsible="icon"
      variant="inset"
      :rail="false"
      :ui="{
        root: '[--sidebar-width-icon:68px]',
        container: 'h-full',
        inner: 'flex size-full flex-col overflow-hidden divide-y divide-white/6',
        header: isMac ? 'p-3 pb-2 pt-6' : 'p-3 pb-2',
        body: 'flex-1 py-3 px-3 gap-2',
        footer: 'px-3 pt-2 pb-0',
        rail: 'hidden'
      }"
      class="sidebar"
    >
      <template #header>
        <div class="brand" :class="{ 'brand--collapsed': !open }">
          <div class="brand-logo">
            <img :src="selectedWorkspace.avatar.src" :alt="selectedWorkspace.avatar.alt" />
          </div>
          <div v-if="open" class="brand-text">
            <span class="brand-name">{{ selectedWorkspace.label }}</span>
          </div>
        </div>
      </template>

      <template #default="{ state }">
        <div class="nav-wrap" :class="state">
          <UNavigationMenu
            :key="state"
            :items="navigationItems(state)"
            orientation="vertical"
            :collapsed="state === 'collapsed'"
            color="primary"
            variant="pill"
            :ui="navigationUi"
          />
        </div>
      </template>

      <template #footer>
        <div v-if="open" class="theme-switcher" role="group" aria-label="主题切换">
          <button
            type="button"
            class="theme-option"
            :class="{ 'theme-option--active': !isDark }"
            :aria-pressed="!isDark"
            aria-label="切换到浅色主题"
            @click="setTheme('light')"
          >
            <UIcon name="i-lucide-sun" />
            <span>浅色</span>
          </button>
          <button
            type="button"
            class="theme-option"
            :class="{ 'theme-option--active': isDark }"
            :aria-pressed="isDark"
            aria-label="切换到深色主题"
            @click="setTheme('dark')"
          >
            <UIcon name="i-lucide-moon" />
            <span>深色</span>
          </button>
        </div>
        <button
          v-else
          type="button"
          class="theme-toggle-compact"
          :aria-label="isDark ? '切换到浅色主题' : '切换到深色主题'"
          @click="toggleTheme"
        >
          <UIcon :name="isDark ? 'i-lucide-moon' : 'i-lucide-sun'" />
        </button>
      </template>
    </USidebar>

    <div
      class="main peer-data-[variant=inset]:m-2 peer-data-[variant=inset]:rounded-[16px] peer-data-[variant=inset]:shadow-[0_2px_10px_rgba(0,0,0,0.06)] peer-data-[variant=inset]:overflow-hidden"
    >
      <header
        class="topbar app-region-drag"
        :class="[side === 'right' && 'justify-end']"
      >
        <UButton
          :icon="open ? 'i-lucide-panel-left' : 'i-lucide-panel-right'"
          color="neutral"
          variant="ghost"
          class="app-region-no-drag"
          aria-label="Toggle sidebar"
          @click="open = !open"
        />
        <div class="page-title">{{ pageTitle }}</div>

        <div class="topbar-right app-region-no-drag">
          <UButton
            icon="i-lucide-scroll-text"
            color="neutral"
            variant="ghost"
            aria-label="运行日志"
            :ui="{ base: 'h-8 w-8 p-0' }"
            @click="logOpen = true"
          />

          <div class="window-controls" v-if="!isMac">
            <button class="wc-btn" aria-label="最小化" @click="onMinimize">
              <UIcon name="i-lucide-minus" />
            </button>
            <button class="wc-btn" aria-label="最大化/还原" @click="onToggleMaximize">
              <UIcon :name="isMaximized ? 'i-lucide-copy' : 'i-lucide-square'" />
            </button>
            <button class="wc-btn wc-close" aria-label="关闭" @click="onClose">
              <UIcon name="i-lucide-x" />
            </button>
          </div>
        </div>
      </header>

      <section class="content">
        <router-view />
      </section>
    </div>

    <LogViewer v-model:open="logOpen" />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useColorMode } from '@vueuse/core';
import LogViewer from '../components/LogViewer.vue';
import appLogo from '../assets/icons/icon-128.png';

const route = useRoute();
const router = useRouter();
const open = ref(true);
const logOpen = ref(false);
// 与 App.vue 中的 useColorMode 共享同一 storageKey，确保状态一致。
const colorMode = useColorMode({
  selector: 'html',
  attribute: 'class',
  modes: { dark: 'dark', light: 'light' },
  initialValue: 'dark',
  storageKey: 'portraitbase-color-scheme'
});
const isDark = computed({
  get() {
    return colorMode.state.value === 'dark';
  },
  set(value: boolean) {
    colorMode.value = value ? 'dark' : 'light';
  }
});
const side = 'left';

// macOS 保留系统红绿灯按钮，Windows/Linux 用自定义按钮
const isMac = computed(() => /Mac|iPhone|iPad/.test(navigator.userAgent));
const isMaximized = ref(false);

async function syncMaximized() {
  const res = await window.portraitbase.windowIsMaximized();
  isMaximized.value = res.maximized;
}

async function onMinimize() {
  await window.portraitbase.windowMinimize();
}
async function onToggleMaximize() {
  const res = await window.portraitbase.windowToggleMaximize();
  isMaximized.value = res.maximized;
}
async function onClose() {
  await window.portraitbase.windowClose();
}

onMounted(() => {
  syncMaximized();
});

const selectedWorkspace = {
  label: '证影工坊',
  avatar: {
    src: appLogo,
    alt: '证影工坊'
  }
};

const pageTitle = computed(() => String(route.meta.title || ''));

const navigationUi = {
  // link 不写水平 padding，交由 Nuxt UI 按 collapsed 状态切换（展开 px-2.5 / 折叠 px-1.5）
  link: 'h-12 rounded-[10px] py-1.5 text-lg font-medium transition-colors',
  linkLabel: 'truncate',
  linkLeadingIcon: 'shrink-0 text-2xl',
  linkTrailing: 'ms-auto',
  linkTrailingBadge: 'ml-2 rounded-full px-1.5 py-0 text-xs',
  childList: 'mt-1 ml-5 space-y-1',
  childItem: 'list-none',
  childLink: 'h-11 rounded-[10px] px-3 text-base',
  childLinkLabel: 'truncate'
};

function setTheme(theme: 'light' | 'dark') {
  isDark.value = theme === 'dark';
}

function toggleTheme() {
  isDark.value = !isDark.value;
}

function navigationItems(state: 'expanded' | 'collapsed') {
  return [
    { label: '证件照', icon: 'i-lucide-image', to: '/generate' },
    { label: '模板管理', icon: 'i-lucide-layout-template', to: '/templates' },
    { label: '创意工坊', icon: 'i-lucide-sparkles', to: '/workshop' },
    { label: '生成历史', icon: 'i-lucide-history', to: '/history' },
    { label: '使用统计', icon: 'i-lucide-chart-column', to: '/dashboard' },
    { label: '设置', icon: 'i-lucide-settings', to: '/settings' }
  ].map((item) => ({
    ...item,
    active: router.currentRoute.value.path === item.to
  }));
}

watch(
  () => route.path,
  () => {
    if (window.innerWidth < 1024) {
      open.value = false;
    }
  }
);
</script>

<style scoped>
.shell {
  /* 固定高度链：占满视口，超出由内部 content 区滚动，避免整页/body 滚动 */
  height: 100vh;
  /* 外壳/侧边栏：浅紫底色 + 极淡紫调径向渐变光晕（左上角），增加氛围感 */
  background: var(--bg-shell);
  background-image: var(--bg-gradient-shell);
  overflow: hidden;
}

.sidebar {
  /* 侧边栏不单独设背景色，继承外壳 page 背景，保持视觉统一 */
}

.sidebar :deep(.divide-y > *) {
  border-color: var(--border-subtle);
}

/* 折叠态：导航菜单图标在侧边栏中线居中对齐 */
.nav-wrap.collapsed :deep(a) {
  justify-content: center;
}

/* 品牌区（替代原 UButton）：纯展示 logo + 应用名，无下拉交互 */
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  /* 与导航菜单 body 的 px-3 对齐，保证 logo 与菜单图标同一垂直轴线 */
  padding: 6px 12px;
  border-radius: 12px;
  min-width: 0;
}

/* 折叠态：撑满 header 宽度后居中，logo 才能在侧边栏中线居中 */
.brand--collapsed {
  width: 100%;
  justify-content: center;
  padding-left: 0;
  padding-right: 0;
}

.brand-logo {
  flex: none;
  width: 24px;
  height: 24px;
  border-radius: 6px;
  overflow: hidden;
  background: var(--bg-elevated);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.brand-logo img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.brand-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
}

.brand-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  flex: 1;
  background: var(--bg-base);
  overflow: hidden;
}

.topbar {
  height: 44px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  border-bottom: 1px solid var(--border-subtle);
  /* 不设背景，继承 .main 颜色，保持与内容区视觉统一 */
}

.page-title {
  color: var(--text-primary);
  font-size: 15px;
  font-weight: 600;
}

.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-left: auto;
}

.theme-switcher {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-xs);
  width: 100%;
  padding: 3px;
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
}

.theme-option {
  min-width: 0;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-xs);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  line-height: var(--line-height-sm);
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.theme-option:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.theme-option:focus-visible {
  outline: 1px solid var(--color-accent-border);
  outline-offset: var(--space-xs);
}

.theme-option--active {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
  box-shadow: inset 0 0 0 1px var(--color-border-subtle);
}

.theme-option .iconify,
.theme-option :deep(svg) {
  width: calc(var(--space-sm) * 2);
  height: calc(var(--space-sm) * 2);
  flex-shrink: 0;
}

.theme-toggle-compact {
  width: 100%;
  aspect-ratio: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  cursor: pointer;
  box-shadow: inset 0 0 0 1px var(--color-border-subtle);
  transition: background 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}

.theme-toggle-compact:hover {
  background: var(--color-bg-input);
}

.theme-toggle-compact:focus-visible {
  outline: 1px solid var(--color-accent-border);
  outline-offset: var(--space-xs);
}

.theme-toggle-compact .iconify,
.theme-toggle-compact :deep(svg) {
  width: calc(var(--space-sm) * 2);
  height: calc(var(--space-sm) * 2);
}

.window-controls {
  display: flex;
  align-items: center;
  gap: 8px;
}

.wc-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.wc-btn:hover {
  background: var(--border-subtle);
  color: var(--text-primary);
}

.wc-btn .iconify,
.wc-btn :deep(svg) {
  width: 16px;
  height: 16px;
}

.wc-close:hover {
  background: #e5484d;
  color: #fff;
}

.content {
  min-height: 0;
  flex: 1;
  /* 不设背景，继承 .main 颜色 */
  overflow: auto;
}
</style>
