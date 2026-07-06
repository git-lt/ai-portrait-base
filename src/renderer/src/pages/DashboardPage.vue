<template>
  <section class="dashboard-page">
    <!-- 四态：loading / error / empty / data -->
    <div v-if="loading" class="state-tip">
      <span class="spinner" />
      <span>正在加载统计数据…</span>
    </div>

    <div v-else-if="loadError" class="state-tip error">
      <UIcon name="i-lucide-circle-alert" class="state-icon" />
      <span>{{ loadError }}</span>
      <button class="retry-btn" @click="loadStats">重试</button>
    </div>

    <div v-else-if="!hasAnyTask" class="state-tip empty">
      <UIcon name="i-lucide-chart-column" class="empty-icon" />
      <span>还没有任何生成记录，无法展示统计。</span>
      <RouterLink to="/generate" class="link-btn">去生成</RouterLink>
    </div>

    <div v-else class="dashboard-shell">
      <!-- 顶部：标题 + 刷新 -->
      <div class="page-header">
        <div class="header-title-wrap">
          <h1 class="header-title">使用统计</h1>
          <span class="header-range">
            近 30 天趋势 · 全部任务汇总
          </span>
        </div>
        <UButton
          icon="i-lucide-refresh-cw"
          color="neutral"
          variant="ghost"
          size="sm"
          :disabled="refreshing"
          @click="loadStats"
        >刷新</UButton>
      </div>

      <!-- KPI 卡片网格 -->
      <div class="kpi-grid">
        <article class="kpi-card">
          <div class="kpi-label">累计生成</div>
          <div class="kpi-value">{{ stats.totals.generated }}</div>
          <div class="kpi-sub">
            成功 {{ stats.totals.succeeded }} · 失败 {{ stats.totals.failed }}
            <span v-if="stats.totals.pending" class="kpi-pending">· 在途 {{ stats.totals.pending }}</span>
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-label">成功率</div>
          <div class="kpi-value">{{ formatPercent(stats.totals.successRate) }}</div>
          <div class="kpi-sub">
            基于 {{ stats.totals.succeeded + stats.totals.failed }} 个已结束任务
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-label">累计花费</div>
          <div class="kpi-value">{{ formatCurrency(stats.totals.totalCost) }}</div>
          <div class="kpi-sub kpi-sub-warn">
            <UIcon name="i-lucide-info" class="sub-icon" />
            基于当前 stub 费率，AI 真实接入后为准
          </div>
        </article>

        <article class="kpi-card">
          <div class="kpi-label">平均耗时</div>
          <div class="kpi-value">
            {{ stats.totals.avgDurationSec == null ? '—' : formatDuration(stats.totals.avgDurationSec) }}
          </div>
          <div class="kpi-sub">仅统计成功任务</div>
        </article>

        <article class="kpi-card">
          <div class="kpi-label">缓存占用</div>
          <div class="kpi-value">{{ cacheStats ? formatBytes(cacheStats.totalSize) : '—' }}</div>
          <div class="kpi-sub">
            {{ cacheStats ? `${cacheStats.totalFiles} 个文件` : '加载中…' }}
          </div>
        </article>
      </div>

      <!-- 图表区 -->
      <div class="chart-grid">
        <article class="chart-card chart-trend">
          <div class="chart-title">近 30 天生成趋势</div>
          <div v-if="stats.daily.length" class="chart-body">
            <VueUiXy :dataset="trendDataset" :config="trendConfig" />
          </div>
          <div v-else class="chart-empty">近 30 天暂无生成</div>
        </article>

        <article class="chart-card chart-category">
          <div class="chart-title">生成类目占比</div>
          <div v-if="stats.byCategory.length" class="chart-body">
            <VueUiDonut :dataset="categoryDataset" :config="donutConfig" />
          </div>
          <div v-else class="chart-empty">暂无类目数据</div>
        </article>

        <article class="chart-card chart-model">
          <div class="chart-title">模型使用排行</div>
          <div v-if="stats.byModel.length" class="chart-body">
            <VueUiHorizontalBar :dataset="modelDataset" :config="barConfig" />
          </div>
          <div v-else class="chart-empty">暂无模型数据（任务未关联 modelId）</div>
        </article>
      </div>

      <!-- 首末使用时间 -->
      <div class="footer-meta">
        <span v-if="stats.totals.firstUsedAt">
          首次使用：{{ formatDateTime(stats.totals.firstUsedAt) }}
        </span>
        <span v-if="stats.totals.lastUsedAt">
          最近生成：{{ formatDateTime(stats.totals.lastUsedAt) }}
        </span>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { VueUiXy, VueUiDonut, VueUiHorizontalBar } from 'vue-data-ui';
import 'vue-data-ui/style.css';
import type {
  DashboardStats,
  CacheStats
} from '../types/window.d.ts';

const loading = ref(true);
const refreshing = ref(false);
const loadError = ref<string | null>(null);
const stats = ref<DashboardStats | null>(null);
const cacheStats = ref<CacheStats | null>(null);

// 设计 token 调色板：基于项目 accent + 语义色（深浅色主题下都会随变量切换）
const palette = [
  'var(--color-accent-primary)',
  'var(--color-accent-light)',
  'var(--color-success)',
  'var(--color-warning)',
  'var(--color-error)',
  'var(--color-text-tertiary)'
];

const hasAnyTask = computed(() => {
  const t = stats.value?.totals;
  if (!t) return false;
  return t.generated + t.failed + t.pending > 0;
});

// ---------- 图表数据派生 ----------
const trendDataset = computed(() => {
  const daily = stats.value?.daily ?? [];
  // VueUiXy 的 series 是 number[]，X 轴标签在 config.chart.axis.labels.xLabels
  return [
    {
      name: '生成数',
      type: 'bar' as const,
      color: 'var(--color-accent-primary)',
      series: daily.map((d) => d.count)
    }
  ];
});

