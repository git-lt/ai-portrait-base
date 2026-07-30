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
          :accept="ACCEPTED_IMAGE_TYPES"
          label="拖拽、粘贴或点击上传图片"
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
          <template #description><span class="upload-desc">支持 {{ IMAGE_FORMAT_LABEL }} 格式，大小不超过 10MB</span></template>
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
          <input ref="replaceInput" type="file" :accept="ACCEPTED_IMAGE_TYPES" class="hidden-input" @change="onReplace" />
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
            :title="mode === 'reconstruct' ? '原图风格描述' : '可迁移风格描述'"
            :fields="resultFields"
          />
          <UButton v-if="result" block color="primary" variant="soft" icon="i-lucide-book-plus" @click="openAddTemplateModal">
            添加到模板
          </UButton>
        </div>
      </aside>
    </div>

    <UModal v-model:open="addTemplateModalOpen" title="添加到模板库" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <form class="template-form" @submit.prevent="onSubmitTemplateFromStyle">
          <div v-if="previewUrl && result" class="template-source-card">
            <img :src="previewUrl" alt="模板参考图" />
            <div class="template-source-info">
              <span class="template-source-label">提取提示词</span>
              <p>{{ result.styleDescription }}</p>
              <span class="template-source-model">模型：{{ result.modelId || DEFAULT_TEMPLATE_MODEL_ID }}</span>
            </div>
          </div>

          <div class="field">
            <label class="field-label">一级分类 <span class="required-mark">*</span></label>
            <USelect
              v-model="addTemplateForm.featureType"
              color="neutral"
              :items="templateFeatureTypeItems"
              placeholder="先选择一级分类"
              class="w-full"
            />
            <p v-if="addTemplateErrors.featureType" class="field-error">{{ addTemplateErrors.featureType }}</p>
          </div>

          <div class="field">
            <label class="field-label">二级分类 <span class="required-mark">*</span></label>
            <USelect
              v-model="addTemplateForm.category"
              color="neutral"
              :items="templateCategoryItems"
              :disabled="!addTemplateForm.featureType"
              :placeholder="addTemplateForm.featureType ? '选择二级分类' : '请先选择一级分类'"
              class="w-full"
            />
            <p v-if="addTemplateErrors.category" class="field-error">{{ addTemplateErrors.category }}</p>
          </div>

          <div class="field">
            <label class="field-label">图片名称 <span class="required-mark">*</span></label>
            <UInput
              v-model="addTemplateForm.name"
              color="neutral"
              placeholder="输入模板图片名称"
              class="w-full"
            />
            <p v-if="addTemplateErrors.name" class="field-error">{{ addTemplateErrors.name }}</p>
          </div>

          <div class="field">
            <label class="field-label">模型 ID <span class="required-mark">*</span></label>
            <UInput
              v-model="addTemplateForm.modelId"
              color="neutral"
              placeholder="gpt-image-2"
              class="w-full"
            />
            <p v-if="addTemplateErrors.modelId" class="field-error">{{ addTemplateErrors.modelId }}</p>
          </div>

          <div class="field">
            <label class="field-label">标签</label>
            <UTextarea
              v-model="addTemplateForm.tags"
              color="neutral"
              :rows="2"
              placeholder="可用逗号、顿号或换行分隔多个标签"
              class="w-full"
              :ui="{ base: 'resize-y' }"
            />
            <div v-if="parseTemplateTagInput(addTemplateForm.tags).length" class="template-tag-list">
              <span v-for="tag in parseTemplateTagInput(addTemplateForm.tags)" :key="tag" class="template-tag-chip">{{ tag }}</span>
            </div>
          </div>

          <p v-if="addTemplateError" class="form-error">{{ addTemplateError }}</p>
        </form>
      </template>

      <template #footer>
        <div class="modal-footer">
          <UButton color="neutral" variant="ghost" :disabled="addTemplateSubmitting" @click="addTemplateModalOpen = false">取消</UButton>
          <UButton color="primary" :loading="addTemplateSubmitting" @click="onSubmitTemplateFromStyle">确认添加</UButton>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { useToast } from '@nuxt/ui/composables';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';
