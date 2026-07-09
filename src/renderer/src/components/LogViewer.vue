<template>
    <USlideover
    :open="open"
    title="运行日志"
    :description="currentFileName || '日志文件路径加载中…'"
    side="right"
    :ui="{ content: 'w-[480px] max-w-[90vw]' }"
    @update:open="emit('update:open', $event)"
  >
    <template #body>
      <div class="log-panel">
        <!-- 工具栏 -->
        <div class="toolbar">
          <div class="filter-group">
            <button
              v-for="opt in levelOptions"
              :key="opt.value"
              type="button"
              class="filter-btn"
              :class="{ active: level === opt.value }"
              @click="level = opt.value"
            >
              {{ opt.label }}
            </button>
          </div>

          <div class="actions">
            <label class="auto-toggle" title="开启后每 2 秒自动追加新日志">
              <USwitch v-model="autoRefresh" size="sm" />
              <span class="auto-label">自动刷新</span>
            </label>

            <UButton
              icon="i-lucide-eraser"
              color="neutral"
              variant="ghost"
              size="xs"
              :ui="{ base: 'h-7 px-2 text-xs' }"
              @click="onClear"
            >
              清空
            </UButton>
            <UButton
              icon="i-lucide-folder-open"
              color="neutral"
              variant="ghost"
              size="xs"
              :ui="{ base: 'h-7 px-2 text-xs' }"
              :loading="revealing"
              @click="onReveal"
            >
              打开文件夹
            </UButton>
            <UButton
              icon="i-lucide-refresh-cw"
              color="neutral"
              variant="ghost"
              size="xs"
              :ui="{ base: 'h-7 px-2 text-xs' }"
              @click="reload"
            />
          </div>
        </div>

        <!-- 日志列表 -->
        <div ref="listEl" class="log-list">
          <div v-if="!filteredEntries.length" class="empty">暂无日志</div>
          <div
            v-for="(entry, idx) in filteredEntries"
            :key="`${entry.ts}-${idx}`"
            class="log-line"
            :class="`level-${entry.level}`"
          >
            <span class="ts">{{ formatTime(entry.ts) }}</span>
            <span class="lv">{{ entry.level.toUpperCase() }}</span>
            <span class="src">{{ entry.source }}</span>
            <span class="msg">{{ entry.message }}</span>
            <span v-if="entry.meta !== undefined" class="meta">{{ formatMeta(entry.meta) }}</span>
          </div>
        </div>
      </div>
    </template>
  </USlideover>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue';

type Level = 'info' | 'warn' | 'error';
type LogEntry = { ts: number; level: Level; source: string; message: string; meta?: unknown };

const props = defineProps<{ open?: boolean }>();
const emit = defineEmits<{ 'update:open': [value: boolean] }>();

const open = computed(() => !!props.open);

const entries = ref<LogEntry[]>([]);
const level = ref<'all' | Level>('all');
const autoRefresh = ref(true);
const currentFileName = ref('');
const revealing = ref(false);
const listEl = ref<HTMLElement | null>(null);

let lastTs = 0;
let timer: ReturnType<typeof setInterval> | null = null;

const levelOptions = [
  { value: 'all' as const, label: '全部' },
  { value: 'info' as const, label: 'Info' },
  { value: 'warn' as const, label: 'Warn' },
  { value: 'error' as const, label: 'Error' }
];

const filteredEntries = computed(() =>
  level.value === 'all' ? entries.value : entries.value.filter((e) => e.level === level.value)
);

