<template>
  <section class="tool-page">
    <header class="page-header"><WorkshopToolNav /></header>

    <div class="tool-body">
      <div class="input-pane">
        <div class="input-card">
          <div class="mode-switch">
            <button class="mode-button" :class="{ active: mode === 'general' }" @click="mode = 'general'">通用优化</button>
            <button class="mode-button" :class="{ active: mode === 'portrait' }" @click="mode = 'portrait'">人像改写</button>
          </div>
          <p class="mode-description">{{ mode === 'general' ? '补全画面表达，保留你的核心创作意图' : '改写为适合指定人物形象生成的提示词' }}</p>
          <UTextarea v-model="sourcePrompt" :rows="12" :maxlength="4000" placeholder="输入或粘贴需要转换的提示词" class="prompt-input" />
          <div class="input-footer">
            <span :class="{ invalid: sourcePrompt.trim().length > 0 && !validLength }">{{ sourcePrompt.trim().length }} / 4000</span>
            <span>至少 5 个字符</span>
          </div>
          <UButton block :loading="running" :disabled="!validLength || running" @click="convert">转换提示词</UButton>
          <p v-if="error" class="error-text">{{ error }}</p>
        </div>
      </div>

      <aside class="result-pane">
        <div class="result-wrap">
          <TextFeatureResultCard v-if="result" title="转换结果" :fields="resultFields" />
          <div v-else class="empty-state">
            <UIcon name="i-lucide-text-cursor-input" />
            <span>转换结果会显示在这里</span>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';
import TextFeatureResultCard from '../components/TextFeatureResultCard.vue';

const mode = ref<PromptConversionMode>('general');
const sourcePrompt = ref('');
const running = ref(false);
const error = ref<string | null>(null);
const result = ref<Extract<PromptConversionResult, { ok: true }> | null>(null);

const validLength = computed(() => {
  const length = sourcePrompt.value.trim().length;
  return length >= 5 && length <= 4000;
});
const resultFields = computed(() => {
  if (!result.value) return [];
  const fields = [
    { label: '最终提示词', kind: 'text' as const, value: result.value.prompt, items: [] },
    { label: '优化说明', kind: 'text' as const, value: result.value.summary, items: [] }
  ];
  if (result.value.constraints.length) fields.push({ label: '关键约束', kind: 'list', value: result.value.constraints.join('、'), items: result.value.constraints });
  return fields;
});

async function convert() {
  if (!validLength.value || running.value) return;
  running.value = true;
  error.value = null;
  result.value = null;
  const response = await window.portraitbase.convertPrompt({ sourcePrompt: sourcePrompt.value.trim(), mode: mode.value });
  running.value = false;
  if (response.ok) result.value = response;
  else error.value = response.error;
}
</script>

<style scoped>
.tool-page { padding: var(--content-padding-right); padding-left: var(--content-padding-left); display: flex; flex-direction: column; gap: var(--space-xl); min-height: 0; height: 100%; }
.page-header { display: flex; align-items: center; }
.tool-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--space-xl); align-items: start; }
.input-pane { min-width: 0; }
.input-card, .result-wrap { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-md); border-radius: var(--radius-lg); background: var(--color-bg-panel); }
.mode-switch { display: inline-flex; align-self: flex-start; padding: var(--space-xs); gap: var(--space-xs); border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-bg-input); }
.mode-button { height: 30px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text-secondary); cursor: pointer; font-size: var(--font-size-sm); }
.mode-button.active { background: var(--color-accent-primary); color: #fff; }
.mode-description { margin: 0; color: var(--color-text-secondary); font-size: var(--font-size-sm); line-height: var(--line-height-sm); }
.prompt-input :deep(textarea) { min-height: 260px; resize: vertical; }
.input-footer { display: flex; justify-content: space-between; color: var(--color-text-hint); font-size: var(--font-size-xs); }
.input-footer .invalid { color: var(--color-error); }
.error-text { margin: 0; color: var(--color-error); font-size: var(--font-size-sm); }
.empty-state { min-height: 260px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-sm); color: var(--color-text-hint); font-size: var(--font-size-sm); text-align: center; }
.empty-state :deep(svg) { width: 28px; height: 28px; color: var(--color-accent-primary); }
@media (max-width: 1080px) { .tool-body { grid-template-columns: 1fr; } }
</style>
