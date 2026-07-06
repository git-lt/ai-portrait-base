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

      <!-- 图表区（VChart） -->
      <div class="chart-grid">
        <article class="chart-card chart-trend">
          <div class="chart-title">近 30 天生成趋势</div>
          <div v-if="stats.daily.length" class="chart-body">
            <VChartContainer :spec="trendSpec" />
          </div>
          <div v-else class="chart-empty">近 30 天暂无生成</div>
        </article>

        <article class="chart-card chart-category">
          <div class="chart-title">生成类目占比</div>
          <div v-if="stats.byCategory.length" class="chart-body">
            <VChartContainer :spec="categorySpec" />
          </div>
          <div v-else class="chart-empty">暂无类目数据</div>
        </article>

        <article class="chart-card chart-model">
          <div class="chart-title">模型使用排行</div>
          <div v-if="stats.byModel.length" class="chart-body">
            <VChartContainer :spec="modelSpec" />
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
import VChartContainer from '../components/VChartContainer.vue';
import type {
  DashboardStats,
  CacheStats
} from '../types/window.d.ts';

const loading = ref(true);
const refreshing = ref(false);
const loadError = ref<string | null>(null);

/** 空值结构：初始即为非空对象，模板里 stats.xxx 永远安全（无需可选链） */
function emptyStats(): DashboardStats {
  return {
    range: 'all',
    totals: {
      generated: 0, succeeded: 0, failed: 0, pending: 0,
      successRate: 0, totalCost: 0, avgDurationSec: null,
      firstUsedAt: null, lastUsedAt: null
    },
    daily: [], byCategory: [], byModel: []
  };
}

const stats = ref<DashboardStats>(emptyStats());
const cacheStats = ref<CacheStats | null>(null);
let loaded = false;

const hasAnyTask = computed(() => {
  const t = stats.value.totals;
  return t.generated + t.failed + t.pending > 0;
});

// ---------- VChart spec 派生 ----------

/**
 * 近 30 天日期骨架（YYYY-MM-DD），用于把后端稀疏的 daily 补全为连续 30 天。
 * 缺失的日子 count 记 0，保证柱状图每天一根柱子、X 轴 30 个标签齐全。
 */
function buildLast30Days(): string[] {
  const days: string[] = [];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  for (let i = 29; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    // 与后端 substr(createdAt,1,10) 的 ISO 日期前缀格式一致
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    days.push(`${y}-${m}-${day}`);
  }
  return days;
}

/** 把后端稀疏 daily 按 30 天骨架补全（无数据记 0），返回展示用的 {date:MM-DD, count}[] */
const fullDaily = computed(() => {
  const daily = stats.value?.daily ?? [];
  const map = new Map(daily.map((d) => [d.date, d.count]));
  return buildLast30Days().map((iso) => ({
    date: iso.slice(5), // MM-DD
    count: map.get(iso) ?? 0
  }));
});

/** 近 30 天生成趋势：柱状图，X=日期(MM-DD)，Y=生成数 */
const trendSpec = computed<Record<string, unknown>>(() => {
  return {
    type: 'bar',
    data: [
      {
        id: 'trend',
        values: fullDaily.value
      }
    ],
    xField: 'date',
    yField: 'count',
    // 柱宽约束：30 根柱子都能容下，少量数据时也不会过宽
    barMaxWidth: 16,
    barMinWidth: 4,
    barGapInGroup: 2,
    bar: {
      style: { cornerRadius: [3, 3, 0, 0] }
    },
    label: {
      visible: true,
      position: 'top',
      style: { fontSize: 9, stroke: 'transparent', lineWidth: 0 }
    },
    axes: [
      {
        orient: 'bottom',
        // 显示全部 30 个日期标签（关闭抽样）
        sampling: false,
        label: { visible: true, style: { fontSize: 9, angle: -45, textAlign: 'right' } },
        domainLine: { visible: true }
      },
      {
        orient: 'left',
        visible: true,
        label: { visible: true, style: { fontSize: 10 } },
        grid: { visible: true, style: { stroke: 'var(--color-border-subtle)', lineDash: [3, 3] } }
      }
    ],
    tooltip: { mark: { content: [{ key: '生成数', value: (d: { count?: number }) => d?.count ?? 0 }] } },
    padding: { top: 20, right: 12, bottom: 28, left: 8 },
    autoFit: true
  };
});