const trendConfig = computed(() => {
  const daily = stats.value?.daily ?? [];
  return {
    useCssZoom: true,
    style: {
      fontFamily: 'inherit',
      chart: {
        backgroundColor: 'transparent',
        color: 'var(--color-text-secondary)',
        padding: { top: 12, right: 12, bottom: 12, left: 28 },
        axis: {
          color: 'var(--color-border-default)',
          labels: {
            color: 'var(--color-text-hint)',
            xLabels: daily.map((d) => d.date.slice(5)) // MM-DD
          },
          name: { color: 'var(--color-text-hint)' }
        },
        title: { text: '', color: 'var(--color-text-primary)' },
        grid: { stroke: 'var(--color-border-subtle)', showVerticalLines: false },
        tooltip: {
          backgroundColor: 'var(--color-bg-card)',
          color: 'var(--color-text-primary)',
          borderColor: 'var(--color-border-default)'
        },
        legend: { show: false }
      }
    }
  };
});

const categoryDataset = computed(() => {
  const cats = stats.value?.byCategory ?? [];
  return cats.map((c, i) => ({
    name: c.category,
    values: [c.count],
    color: palette[i % palette.length]
  }));
});

const donutConfig = computed(() => ({
  useCssZoom: true,
  style: {
    fontFamily: 'inherit',
    chart: {
      useCustomPalette: true,
      palette: palette,
      title: { text: '', color: 'var(--color-text-primary)' },
      legend: {
        show: true,
        position: 'right',
        fontSize: 12,
        color: 'var(--color-text-secondary)'
      },
      tooltip: {
        backgroundColor: 'var(--color-bg-card)',
        color: 'var(--color-text-primary)',
        borderColor: 'var(--color-border-default)'
      }
    }
  }
}));

const modelDataset = computed(() => {
  const models = stats.value?.byModel ?? [];
  return models.map((m, i) => ({
    name: m.name || m.modelId,
    value: m.count,
    color: palette[i % palette.length]
  }));
});

const barConfig = computed(() => ({
  useCssZoom: true,
  style: {
    fontFamily: 'inherit',
    chart: {
      backgroundColor: 'transparent',
      color: 'var(--color-text-secondary)',
      useCustomPalette: true,
      palette: palette,
      title: { text: '', color: 'var(--color-text-primary)' },
      axis: {
        color: 'var(--color-border-default)',
        labels: { color: 'var(--color-text-hint)' }
      },
      legend: { show: false },
      tooltip: {
        backgroundColor: 'var(--color-bg-card)',
        color: 'var(--color-text-primary)',
        borderColor: 'var(--color-border-default)'
      }
    }
  }
}));

// ---------- 数据加载 ----------
async function loadStats() {
  if (!loading.value) refreshing.value = true;
  loading.value = stats.value === null;
  loadError.value = null;
  try {
    const [s, c] = await Promise.all([
      window.portraitbase.getDashboardStats(),
      window.portraitbase.getCacheStats()
    ]);
    stats.value = s;
    cacheStats.value = c;
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '加载统计数据失败';
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

// ---------- 格式化工具 ----------
function formatPercent(v: number): string {
  return `${(v * 100).toFixed(1)}%`;
}
function formatCurrency(v: number): string {
  return `¥${v.toFixed(2)}`;
}
function formatDuration(sec: number): string {
  if (sec < 60) return `${sec.toFixed(1)} 秒`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `${m} 分 ${s} 秒`;
}
function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit'
  }).format(d);
}

onMounted(loadStats);
</script>

<style scoped>
.dashboard-page {
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
  min-height: 0;
}

.dashboard-shell {
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
}

/* 顶部标题区 */
.page-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-md);
}

.header-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.header-title {
  margin: 0;
  font-size: var(--font-size-2xl);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  line-height: var(--line-height-2xl);
}

.header-range {
  font-size: var(--font-size-sm);
  color: var(--color-text-hint);
}

/* KPI 卡片网格 */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--space-lg);
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
  padding: var(--space-lg);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
}

.kpi-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
  font-weight: var(--font-weight-medium);
}

.kpi-value {
  font-size: 28px;
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  line-height: 1.2;
}

.kpi-sub {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.kpi-pending {
  color: var(--color-warning);
}

.kpi-sub-warn {
  color: var(--color-warning);
}

.sub-icon {
  width: 12px;
  height: 12px;
  flex: none;
}

/* 图表区 */
.chart-grid {
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: var(--space-lg);
}

.chart-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-lg);
  border: 1px solid var(--color-border-subtle);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
  min-width: 0;
}

.chart-trend {
  grid-column: 1 / -1;
}

.chart-model {
  grid-column: 1 / -1;
}

.chart-title {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.chart-body {
  width: 100%;
  height: 280px;
}

.chart-body :deep(svg) {
  width: 100%;
  height: 100%;
  max-width: 100%;
}

.chart-empty {
  height: 280px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-sm);
  color: var(--color-text-hint);
}

/* 底部元信息 */
.footer-meta {
  display: flex;
  gap: var(--space-xl);
  flex-wrap: wrap;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  padding-top: var(--space-sm);
  border-top: 1px solid var(--color-border-subtle);
}

/* 响应式：窄屏单列 */
@media (max-width: 900px) {
  .chart-grid {
    grid-template-columns: 1fr;
  }
}

/* 四态样式（与 HistoryPage 风格统一） */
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

.state-icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.empty-icon {
  width: 32px;
  height: 32px;
  flex: none;
  color: var(--color-text-hint);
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
