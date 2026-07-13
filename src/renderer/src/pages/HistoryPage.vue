<template>
  <section class="history-page">
    <div class="body">
      <nav v-if="!loading && !loadError && items.length" class="nav-pane">
        <div class="nav-section">
          <div class="nav-section-title">场景类型</div>
          <ul class="nav-list">
            <li
              v-for="ft in featureTypes"
              :key="ft.value"
              class="nav-item"
              :class="{ active: activeFeatureType === ft.value }"
              @click="activeFeatureType = ft.value"
            >
              <span class="nav-leading">
                <UIcon :name="ft.icon" class="nav-icon" />
              </span>
              <span class="nav-label">{{ ft.label }}</span>
              <span v-if="featureTypeCount(ft.value)" class="nav-count">{{ featureTypeCount(ft.value) }}</span>
            </li>
          </ul>
        </div>
      </nav>

      <div class="list-pane">
        <div v-if="loading" class="state-tip">
          <span class="spinner" />
          <span>正在加载生成历史…</span>
        </div>

        <div v-else-if="loadError" class="state-tip error">
          <UIcon name="i-lucide-circle-alert" class="state-icon" />
          <span>{{ loadError }}</span>
          <button class="retry-btn" @click="loadHistory">重试</button>
        </div>

        <div v-else-if="!items.length" class="state-tip empty">
          <UIcon name="i-lucide-images" class="empty-icon" />
          <span>还没有生成历史。</span>
          <RouterLink to="/generate" class="link-btn">去生成</RouterLink>
        </div>

        <div v-else class="group">
          <div class="group-header">
            <div class="group-title-wrap">
              <span class="group-title">{{ activeFeatureLabel }}</span>
              <span class="group-count">
                共 {{ sceneItems.length }} 张
                <span v-if="activeCategory !== null" class="group-count-filtered">· 筛选 {{ activeItems.length }}</span>
              </span>
            </div>
            <UButton
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="ghost"
              size="sm"
              :disabled="refreshing"
              @click="loadHistory"
            >刷新</UButton>
          </div>

          <div v-if="currentCategories.length" class="subcat-bar">
            <button
              class="subcat-chip"
              :class="{ active: activeCategory === null }"
              @click="activeCategory = null"
            >全部</button>
            <button
              v-for="cat in currentCategories"
              :key="cat"
              class="subcat-chip"
              :class="{ active: activeCategory === cat }"
              @click="activeCategory = cat"
            >{{ cat }}</button>
          </div>

          <div v-if="activeItems.length" class="grid">
            <article v-for="item in activeItems" :key="item.id" class="card">
              <div class="cover">
                <img
                  v-if="item.dataUrl"
                  :src="item.dataUrl"
                  :alt="itemTitle(item)"
                  class="cover-img"
                />
                <div v-else class="cover-placeholder">
                  <UIcon name="i-lucide-image" class="cover-icon" />
                </div>

                <div class="category-badge">{{ item.displayCategory }}</div>
                <div class="cover-actions">
                  <button class="icon-btn" title="在文件夹中显示" @click="revealItem(item)">
                    <UIcon name="i-lucide-folder-search" />
                  </button>
                  <button class="icon-btn danger" title="删除" @click="deleteItem(item)">
                    <UIcon name="i-lucide-trash-2" />
                  </button>
                </div>
              </div>

              <div class="card-title" :title="itemTitle(item)">{{ itemTitle(item) }}</div>
              <div class="card-meta">{{ formatTime(item.finishedAt || item.createdAt) }}</div>
            </article>
          </div>

          <div v-else class="state-tip empty inline-empty">
            <span>该场景下还没有生成照片。</span>
          </div>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';

type FeatureType = 'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit';

type HistoryItem = {
  id: string;
  category: string;
  displayCategory: string;
  displayFeatureType?: FeatureType;
  templateId: string;
  templateName: string | null;
  templateCategory?: string | null;
  templateFeatureType?: FeatureType | null;
  outputPath: string;
  params: string;
  createdAt: string;
  finishedAt: string | null;
  title: string | null;
};

type DisplayHistoryItem = HistoryItem & { dataUrl: string | null };

type TemplateRow = {
  category: string;
  featureType?: FeatureType;
};

/** 人像场景下的固定子分类顺序（与模板管理保持一致） */
const PORTRAIT_CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;

const featureTypes = [
  { value: 'legacy', label: '人像', icon: 'i-lucide-user-round' },
  { value: 'hairstyle', label: '发型', icon: 'i-lucide-scissors' },
  { value: 'emoji-pack', label: '表情', icon: 'i-lucide-smile' },
  { value: 'avatar', label: '头像', icon: 'i-lucide-circle-user' },
  { value: 'outfit', label: '服装', icon: 'i-lucide-shirt' }
] as const;

