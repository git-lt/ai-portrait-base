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
        header: isMac ? 'p-3 pb-2 pt-6 app-region-drag' : 'p-3 pb-2 app-region-drag',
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
          <UPopover v-model:open="modelSwitcherOpen" :content="{ align: 'end', sideOffset: 8 }">
            <UButton
              type="button"
              color="neutral"
              variant="soft"
              size="sm"
              class="model-switcher"
              :class="{ disabled: imageModelsLoading || imageModelsSwitching || imageGenModels.length === 0 }"
              :title="modelSwitcherTitle"
              :disabled="imageModelsLoading || imageModelsSwitching || imageGenModels.length === 0"
            >
              <span class="model-switcher-label ellipsis">{{ selectedImageModelLabel }}</span>
              <UIcon name="i-lucide-chevron-down" class="model-switcher-chev" />
            </UButton>

            <template #content>
              <div class="model-cascader">
                <div class="cascader-col provider-col">
                  <button
                    v-for="group in imageProviderGroups"
                    :key="group.id"
                    type="button"
                    class="cascader-option"
                    :class="{ active: activeProviderId === group.id }"
                    @mouseenter="activeProviderId = group.id"
                    @click="activeProviderId = group.id"
                  >
                    <span class="ellipsis">{{ group.name }}</span>
                    <span class="cascader-count">{{ group.models.length }}</span>
                  </button>
                </div>
                <div class="cascader-col model-col">
                  <button
                    v-for="m in activeProviderModels"
                    :key="m.id"
                    type="button"
                    class="cascader-option model-option"
                    :class="{ active: selectedImageModelId === m.id }"
                    :disabled="imageModelsSwitching"
                    @click="onImageModelChange(m.id)"
                  >
                    <span class="ellipsis">{{ m.modelId }}</span>
                    <UIcon v-if="selectedImageModelId === m.id" name="i-lucide-check" class="cascader-check" />
                  </button>
                  <p v-if="!activeProviderModels.length" class="cascader-empty">该供应商暂无模型</p>
                </div>
              </div>
            </template>
          </UPopover>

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
import type { ModelConfig, Provider } from '../types/window';

const route = useRoute();
const router = useRouter();
const open = ref(true);
const logOpen = ref(false);
const imageModelsLoading = ref(false);
const imageModelsSwitching = ref(false);
const imageGenModels = ref<ModelConfig[]>([]);
const imageProviders = ref<Provider[]>([]);
const selectedImageModelId = ref('');
const modelSwitcherOpen = ref(false);
const activeProviderId = ref('');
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

type ImageProviderGroup = {
  id: string;
  name: string;
  models: ModelConfig[];
};

const imageProviderGroups = computed<ImageProviderGroup[]>(() => {
  const providerNameMap = new Map(imageProviders.value.map((p) => [p.id, p.name]));
  const groups = new Map<string, ImageProviderGroup>();
  for (const m of imageGenModels.value) {
    const id = m.providerId || '__ungrouped__';
    const fallbackName = m.providerId ? providerNameMap.get(m.providerId) || m.providerId : '未归属供应商';
    if (!groups.has(id)) groups.set(id, { id, name: fallbackName, models: [] });
    groups.get(id)!.models.push(m);
  }
  return Array.from(groups.values());
});

const activeProviderModels = computed(() =>
  imageProviderGroups.value.find((group) => group.id === activeProviderId.value)?.models ?? []
);

const selectedImageModelLabel = computed(() => {
  if (imageModelsLoading.value) return '加载模型…';
  const selected = imageGenModels.value.find((m) => m.id === selectedImageModelId.value);
  return selected?.modelId || '未配置生成模型';
});

const modelSwitcherTitle = computed(() => {
  if (imageModelsLoading.value) return '正在加载图片生成模型';
  if (imageGenModels.value.length === 0) return '未配置可用的图片生成模型';
  const selected = imageGenModels.value.find((m) => m.id === selectedImageModelId.value);
  return selected ? `当前图片生成模型：${selected.modelId}` : '请选择默认图片生成模型';
});

