<template>
  <section class="history-page">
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

    <div v-else class="history-shell">
      <aside class="category-sidebar">
        <UTabs
          v-model="activeCategory"
          :items="categoryTabs"
          :content="false"
          size="md"
          variant="link"
          orientation="vertical"
          class="category-tabs"
        />
      </aside>

      <div class="history-body">
        <div class="group-header">
          <span class="group-count">共 {{ activeCategoryCount }} 张</span>
          <UButton
            icon="i-lucide-refresh-cw"
            color="neutral"
            variant="ghost"
            size="sm"
            :disabled="refreshing"
            @click="loadHistory"
          >刷新</UButton>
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

          <div class="card-meta">
            <div class="card-title" :title="itemTitle(item)">{{ itemTitle(item) }}</div>
            <div class="card-time">{{ formatTime(item.finishedAt || item.createdAt) }}</div>
          </div>
        </article>
      </div>

        <div v-else class="state-tip empty inline-empty">
          <span>该分类下还没有生成照片。</span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';

type HistoryItem = {
  id: string;
  category: string;
  displayCategory: string;
  templateId: string;
  templateName: string | null;
  outputPath: string;
  params: string;
  createdAt: string;
  finishedAt: string | null;
  title: string | null;
};

type DisplayHistoryItem = HistoryItem & { dataUrl: string | null };

type TemplateRow = {
  category: string;
};

const ALL_CATEGORY = '全部';
const TEMPLATE_CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;
const EXTRA_CATEGORY_ORDER = ['证件照', '参考图生成', '高清修复', '发型设计', '表情包设计', '头像设计', '换装'] as const;

const loading = ref(true);
const refreshing = ref(false);
const loadError = ref<string | null>(null);
const items = ref<DisplayHistoryItem[]>([]);
const templateCategories = ref<string[]>([...TEMPLATE_CATEGORY_ORDER]);
const activeCategory = ref<string>(ALL_CATEGORY);

const buckets = computed<Map<string, DisplayHistoryItem[]>>(() => {
  const map = new Map<string, DisplayHistoryItem[]>();
  for (const item of items.value) {
    const key = item.displayCategory || '未分类';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(item);
  }
  for (const group of map.values()) {
    group.sort((a, b) => (b.finishedAt || b.createdAt).localeCompare(a.finishedAt || a.createdAt));
  }
  return map;
});

const allCategories = computed(() => {
  const ordered = [...templateCategories.value, ...EXTRA_CATEGORY_ORDER];
  const dynamic = Array.from(buckets.value.keys())
    .filter((category) => category !== ALL_CATEGORY && !ordered.includes(category))
    .sort((a, b) => a.localeCompare(b, 'zh'));
  return [...ordered, ...dynamic];
});

const categoryTabs = computed(() => [
  { label: ALL_CATEGORY, value: ALL_CATEGORY },
  ...allCategories.value.map((category) => ({
    label: category,
    value: category
  }))
]);

const activeItems = computed(() => {
  if (activeCategory.value === ALL_CATEGORY) return items.value;
  return buckets.value.get(activeCategory.value) ?? [];
});

async function loadTemplateCategories() {
  const config = (await window.portraitbase.listConfig()) as { templates?: TemplateRow[] };
  const customCategories = Array.from(
    new Set((config.templates ?? []).map((tpl) => tpl.category).filter(Boolean))
  ).filter((category) => !TEMPLATE_CATEGORY_ORDER.includes(category as (typeof TEMPLATE_CATEGORY_ORDER)[number]));
  templateCategories.value = [...TEMPLATE_CATEGORY_ORDER, ...customCategories.sort((a, b) => a.localeCompare(b, 'zh'))];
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
    const nextItems = rows.map((row) => ({ ...row, dataUrl: null }));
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

    if (activeCategory.value !== ALL_CATEGORY && !buckets.value.has(activeCategory.value)) {
      activeCategory.value = ALL_CATEGORY;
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

const activeCategoryCount = computed(() => {
  if (activeCategory.value === ALL_CATEGORY) return items.value.length;
  return activeItems.value.length;
});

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
  if (activeCategory.value !== ALL_CATEGORY && !buckets.value.has(activeCategory.value)) {
    activeCategory.value = ALL_CATEGORY;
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
  gap: var(--space-xl);
  min-height: 0;
}

.history-shell {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 180px minmax(0, 1fr);
  gap: var(--space-xl);
  align-items: start;
}

.category-sidebar {
  position: sticky;
  top: 0;
  align-self: start;
  max-height: 100%;
  overflow: auto;
  border-right: 1px solid var(--color-border-subtle);
  padding-right: var(--space-md);
}

.category-tabs {
  width: 100%;
}

.category-tabs :deep(ul[role="tablist"]) {
  width: 100%;
}

.history-body {
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.group-header {
  display: flex;
  align-items: center;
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

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--space-lg);
}

@media (max-width: 900px) {
  .history-shell {
    grid-template-columns: 1fr;
  }

  .category-sidebar {
    position: static;
    border-right: 0;
    border-bottom: 1px solid var(--color-border-subtle);
    padding-right: 0;
    padding-bottom: var(--space-md);
  }

  .category-tabs :deep(ul[role="tablist"]) {
    flex-direction: row;
    overflow-x: auto;
    scrollbar-width: thin;
  }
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

.card-meta {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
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

.card-time {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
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