const loading = ref(true);
const refreshing = ref(false);
const loadError = ref<string | null>(null);
const items = ref<DisplayHistoryItem[]>([]);
const templateCategories = ref<Record<FeatureType, string[]>>({
  legacy: [...PORTRAIT_CATEGORY_ORDER],
  hairstyle: [],
  'emoji-pack': [],
  avatar: [],
  outfit: []
});
const activeFeatureType = ref<FeatureType>('legacy');
const activeCategory = ref<string | null>(null);

function normalizeFeatureType(value: string | null | undefined): FeatureType {
  if (value === 'hairstyle' || value === 'emoji-pack' || value === 'avatar' || value === 'outfit') return value;
  return 'legacy';
}

function featureTypeCount(ft: FeatureType): number {
  return items.value.filter((item) => normalizeFeatureType(item.displayFeatureType || item.templateFeatureType) === ft).length;
}

const activeFeatureLabel = computed(
  () => featureTypes.find((ft) => ft.value === activeFeatureType.value)?.label ?? ''
);

const sceneItems = computed<DisplayHistoryItem[]>(() =>
  items.value
    .filter((item) => normalizeFeatureType(item.displayFeatureType || item.templateFeatureType) === activeFeatureType.value)
    .sort((a, b) => (b.finishedAt || b.createdAt).localeCompare(a.finishedAt || a.createdAt))
);

const currentCategories = computed<string[]>(() => {
  const present = new Set<string>();
  for (const item of sceneItems.value) {
    const cat = (item.displayCategory || item.templateCategory || '').trim();
    if (cat) present.add(cat);
  }

  const fromTemplates = templateCategories.value[activeFeatureType.value] ?? [];
  if (activeFeatureType.value !== 'legacy') {
    return Array.from(new Set([...fromTemplates, ...present])).sort((a, b) => a.localeCompare(b, 'zh'));
  }

  const fixed = PORTRAIT_CATEGORY_ORDER.slice();
  const rest = Array.from(new Set([...fromTemplates, ...present]))
    .filter((c) => !PORTRAIT_CATEGORY_ORDER.includes(c as (typeof PORTRAIT_CATEGORY_ORDER)[number]))
    .sort((a, b) => a.localeCompare(b, 'zh'));
  return [...fixed, ...rest];
});

const activeItems = computed<DisplayHistoryItem[]>(() =>
  activeCategory.value === null
    ? sceneItems.value
    : sceneItems.value.filter((item) => (item.displayCategory || item.templateCategory || '').trim() === activeCategory.value)
);

watch(activeFeatureType, () => {
  activeCategory.value = null;
});

async function loadTemplateCategories() {
  const config = (await window.portraitbase.listConfig()) as { templates?: TemplateRow[] };
  const next: Record<FeatureType, string[]> = {
    legacy: [...PORTRAIT_CATEGORY_ORDER],
    hairstyle: [],
    'emoji-pack': [],
    avatar: [],
    outfit: []
  };

  for (const tpl of config.templates ?? []) {
    const category = (tpl.category || '').trim();
    if (!category) continue;
    const featureType = normalizeFeatureType(tpl.featureType);
    if (!next[featureType].includes(category)) next[featureType].push(category);
  }

  next.legacy = [
    ...PORTRAIT_CATEGORY_ORDER,
    ...next.legacy
      .filter((category) => !PORTRAIT_CATEGORY_ORDER.includes(category as (typeof PORTRAIT_CATEGORY_ORDER)[number]))
      .sort((a, b) => a.localeCompare(b, 'zh'))
  ];
  for (const featureType of ['hairstyle', 'emoji-pack', 'avatar', 'outfit'] as const) {
    next[featureType].sort((a, b) => a.localeCompare(b, 'zh'));
  }
  templateCategories.value = next;
}

