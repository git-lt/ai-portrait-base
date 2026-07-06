<template>
  <div class="form">
    <!-- 输入图预览（底片 / 参考图） -->
    <div class="form-row">
      <div v-if="inputItems?.length" class="input-list">
        <button
          v-for="item in inputItems"
          :key="item.path"
          class="input-thumb"
          :class="{ active: selectedInputPath === item.path }"
          @click="$emit('update:selectedInputPath', item.path)"
        >
          <img :src="item.dataUrl" class="input-thumb-img" :alt="inputLabel" />
        </button>
      </div>
      <div v-else-if="inputPreviewUrl" class="input-preview-wrap">
        <img :src="inputPreviewUrl" class="input-preview" :alt="inputLabel" />
      </div>
      <div v-else class="input-missing">
        <UIcon name="i-lucide-image-off" class="missing-icon" />
        <span>{{ inputMissingHint || `未设置${inputLabel}` }}</span>
      </div>
    </div>

    <!-- 提示词 -->
    <div v-if="showPrompt !== false" class="form-row">
      <slot name="prompt-extra"></slot>
      <textarea
        :value="prompt"
        @input="onPromptInput"
        class="prompt-input"
        rows="6"
        :readonly="promptReadonly"
        :placeholder="promptPlaceholder || '描述你想要的生成效果'"
      ></textarea>
    </div>

    <!-- 比例选择 -->
    <div class="form-row">
      <label class="form-label">比例</label>
      <div class="opt-row">
        <button
          v-for="item in aspectOptions"
          :key="item"
          class="opt-card"
          :class="{ active: aspect === item }"
          @click="$emit('update:aspect', item)"
        >{{ item }}</button>
      </div>
    </div>

    <!-- 分辨率选择 -->
    <div class="form-row">
      <label class="form-label">分辨率</label>
      <div class="opt-row">
        <button
          v-for="item in resolutionOptions"
          :key="item"
          class="opt-card"
          :class="{ active: resolution === item }"
          @click="$emit('update:resolution', item)"
        >{{ item }}</button>
      </div>
    </div>

    <button
      class="generate-btn"
      :disabled="!canGenerate || taskState === 'running'"
      @click="$emit('generate')"
    >
      <UIcon name="i-lucide-wand-sparkles" class="spark" />
      <span>{{ taskState === 'running' ? '生成中…' : '生成' }}</span>
    </button>

    <div v-if="error" class="form-error">{{ error }}</div>

    <!-- 生成结果 -->
    <div class="result-section">
      <div class="result-header">
        <span class="result-title">生成结果</span>
        <div class="result-header-right">
          <span v-if="taskState === 'running'" class="result-status">
            <span class="spinner" /> 正在生成…
          </span>
          <span v-else-if="results.length" class="result-count">共 {{ results.length }} 张</span>
          <button
            v-if="results.length"
            class="reveal-btn"
            @click="$emit('reveal')"
          >
            <DownloadIcon class="reveal-icon" />
            <span>在文件夹中显示</span>
          </button>
        </div>
      </div>

      <div class="result-list">
        <div v-if="taskState === 'running'" class="result-item result-loading">
          <span class="spinner" />
          <span>生成中…</span>
        </div>

        <div v-else-if="taskState === 'failed'" class="result-item result-error">
          <TipsIcon class="badge-icon" />
          <span class="error-text">{{ error || '生成失败' }}</span>
        </div>

        <div v-if="!results.length && taskState === 'idle'" class="result-empty">
          {{ emptyHint }}
        </div>

        <div v-for="item in results" :key="item.path" class="result-item">
          <img :src="item.dataUrl" class="result-image" alt="生成结果" />
          <!-- 底部渐变遮罩 + 预览/删除操作（hover 显现） -->
          <div class="result-overlay">
            <button class="overlay-btn" title="预览" @click="$emit('preview', item)">
              <UIcon name="i-lucide-eye" />
            </button>
            <button class="overlay-btn danger" title="删除" @click="$emit('delete', item)">
              <UIcon name="i-lucide-trash-2" />
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { DownloadIcon, TipsIcon } from 'tdesign-icons-vue-next';

type AspectRatio =
  | '1:1' | '16:9' | '9:16' | '4:3' | '3:4'
  | '3:2' | '2:3' | '4:5' | '5:4';
type ResolutionTier = '1k' | '2k' | '4k';
type TaskState = 'idle' | 'running' | 'succeeded' | 'failed';
type ResultItem = { path: string; dataUrl: string };

const props = defineProps<{
  inputPreviewUrl: string | null;
  inputItems?: ResultItem[];
  selectedInputPath?: string | null;
  inputLabel: string;
  inputMissingHint?: string;
  prompt: string;
  promptPlaceholder?: string;
  promptReadonly?: boolean;
  showPrompt?: boolean;
  aspect: AspectRatio;
  resolution: ResolutionTier;
  taskState: TaskState;
  results: ResultItem[];
  error: string | null;
  canGenerate: boolean;
  emptyHint?: string;
}>();