/** 生成类目占比：环形图 */
const categorySpec = computed<Record<string, unknown>>(() => {
  const cats = stats.value?.byCategory ?? [];
  return {
    type: 'pie',
    data: [
      {
        id: 'category',
        values: cats.map((c: { category: string; count: number }) => ({ category: c.category, count: c.count }))
      }
    ],
    valueField: 'count',
    categoryField: 'category',
    // 收紧半径，给图例和外标签留空间
    outerRadius: 0.7,
    innerRadius: 0.5,
    label: {
      visible: true,
      position: 'outside',
      style: { fontSize: 11 }
    },
    legends: {
      visible: true,
      orient: 'right',
      position: 'middle',
      itemLabel: { style: { fontSize: 11 } }
    },
    tooltip: { mark: { content: [{ key: (d: { category?: string }) => d?.category ?? '', value: (d: { count?: number }) => d?.count ?? 0 }] } },
    padAngle: 2,
    pie: { style: { stroke: 'transparent' } },
    // 中心展示总生成数
    indicator: {
      visible: true,
      title: { visible: true, style: { text: '总计', fontSize: 12, fill: 'var(--color-text-hint)' } },
      content: {
        visible: true,
        style: {
          text: () => String(cats.reduce((sum, c) => sum + c.count, 0)),
          fontSize: 22,
          fontWeight: 'bold',
          fill: 'var(--color-text-primary)'
        }
      }
    },
    autoFit: true
  };
});

/** 模型使用排行：横向条形图（bar + direction horizontal），X=数值, Y=类目 */
const modelSpec = computed<Record<string, unknown>>(() => {
  const models = stats.value?.byModel ?? [];
  return {
    type: 'bar',
    data: [
      {
        id: 'model',
        values: models.map((m: { name: string | null; modelId: string; count: number }) => ({ model: m.name || m.modelId, count: m.count }))
      }
    ],
    xField: 'count',
    yField: 'model',
    direction: 'horizontal',
    // 条形高度约束：条目少时不至于过粗，条目多时不粘连
    barMaxWidth: 20,
    barMinWidth: 6,
    bar: { style: { cornerRadius: [0, 4, 4, 0] } },
    label: {
      visible: true,
      position: 'right',
      style: { fontSize: 11, stroke: 'transparent', lineWidth: 0 }
    },
    axes: [
      {
        orient: 'left',
        label: { visible: true, style: { fontSize: 11 } },
        domainLine: { visible: false },
        tick: { visible: false }
      },
      {
        orient: 'bottom',
        visible: true,
        label: { visible: true, style: { fontSize: 10 } },
        grid: { visible: true, style: { stroke: 'var(--color-border-subtle)', lineDash: [3, 3] } }
      }
    ],
    tooltip: { mark: { content: [{ key: '使用次数', value: (d: { count?: number }) => d?.count ?? 0 }] } },
    padding: { top: 12, right: 32, bottom: 8, left: 8 },
    autoFit: true
  };
});

// ---------- 数据加载 ----------
async function loadStats() {
  if (!loading.value) refreshing.value = true;
  loading.value = !loaded;
  loadError.value = null;
  try {
    const [s, c] = await Promise.all([
      window.portraitbase.getDashboardStats(),
      window.portraitbase.getCacheStats()
    ]);
    stats.value = s;
    cacheStats.value = c;
    loaded = true;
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
  height: 300px;
}

.chart-empty {
  height: 300px;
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