async function loadHistory() {
  if (!loading.value) refreshing.value = true;
  loading.value = items.value.length === 0;
  loadError.value = null;
  try {
    const [rows] = await Promise.all([
      window.portraitbase.listHistory(),
      loadTemplateCategories()
    ]);
    const nextItems = rows.map((row) => ({
      ...row,
      displayFeatureType: normalizeFeatureType(row.displayFeatureType),
      dataUrl: null
    }));
    items.value = nextItems;

    await Promise.all(
      nextItems.map(async (item) => {
        try {
          const data = await window.portraitbase.readFileData(item.outputPath);
          if (data.ok) item.dataUrl = data.dataUrl;
        } catch {
          /* 单张缩略图加载失败不影响列表 */
        }
      })
    );

    if (activeCategory.value !== null && !currentCategories.value.includes(activeCategory.value)) {
      activeCategory.value = null;
    }
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '加载生成历史失败';
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

function itemTitle(item: DisplayHistoryItem) {
  if (item.templateName) return item.templateName;
  if (item.title) return item.title;
  return item.displayCategory;
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

async function revealItem(item: DisplayHistoryItem) {
  await window.portraitbase.revealFile(item.outputPath);
}

async function deleteItem(item: DisplayHistoryItem) {
  if (!confirm(`确定删除「${itemTitle(item)}」吗？`)) return;
  const res = await window.portraitbase.deleteHistoryTask(item.id);
  if (!res.ok) {
    alert(res.error || '删除失败');
    return;
  }
  const idx = items.value.findIndex((entry) => entry.id === item.id);
  if (idx >= 0) items.value.splice(idx, 1);
  if (activeCategory.value !== null && !currentCategories.value.includes(activeCategory.value)) {
    activeCategory.value = null;
  }
}

onMounted(loadHistory);
</script>

<style scoped>
.history-page {
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: var(--space-xl);
  align-items: start;
}

.nav-pane {
  position: sticky;
  top: 0;
  max-height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
  min-width: 0;
}

.nav-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.nav-section-title {
  padding: 0 var(--space-sm);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-hint);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: 7px var(--space-sm);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
  user-select: none;
}

.nav-item:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.nav-item.active {
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
}

.nav-leading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  flex: none;
}

.nav-icon {
  width: 16px;
  height: 16px;
}

.nav-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  flex: none;
}

.nav-item.active .nav-count {
  color: var(--color-accent-light);
  opacity: 0.8;
}

.list-pane {
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

@media (max-width: 1080px) {
  .body {
    grid-template-columns: 1fr;
  }

  .nav-pane {
    position: static;
    max-height: none;
  }
}

.group-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-md);
  margin-bottom: var(--space-md);
}

.group-title-wrap {
  min-width: 0;
  display: flex;
  align-items: baseline;
  gap: var(--space-sm);
}

.group-title {
  font-size: var(--font-size-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.group-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.group-count-filtered {
  color: var(--color-accent-light);
}

.subcat-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
  margin-bottom: var(--space-md);
}

.subcat-chip {
  padding: 4px var(--space-md);
  border-radius: var(--radius-full, 999px);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.subcat-chip:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-text-primary);
}

.subcat-chip.active {
  border-color: var(--color-accent-primary);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--space-lg);
}

.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  min-width: 0;
}

.cover {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  overflow: hidden;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

.cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-hint);
}

.cover-icon,
.empty-icon {
  width: 28px;
  height: 28px;
}

.category-badge {
  position: absolute;
  left: var(--space-sm);
  bottom: var(--space-sm);
  max-width: calc(100% - 16px);
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-bg-page) 72%, transparent);
  color: var(--color-text-primary);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-sm);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.cover-actions {
  position: absolute;
  top: var(--space-sm);
  right: var(--space-sm);
  display: flex;
  gap: var(--space-xs);
  opacity: 0;
  transition: opacity 0.15s ease;
}

.card:hover .cover-actions {
  opacity: 1;
}

.icon-btn {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-sm);
  background: color-mix(in srgb, var(--color-bg-page) 60%, transparent);
  color: var(--color-text-primary);
  cursor: pointer;
  transition: background 0.15s ease;
}

.icon-btn:hover {
  background: var(--color-accent-primary);
}

.icon-btn.danger:hover {
  background: var(--color-error);
}

.icon-btn :deep(svg) {
  width: 14px;
  height: 14px;
}

.card-title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  line-height: var(--line-height-sm);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.card-meta {
  margin-top: calc(var(--space-xs) * -1);
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.state-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-xl);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.state-tip.error {
  color: var(--color-error);
}

.state-tip.empty {
  color: var(--color-text-hint);
  flex-direction: column;
}

.state-tip.inline-empty {
  flex-direction: row;
}

.state-icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.retry-btn,
.link-btn {
  padding: 4px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-accent-primary);
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
  cursor: pointer;
  text-decoration: none;
  transition: opacity 0.15s ease;
}

.retry-btn:hover,
.link-btn:hover {
  opacity: 0.85;
}

.spinner {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 2px solid var(--color-border-default);
  border-top-color: var(--color-accent-primary);
  animation: spin 0.7s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