async function loadImageModels() {
  imageModelsLoading.value = true;
  try {
    const [list, providers] = await Promise.all([
      window.portraitbase.listModels(),
      window.portraitbase.listProviders()
    ]);
    const imageModels = list.filter((m) => m.category === 'image-generation' && m.enabled !== 0);
    imageProviders.value = providers;
    imageGenModels.value = imageModels;
    selectedImageModelId.value = imageModels.find((m) => m.isDefault)?.id || imageModels[0]?.id || '';
    const selected = imageModels.find((m) => m.id === selectedImageModelId.value);
    activeProviderId.value = selected?.providerId || imageProviderGroups.value[0]?.id || '';
  } catch (err) {
    console.error('[WorkspaceLayout] 加载图片生成模型失败：', err);
    imageGenModels.value = [];
    imageProviders.value = [];
    selectedImageModelId.value = '';
    activeProviderId.value = '';
  } finally {
    imageModelsLoading.value = false;
  }
}

async function onImageModelChange(value: string | number | boolean | undefined) {
  const id = typeof value === 'string' ? value : '';
  if (!id || imageModelsSwitching.value) return;
  const model = imageGenModels.value.find((m) => m.id === id);
  if (!model) return;
  imageModelsSwitching.value = true;
  try {
    const res = await window.portraitbase.setDefaultModel({ id, category: 'image-generation' });
    if (!res.ok) {
      console.error('[WorkspaceLayout] 切换默认图片生成模型失败：', res.error || '未知错误');
      await loadImageModels();
      return;
    }
    modelSwitcherOpen.value = false;
    await loadImageModels();
  } catch (err) {
    console.error('[WorkspaceLayout] 切换默认图片生成模型失败：', err);
    await loadImageModels();
  } finally {
    imageModelsSwitching.value = false;
  }
}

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
  loadImageModels();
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
  link: 'h-11 rounded-[10px] py-1.5 text-base font-medium transition-colors',
  linkLabel: 'truncate',
  linkLeadingIcon: 'shrink-0 text-[22px]',
  linkTrailing: 'ms-auto',
  linkTrailingBadge: 'ml-2 rounded-full px-1.5 py-0 text-xs',
  childList: 'mt-1 ml-5 space-y-1',
  childItem: 'list-none',
  childLink: 'h-[42px] rounded-[10px] px-3 text-sm',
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

.nav-wrap :deep(a) {
  color: rgba(255, 255, 255, 0.72);
}

.nav-wrap :deep(a:hover),
.nav-wrap :deep(a[aria-current='page']),
.nav-wrap :deep(a[data-active='true']) {
  color: rgba(255, 255, 255, 0.94);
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

.model-switcher {
  width: 140px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0 6px;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.model-switcher:disabled,
.model-switcher.disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.model-switcher-icon {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--color-text-hint);
}

.model-switcher-label {
  flex: 1 1 auto;
  min-width: 0;
  text-align: left;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}

.model-switcher-chev {
  flex: none;
  width: 13px;
  height: 13px;
  color: var(--color-text-hint);
}

.model-cascader {
  display: grid;
  grid-template-columns: 150px 190px;
  min-height: 180px;
  overflow: hidden;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-bg-card);
}

.cascader-col {
  max-height: 260px;
  overflow-y: auto;
  padding: var(--space-xs);
}

.provider-col {
  border-right: 1px solid var(--color-border-subtle);
  background: rgba(255, 255, 255, 0.018);
}

.cascader-option {
  width: 100%;
  height: 30px;
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  padding: 0 var(--space-sm);
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  font-size: var(--font-size-xs);
  text-align: left;
}

.cascader-option:hover,
.cascader-option.active {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.cascader-count {
  flex: none;
  min-width: 18px;
  height: 18px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-left: auto;
  border-radius: var(--radius-full);
  background: var(--color-bg-card);
  color: var(--color-text-hint);
  font-size: 10px;
}

.model-option.active {
  color: var(--color-accent-light);
}

.cascader-check {
  flex: none;
  width: 13px;
  height: 13px;
  margin-left: auto;
  color: var(--color-accent-light);
}

.cascader-empty {
  margin: 0;
  padding: var(--space-sm);
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