const emit = defineEmits<{
  (e: 'update:prompt', value: string): void;
  (e: 'update:aspect', value: AspectRatio): void;
  (e: 'update:resolution', value: ResolutionTier): void;
  (e: 'update:selectedInputPath', value: string): void;
  (e: 'generate'): void;
  (e: 'reveal'): void;
  (e: 'preview', item: ResultItem): void;
  (e: 'delete', item: ResultItem): void;
}>();

const aspectOptions: AspectRatio[] = ['1:1', '3:4', '4:3', '2:3', '3:2', '16:9', '9:16', '4:5', '5:4'];
const resolutionOptions: ResolutionTier[] = ['1k', '2k', '4k'];

const emptyHint = computed(() => props.emptyHint ?? '点击「生成」后，结果会显示在这里');

function onPromptInput(e: Event) {
  emit('update:prompt', (e.target as HTMLTextAreaElement).value);
}
</script>

<style scoped>
.form {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.form-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.form-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-label);
  font-weight: var(--font-weight-medium);
}

/* 输入图列表 / 预览（小尺寸缩略） */
.input-list {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  overflow-x: auto;
  padding-bottom: 2px;
}

.input-thumb {
  position: relative;
  flex: none;
  width: 76px;
  aspect-ratio: 3 / 4;
  padding: 0;
  border-radius: var(--radius-md);
  overflow: hidden;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
  cursor: pointer;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}

.input-thumb.active {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border), 0 0 18px rgba(147, 51, 234, 0.25);
}

.input-thumb-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.input-preview-wrap {
  width: 100px;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-md);
  overflow: hidden;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

.input-preview {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.input-missing {
  width: 100px;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-sm);
  text-align: center;
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  line-height: 1.4;
}

.missing-icon {
  width: 20px;
  height: 20px;
  color: var(--color-text-hint);
}

/* 提示词 */
.prompt-input {
  width: 100%;
  min-height: 96px;
  padding: 10px 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-input);
  background: var(--color-bg-input);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  line-height: 1.5;
  resize: vertical;
  font-family: inherit;
  transition: border-color 0.15s ease;
}

.prompt-input:focus {
  outline: none;
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border);
}

.prompt-input::placeholder {
  color: var(--color-text-placeholder);
}

/* 选项按钮组 */
.opt-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-sm);
}

.opt-card {
  height: 32px;
  min-width: 44px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: border-color 0.15s ease;
}

.opt-card.active {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border), 0 0 18px rgba(147, 51, 234, 0.25);
}

/* 生成按钮 */
.generate-btn {
  height: 44px;
  border-radius: var(--radius-lg);
  border: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  margin-top: var(--space-sm);
  background: var(--color-accent-primary);
  color: #ffffff;
  box-shadow: 0 10px 24px var(--color-accent-bg-hover);
}

.generate-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.spark,
.reveal-icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.form-error {
  font-size: var(--font-size-xs);
  color: var(--color-error);
}

/* 结果区 */
.result-section {
  margin-top: var(--space-sm);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.result-title {
  color: var(--color-text-label);
  font-size: var(--font-size-sm);
}

.result-header-right {
  display: flex;
  align-items: center;
  gap: 10px;
}

.reveal-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  font-size: var(--font-size-xs);
  transition: border-color 0.15s ease, color 0.15s ease;
}

.reveal-btn:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-primary);
}

.reveal-btn .reveal-icon {
  width: 12px;
  height: 12px;
}

.result-status,
.result-count {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
}

.result-list {
  display: flex;
  gap: var(--space-md);
  overflow-x: auto;
  padding-bottom: 8px;
  min-height: 120px;
}

.result-item {
  position: relative;
  flex: none;
  width: 140px;
}

.result-image {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

/* 底部渐变遮罩 + 操作按钮（hover 显现） */
.result-overlay {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 16px 8px 8px;
  border-radius: 0 0 var(--radius-md) var(--radius-md);
  background: linear-gradient(to top, rgba(0, 0, 0, 0.7), transparent);
  display: flex;
  justify-content: center;
  gap: var(--space-sm);
  opacity: 0;
  transition: opacity 0.2s ease;
}

.result-item:hover .result-overlay {
  opacity: 1;
}

.overlay-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: var(--radius-sm);
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease, border-color 0.15s ease;
}

.overlay-btn:hover {
  border-color: var(--color-accent-primary);
  background: rgba(147, 51, 234, 0.4);
}

.overlay-btn.danger:hover {
  border-color: var(--color-error);
  background: var(--color-error);
}

.overlay-btn :deep(svg) {
  width: 14px;
  height: 14px;
}

.result-loading,
.result-error,
.result-empty {
  flex: none;
  width: 140px;
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 12px;
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  text-align: center;
  line-height: 1.5;
}

.result-error {
  color: var(--color-error);
  border-color: rgba(220, 38, 38, 0.3);
}

.badge-icon {
  width: 14px;
  height: 14px;
  flex: none;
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
