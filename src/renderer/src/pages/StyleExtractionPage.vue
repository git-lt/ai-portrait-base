<template>
  <section class="tool-page">
    <header class="page-header">
      <WorkshopToolNav />
    </header>

    <div class="tool-body">
      <div class="upload-pane">
        <UFileUpload
          v-if="!previewUrl && !uploadStage"
          v-model="selectedFile"
          accept="image/jpeg,image/png"
          label="拖拽或点击上传图片"
          variant="area"
          :multiple="false"
          :file-delete="false"
          :disabled="running"
          class="uploader"
          :ui="{
            root: 'w-full aspect-[4/3] overflow-hidden',
            base: 'h-full w-full flex items-center justify-center !border-dashed !border-[var(--upload-border)] !bg-[image:var(--upload-gradient)] !rounded-[var(--radius-lg)]',
            label: '!text-base !font-semibold',
            leading: '!mb-3'
          }"
        >
          <template #leading><UIcon name="i-lucide-image-up" class="upload-icon" /></template>
          <template #description><span class="upload-desc">支持 JPG / PNG 格式，大小不超过 10MB</span></template>
        </UFileUpload>

        <div v-else-if="uploadStage" class="upload-state">
          <span class="spinner" />
          <span>{{ uploadStage === 'compressing' ? '正在处理图片…' : '正在上传图片…' }}</span>
        </div>

        <div v-else class="preview-wrap">
          <img :src="previewUrl" alt="待分析图片" class="preview-image" />
          <button class="replace-button" :disabled="running" @click="replaceInput?.click()">
            <UIcon name="i-lucide-refresh-cw" />
            替换图片
          </button>
          <input ref="replaceInput" type="file" accept="image/jpeg,image/png" class="hidden-input" @change="onReplace" />
        </div>
        <p v-if="uploadError" class="error-text">{{ uploadError }}</p>
      </div>

      <aside class="form-pane">
        <div class="form-card">
          <div class="mode-switch">
            <button class="mode-button" :class="{ active: mode === 'reconstruct' }" @click="mode = 'reconstruct'">还原原图</button>
            <button class="mode-button" :class="{ active: mode === 'transfer' }" @click="mode = 'transfer'">提取风格</button>
          </div>
          <p class="mode-description">{{ mode === 'reconstruct' ? '生成尽可能复现原图内容的提示词' : '生成可用于其他题材的去主体化风格提示词' }}</p>
          <UButton block :loading="running" :disabled="!uploadedPath || running" @click="extract">
            开始提取
          </UButton>
          <p v-if="error" class="error-text">{{ error }}</p>
          <TextFeatureResultCard
            v-if="result"
            :title="mode === 'reconstruct' ? '原图还原提示词' : '可迁移风格提示词'"
            :fields="resultFields"
          />
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';
import TextFeatureResultCard from '../components/TextFeatureResultCard.vue';
import { compressImage, validateImage } from '../utils/imageCompress';

type UploadStage = 'compressing' | 'uploading' | null;

const selectedFile = ref<File | null>(null);
const replaceInput = ref<HTMLInputElement | null>(null);
const previewUrl = ref<string | null>(null);
const uploadedPath = ref<string | null>(null);
const uploadStage = ref<UploadStage>(null);
const uploadError = ref<string | null>(null);
const mode = ref<StyleExtractionMode>('reconstruct');
const running = ref(false);
const error = ref<string | null>(null);
const result = ref<Extract<StyleExtractionResult, { ok: true }> | null>(null);
let cleanupAfterRequest = false;

const resultFields = computed(() => {
  if (!result.value) return [];
  const fields = [
    { label: '风格概述', kind: 'text' as const, value: result.value.summary, items: [] },
    { label: '风格关键词', kind: 'list' as const, value: result.value.keywords.join('、'), items: result.value.keywords },
    { label: '正向提示词', kind: 'text' as const, value: result.value.positivePrompt, items: [] }
  ];
  if (result.value.negativePrompt) fields.push({ label: '反向提示词', kind: 'text', value: result.value.negativePrompt, items: [] });
  if (result.value.useCases.length) fields.push({ label: '适用场景', kind: 'list', value: result.value.useCases.join('、'), items: result.value.useCases });
  return fields;
});

watch(selectedFile, (file) => {
  if (file) void processFile(file);
});