function formatTime(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => (n < 10 ? `0${n}` : String(n));
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function formatMeta(meta: unknown): string {
  try {
    if (meta instanceof Error) return JSON.stringify({ message: meta.message });
    if (typeof meta === 'string') return meta;
    return JSON.stringify(meta);
  } catch {
    return String(meta);
  }
}

async function loadInitial() {
  const res = await window.portraitbase.getLogs({ limit: 500 });
  entries.value = res.entries;
  lastTs = res.serverTime;
  await loadFileName();
}

async function loadFileName() {
  try {
    const r = await window.portraitbase.getLogFilePath();
    const parts = (r.path || '').split(/[\\/]/);
    currentFileName.value = parts[parts.length - 1] || r.path;
  } catch {
    currentFileName.value = '';
  }
}

async function pollIncremental() {
  if (!open.value) return;
  try {
    const res = await window.portraitbase.getLogs({ since: lastTs, limit: 500 });
    if (res.entries.length) {
      entries.value.push(...res.entries);
      // 控制内存：最多保留最近 1000 条
      if (entries.value.length > 1000) {
        entries.value.splice(0, entries.value.length - 1000);
      }
      lastTs = res.serverTime;
      scrollToBottom();
    } else {
      lastTs = res.serverTime;
    }
  } catch {
    // 忽略单次轮询失败
  }
}

function reload() {
  entries.value = [];
  lastTs = 0;
  loadInitial().then(scrollToBottom);
}

function onClear() {
  entries.value = [];
}

async function scrollToBottom() {
  await nextTick();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      const el = listEl.value;
      if (el) el.scrollTop = el.scrollHeight;
    });
  });
}

async function onReveal() {
  revealing.value = true;
  try {
    const { path } = await window.portraitbase.getLogFilePath();
    await window.portraitbase.revealFile(path);
  } finally {
    revealing.value = false;
  }
}

function startTimer() {
  if (timer) return;
  timer = setInterval(() => {
    if (autoRefresh.value) pollIncremental();
  }, 2000);
}
function stopTimer() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

watch(() => props.open, (v) => {
  if (v) {
    if (!entries.value.length) {
      loadInitial().then(scrollToBottom);
    } else {
      scrollToBottom();
    }
    startTimer();
  } else {
    stopTimer();
  }
});

watch(autoRefresh, (v) => {
  if (v && open.value) startTimer();
});

onBeforeUnmount(stopTimer);
</script>

<style scoped>
.log-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  padding-bottom: var(--space-md);
  border-bottom: 1px solid var(--border-subtle);
  flex-wrap: wrap;
}

.filter-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: var(--radius-sm);
  background: var(--bg-input, rgba(255, 255, 255, 0.05));
}

.filter-btn {
  border: none;
  background: transparent;
  color: var(--text-secondary);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
  padding: 4px 10px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}
.filter-btn:hover {
  color: var(--text-primary);
}
.filter-btn.active {
  background: var(--accent);
  color: #fff;
}

.actions {
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
}

.auto-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  color: var(--text-secondary);
}
.auto-label {
  font-size: var(--font-size-xs);
}

.log-list {
  flex: 1;
  min-height: 0;
  overflow: auto;
  margin-top: var(--space-md);
  font-family: 'JetBrains Mono', 'SF Mono', Menlo, Consolas, monospace;
}

.empty {
  color: var(--text-tertiary);
  font-size: var(--font-size-sm);
  text-align: center;
  padding: var(--space-xl) 0;
}

.log-line {
  display: grid;
  grid-template-columns: auto auto auto 1fr;
  align-items: baseline;
  gap: var(--space-sm);
  padding: 4px 6px;
  border-radius: 4px;
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
  color: var(--text-secondary);
}
.log-line:hover {
  background: var(--border-subtle);
}
.log-line .ts {
  color: var(--text-tertiary);
  white-space: nowrap;
}
.log-line .lv {
  font-weight: 600;
  font-size: 10px;
  letter-spacing: 0.04em;
  white-space: nowrap;
}
.log-line .src {
  color: var(--text-tertiary);
  white-space: nowrap;
}
.log-line .msg {
  color: var(--text-primary);
  word-break: break-word;
  white-space: pre-wrap;
}
.log-line .meta {
  grid-column: 1 / -1;
  margin-top: 2px;
  padding-left: var(--space-md);
  color: var(--text-tertiary);
  font-size: 10px;
  word-break: break-all;
}

/* 级别配色（使用语义色变量） */
.log-line.level-info .lv {
  color: var(--text-secondary);
}
.log-line.level-warn .lv {
  color: var(--color-warning);
}
.log-line.level-warn {
  background: rgba(245, 158, 11, 0.06);
}
.log-line.level-error .lv {
  color: var(--color-error);
}
.log-line.level-error {
  background: rgba(239, 68, 68, 0.06);
}
</style>