import TextFeatureResultCard from '../components/TextFeatureResultCard.vue';
import { compressImage, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';

type UploadStage = 'compressing' | 'uploading' | null;

const TEMPLATE_CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;
const DEFAULT_TEMPLATE_MODEL_ID = 'gpt-image-2';

const TEMPLATE_FEATURE_TYPE_ITEMS = [
  { label: '基础模板', value: 'legacy' },
  { label: '发型设计', value: 'hairstyle' },
  { label: '表情包', value: 'emoji-pack' },
  { label: '头像', value: 'avatar' },
  { label: '换装', value: 'outfit' }
] as const;

type TemplateFeatureType = (typeof TEMPLATE_FEATURE_TYPE_ITEMS)[number]['value'];
type TemplateCategory = (typeof TEMPLATE_CATEGORY_ORDER)[number] | (string & {});
type TemplateCategoryItem = { label: string; value: TemplateCategory };
type TemplateRow = { category?: string; featureType?: TemplateFeatureType };

const selectedFile = ref<File | null>(null);
const replaceInput = ref<HTMLInputElement | null>(null);
const previewUrl = ref<string | null>(null);
const uploadedPath = ref<string | null>(null);
const uploadStage = ref<UploadStage>(null);
const uploadError = ref<string | null>(null);
const mode = ref<StyleExtractionMode>('transfer');
const running = ref(false);
const error = ref<string | null>(null);
const result = ref<Extract<StyleExtractionResult, { ok: true }> | null>(null);
const templateFeatureTypeItems = TEMPLATE_FEATURE_TYPE_ITEMS;
const templateRows = ref<TemplateRow[]>([]);
const addTemplateModalOpen = ref(false);
const addTemplateSubmitting = ref(false);
const addTemplateError = ref<string | null>(null);
const toast = useToast();
const addTemplateForm = reactive({
  featureType: '' as TemplateFeatureType | '',
  category: '' as TemplateCategory | '',
  name: '',
  modelId: DEFAULT_TEMPLATE_MODEL_ID,
  tags: ''
});
const addTemplateErrors = reactive({
  featureType: '',
  category: '',
  name: '',
  modelId: ''
});

const templateCategoryItems = computed<TemplateCategoryItem[]>(() => {
  const featureType = addTemplateForm.featureType;
  if (!featureType) return [];
  const existingCategories = templateRows.value
    .filter((item) => (item.featureType || 'legacy') === featureType)
    .map((item) => item.category?.trim())
    .filter((category): category is string => Boolean(category));
  const categories = featureType === 'legacy'
    ? Array.from(new Set([...TEMPLATE_CATEGORY_ORDER, ...existingCategories]))
    : Array.from(new Set(existingCategories));
  return categories.map((category) => ({ label: category, value: category }));
});
let cleanupAfterRequest = false;

const resultFields = computed(() => {
  if (!result.value) return [];
  return [
    { label: '风格名称', kind: 'text' as const, value: result.value.styleName, items: [] },
    { label: '风格描述', kind: 'text' as const, value: result.value.styleDescription, items: [] },
    { label: '适用场景', kind: 'list' as const, value: result.value.useCases.join('、'), items: result.value.useCases }
  ];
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
  const compressed = await compressImage(file, 1024);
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

function onPaste(event: ClipboardEvent) {
  if (running.value || uploadStage.value || isEditablePasteTarget(event.target)) return;
  const file = getImageFileFromPaste(event);
  if (!file) return;

  event.preventDefault();
  selectedFile.value = file;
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

function parseTemplateTagInput(input: string): string[] {
  return Array.from(new Set(input.split(/[,，、\n]/).map((tag) => tag.trim()).filter(Boolean)));
}

function resetAddTemplateForm() {
  addTemplateForm.featureType = '';
  addTemplateForm.category = '';
  addTemplateForm.name = '';
  addTemplateForm.modelId = DEFAULT_TEMPLATE_MODEL_ID;
  addTemplateForm.tags = '';
  addTemplateErrors.featureType = '';
  addTemplateErrors.category = '';
  addTemplateErrors.name = '';
  addTemplateErrors.modelId = '';
  addTemplateError.value = null;
}

watch(addTemplateModalOpen, (open) => {
  if (!open && !addTemplateSubmitting.value) resetAddTemplateForm();
});

watch(() => addTemplateForm.featureType, () => {
  addTemplateForm.category = '';
  addTemplateErrors.category = '';
});

async function loadTemplateCategoryItems() {
  try {
    const config = await window.portraitbase.listConfig();
    templateRows.value = Array.isArray(config.templates) ? config.templates as TemplateRow[] : [];
  } catch (err) {
    console.error('[StyleExtractionPage] 加载模板分类失败：', err);
  }
}

function sanitizeTemplateFileName(name: string) {
  const normalized = name.trim().replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, '_');
  return normalized || 'template';
}

async function dataUrlToImageBytes(dataUrl: string) {
  const res = await fetch(dataUrl);
  if (!res.ok) throw new Error('图片数据读取失败');
  const blob = await res.blob();
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const mimeType = blob.type || dataUrl.match(/^data:([^;]+);/)?.[1] || 'image/png';
  return { bytes, mimeType };
}

async function openAddTemplateModal() {
  if (!result.value || !previewUrl.value) return;
  resetAddTemplateForm();
  addTemplateForm.name = result.value.styleName;
  addTemplateForm.tags = result.value.useCases.join('，');
  await loadTemplateCategoryItems();
  addTemplateModalOpen.value = true;
}

function validateAddTemplateForm() {
  addTemplateErrors.featureType = addTemplateForm.featureType ? '' : '请选择一级分类';
  addTemplateErrors.category = addTemplateForm.category ? '' : '请选择二级分类';
  addTemplateErrors.name = addTemplateForm.name.trim() ? '' : '请输入图片名称';
  addTemplateErrors.modelId = addTemplateForm.modelId.trim() ? '' : '请输入模型 ID';
  return !addTemplateErrors.featureType && !addTemplateErrors.category && !addTemplateErrors.name && !addTemplateErrors.modelId;
}

async function onSubmitTemplateFromStyle() {
  if (addTemplateSubmitting.value) return;
  addTemplateError.value = null;
  if (!result.value || !previewUrl.value) {
    addTemplateError.value = '缺少可添加的风格结果';
    return;
  }
  if (!validateAddTemplateForm()) return;

  addTemplateSubmitting.value = true;
  try {
    const source = result.value;
    const name = addTemplateForm.name.trim();
    const { bytes, mimeType } = await dataUrlToImageBytes(previewUrl.value);
    const ext = mimeType.includes('jpeg') || mimeType.includes('jpg') ? '.jpg' : '.png';
    const imageRes = await window.portraitbase.saveTemplateImage({
      bytes,
      fileName: `${sanitizeTemplateFileName(name)}${ext}`,
      mimeType
    });
    if (!imageRes.ok) {
      addTemplateError.value = imageRes.error || '图片保存失败';
      return;
    }

    const now = new Date().toISOString();
    const templateRes = await window.portraitbase.saveTemplate({
      id: `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      featureType: addTemplateForm.featureType as TemplateFeatureType,
      category: addTemplateForm.category,
      name,
      params: {},
      prompt: source.styleDescription,
      sampleImages: [imageRes.path],
      coverImage: imageRes.path,
      modelId: addTemplateForm.modelId.trim(),
      tags: parseTemplateTagInput(addTemplateForm.tags),
      enabled: 1,
      createdAt: now
    });
    if (!templateRes.ok) {
      addTemplateError.value = '模板保存失败';
      return;
    }

    addTemplateModalOpen.value = false;
    resetAddTemplateForm();
    toast.add({
      title: '已添加到模板库',
      description: `「${name}」已保存，可在模板管理中查看`,
      icon: 'i-lucide-circle-check',
      color: 'success'
    });
  } catch (err) {
    console.error('[StyleExtractionPage] 添加到模板库失败：', err);
    addTemplateError.value = err instanceof Error ? err.message : '添加失败，请重试';
  } finally {
    addTemplateSubmitting.value = false;
  }
}

onMounted(() => {
  document.addEventListener('paste', onPaste);
  void loadTemplateCategoryItems();
});

onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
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
.template-form { display: flex; flex-direction: column; gap: var(--space-md); }
.template-source-card { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: var(--space-md); padding: var(--space-md); border: 1px solid var(--color-border-default); border-radius: var(--radius-lg); background: var(--color-bg-card); }
.template-source-card img { width: 96px; height: 96px; object-fit: cover; border-radius: var(--radius-md); background: var(--color-bg-input); }
.template-source-info { min-width: 0; display: flex; flex-direction: column; gap: var(--space-xs); }
.template-source-label, .template-source-model { color: var(--color-text-tertiary); font-size: var(--font-size-xs); line-height: var(--line-height-xs); }
.template-source-info p { max-height: 72px; margin: 0; overflow: auto; color: var(--color-text-primary); font-size: var(--font-size-sm); line-height: var(--line-height-sm); }
.field { display: flex; flex-direction: column; gap: var(--space-xs); }
.field-label { color: var(--color-text-secondary); font-size: var(--font-size-sm); font-weight: var(--font-weight-medium); }
.required-mark, .field-error, .form-error { color: var(--color-error); }
.field-error, .form-error { margin: 0; font-size: var(--font-size-xs); line-height: var(--line-height-xs); }
.template-tag-list { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
.template-tag-chip { max-width: 100%; padding: 2px var(--space-sm); border-radius: var(--radius-sm); background: var(--color-accent-bg); color: var(--color-accent-light); font-size: var(--font-size-xs); line-height: var(--line-height-xs); }
.modal-footer { width: 100%; display: flex; justify-content: flex-end; gap: var(--space-sm); }
.mode-switch { display: inline-flex; align-self: flex-start; padding: var(--space-xs); gap: var(--space-xs); border: 1px solid var(--color-border-default); border-radius: var(--radius-md); background: var(--color-bg-input); }
.mode-button { height: 30px; padding: 0 var(--space-md); border: 0; border-radius: var(--radius-sm); background: transparent; color: var(--color-text-secondary); cursor: pointer; font-size: var(--font-size-sm); }
.mode-button.active { background: var(--color-accent-primary); color: #fff; }
.mode-description { margin: 0; line-height: var(--line-height-sm); }
.error-text { width: min(100%, 520px); margin: 0; color: var(--color-error); font-size: var(--font-size-sm); line-height: var(--line-height-sm); }
.spinner { width: 16px; height: 16px; border: 2px solid var(--color-border-default); border-top-color: var(--color-accent-primary); border-radius: var(--radius-full); animation: spin .7s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (max-width: 1080px) { .tool-body { grid-template-columns: 1fr; } }
</style>
