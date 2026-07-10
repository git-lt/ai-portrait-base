<template>
  <section v-if="result" class="result-card">
    <div class="result-header">
      <span class="result-title">{{ title }}</span>
      <button class="copy-all" title="复制全部" @click="copyText(allText)">
        <UIcon name="i-lucide-copy" />
      </button>
    </div>

    <div v-for="field in fields" :key="field.label" class="result-field">
      <div class="field-header">
        <span>{{ field.label }}</span>
        <button class="field-copy" :title="`复制${field.label}`" @click="copyText(field.value)">
          <UIcon name="i-lucide-copy" />
        </button>
      </div>
      <p v-if="field.kind === 'text'" class="field-text">{{ field.value }}</p>
      <div v-else class="tag-list">
        <span v-for="item in field.items" :key="item" class="tag-chip">{{ item }}</span>
      </div>
    </div>

    <p v-if="copyMessage" class="copy-message">{{ copyMessage }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';

type TextField = { label: string; kind: 'text'; value: string; items: string[] };
type ListField = { label: string; kind: 'list'; value: string; items: string[] };

const props = defineProps<{
  title: string;
  fields: Array<TextField | ListField>;
}>();

const result = computed(() => props.fields.length > 0);
const allText = computed(() => props.fields.map((field) => `${field.label}：\n${field.value}`).join('\n\n'));
const copyMessage = ref('');

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copyMessage.value = '已复制';
  } catch {
    copyMessage.value = '复制失败，请手动复制';
  }
  window.setTimeout(() => {
    copyMessage.value = '';
  }, 1600);
}
</script>

<style scoped>
.result-card {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-md);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  background: var(--color-bg-card);
}

.result-header,
.field-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
}

.result-title {
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
}

.copy-all,
.field-copy {
  width: 28px;
  height: 28px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
}

.copy-all:hover,
.field-copy:hover {
  background: var(--color-bg-input);
  color: var(--color-accent-light);
}

.copy-all :deep(svg),
.field-copy :deep(svg) {
  width: 14px;
  height: 14px;
}

.result-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.field-header {
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
}

.field-text {
  margin: 0;
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-base);
  white-space: pre-wrap;
  word-break: break-word;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
}

.tag-chip {
  max-width: 100%;
  padding: 2px var(--space-sm);
  border-radius: var(--radius-sm);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
}

.copy-message {
  margin: 0;
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  text-align: right;
}
</style>