async function processFile(file: File) {
  await clearUpload();
  uploadError.value = null;
  error.value = null;
  result.value = null;
  const validation = await validateImage(file);
  if (!validation.ok) {
    uploadError.value = validation.error;
    selectedFile.value = null;
    return;
  }
  uploadStage.value = 'compressing';
  const compressed = await compressImage(file);
  if (!compressed.ok) {
    uploadStage.value = null;
    uploadError.value = compressed.error;
    selectedFile.value = null;
    return;
  }
  uploadStage.value = 'uploading';
  const response = await window.portraitbase.uploadImage({
    bytes: compressed.bytes,
    fileName: file.name,
    mimeType: 'image/jpeg',
    width: compressed.width,
    height: compressed.height
  });
  uploadStage.value = null;
  if (!response.ok) {
    uploadError.value = response.error;
    selectedFile.value = null;
    return;
  }
  uploadedPath.value = response.path;
  previewUrl.value = URL.createObjectURL(new Blob([compressed.bytes as BlobPart], { type: 'image/jpeg' }));
}

async function clearUpload() {
  const previousPath = uploadedPath.value;
  const previousUrl = previewUrl.value;
  uploadedPath.value = null;
  previewUrl.value = null;
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  if (previousPath) await window.portraitbase.deleteUpload(previousPath);
}

function onReplace(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) selectedFile.value = file;
  input.value = '';
}

async function extract() {
  if (!uploadedPath.value || running.value) return;
  running.value = true;
  error.value = null;
  result.value = null;
  const response = await window.portraitbase.extractStyle({ imagePath: uploadedPath.value, mode: mode.value });
  running.value = false;
  if (response.ok) result.value = response;
  else error.value = response.error;
  if (cleanupAfterRequest) await clearUpload();
}

onUnmounted(() => {
  if (running.value) cleanupAfterRequest = true;
  else void clearUpload();
});
</script>

<style scoped>
.tool-page { padding: var(--content-padding-right); padding-left: var(--content-padding-left); display: flex; flex-direction: column; gap: var(--space-xl); min-height: 0; height: 100%; }
.page-header { display: flex; align-items: center; }
.tool-body { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 360px; gap: var(--space-xl); align-items: start; }
.upload-pane { display: flex; flex-direction: column; align-items: center; gap: var(--space-md); min-width: 0; }
.uploader, .upload-state, .preview-wrap { width: min(100%, 520px); }
.upload-icon { width: 24px; height: 24px; color: var(--color-accent-primary); }
.upload-desc, .mode-description { color: var(--color-text-secondary); font-size: var(--font-size-sm); }
.upload-state { aspect-ratio: 4 / 3; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-sm); border: 1px dashed var(--color-border-default); border-radius: var(--radius-lg); color: var(--color-text-secondary); background: var(--color-bg-card); }
.preview-wrap { position: relative; }
.preview-image { width: 100%; aspect-ratio: 4 / 3; object-fit: contain; display: block; border: 1px solid var(--color-border-subtle); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.replace-button { width: 100%; height: 36px; display: inline-flex; align-items: center; justify-content: center; gap: var(--space-sm); margin-top: var(--space-sm); border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-bg-card); color: var(--color-text-primary); cursor: pointer; font-size: var(--font-size-sm); }
.replace-button:hover:not(:disabled) { border-color: var(--color-accent-primary); color: var(--color-accent-light); }
.replace-button:disabled { cursor: not-allowed; opacity: .55; }
.replace-button :deep(svg) { width: 14px; height: 14px; }
.hidden-input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.form-pane { min-width: 0; }
.form-card { display: flex; flex-direction: column; gap: var(--space-md); padding: var(--space-md); border-radius: var(--radius-lg); background: var(--color-bg-panel); }
.mode-switch { display: inline-flex; align-self: flex-start; padding: var(--space-xs); gap: var(--space-xs); border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-bg-input); }
.mode-button { height: 30px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text-secondary); cursor: pointer; font-size: var(--font-size-sm); }
.mode-button.active { background: var(--color-accent-primary); color: #fff; }
.mode-description { margin: 0; line-height: var(--line-height-sm); }
.error-text { width: min(100%, 520px); margin: 0; color: var(--color-error); font-size: var(--font-size-sm); line-height: var(--line-height-sm); }
.spinner { width: 16px; height: 16px; border: 2px solid var(--color-border-default); border-top-color: var(--color-accent-primary); border-radius: var(--radius-full); animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 1080px) { .tool-body { grid-template-columns: 1fr; } }
</style>
