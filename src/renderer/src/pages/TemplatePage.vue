<template>
  <section class="template-page">
    <!-- 顶栏：分类 Tab -->
    <header class="page-header">
      <UTabs
        v-if="!loading && !loadError"
        v-model="activeCategory"
        :items="categoryTabs"
        :content="false"
        size="sm"
        variant="pill"
        class="category-tabs"
      />
    </header>

    <!-- 主体：左侧模板列表 + 右侧固定表单 -->
    <div class="body">
      <!-- 左：当前分类模板列表 -->
      <div class="list-pane">
        <!-- 加载中 -->
        <div v-if="loading" class="state-tip">
          <span class="spinner" />
          <span>正在加载模板…</span>
        </div>

        <!-- 加载失败 -->
        <div v-else-if="loadError" class="state-tip error">
          <TipsIcon class="badge-icon" />
          <span>{{ loadError }}</span>
          <button class="retry-btn" @click="loadTemplates">重试</button>
        </div>

        <!-- 当前分类模板列表 -->
        <div v-else class="group">
          <div class="group-header">
            <span class="group-title">{{ activeCategory }}</span>
            <span class="group-count">共 {{ activeItems.length }} 个</span>
          </div>

          <div v-if="activeItems.length" class="grid">
            <article
              v-for="tpl in activeItems"
              :key="tpl.id"
              class="card"
              :class="{ active: editingId === tpl.id }"
              :title="tpl.name"
              @click="onEdit(tpl)"
            >
              <div class="cover">
                <img
                  v-if="tpl.coverDataUrl"
                  :src="tpl.coverDataUrl"
                  :alt="tpl.name"
                  class="cover-img"
                />
                <div v-else class="cover-placeholder">
                  <UIcon name="i-lucide-image" class="cover-icon" />
                </div>

                <div v-if="!tpl.enabled" class="disabled-mask">已停用</div>

                <!-- 悬浮操作 -->
                <div class="cover-actions">
                  <button class="icon-btn" title="删除" @click.stop="onDelete(tpl)">
                    <UIcon name="i-lucide-trash-2" />
                  </button>
                </div>
              </div>

              <!-- 标题：单行省略 -->
              <div class="card-title">{{ tpl.name }}</div>
            </article>
          </div>

          <!-- 当前分类空态 -->
          <div v-else class="state-tip empty">
            <span>该分类下还没有模板，在右侧表单添加。</span>
          </div>
        </div>
      </div>

      <!-- 右：新增/编辑模板表单（固定显示） -->
      <aside class="form-pane">
        <div class="form">
          <!-- 模式指示：新增 / 编辑 -->
          <div class="form-mode">
            <span class="form-mode-label">{{ editingId ? '编辑模板' : '新增模板' }}</span>
            <button v-if="editingId" class="exit-edit" title="退出编辑" @click="resetForm">
              <UIcon name="i-lucide-x" />
            </button>
          </div>

          <!-- 封面上传 -->
          <div class="form-row">
            <!-- 已有封面预览：展示图片 + 替换/移除按钮 -->
            <div v-if="coverPreview" class="cover-preview-wrap">
              <img :src="coverPreview" class="cover-preview" alt="封面预览" />
              <div class="cover-preview-actions">
                <UButton
                  icon="i-lucide-refresh-cw"
                  color="neutral"
                  variant="solid"
                  size="xs"
                  :disabled="submitting"
                  @click="pickCover"
                >替换</UButton>
                <UButton
                  icon="i-lucide-trash-2"
                  color="neutral"
                  variant="solid"
                  size="xs"
                  :disabled="submitting"
                  @click="clearCover"
                >移除</UButton>
              </div>
            </div>

            <!-- 无封面：上传区 -->
            <UFileUpload
              v-else
              v-model="coverFile"
              accept="image/jpeg,image/png"
              icon="i-lucide-cloud-upload"
              label="点击或拖拽上传封面"
              description="JPG / PNG，3:4 最佳"
              variant="area"
              :multiple="false"
              :preview="false"
              class="cover-uploader"
              :ui="{
                root: 'w-full aspect-[3/4] rounded-[var(--radius-md)] overflow-hidden',
                base: 'h-full w-full !border-dashed !border-[var(--upload-border)] !bg-[image:var(--upload-gradient)] !rounded-[var(--radius-md)]'
              }"
            />

            <!-- 隐藏的替换用 input（有封面时点「替换」触发） -->
            <input
              ref="coverInputRef"
              type="file"
              accept="image/jpeg,image/png"
              class="hidden-upload"
              @click.stop
              @change="onCoverInputChange"
            />
            <div v-if="coverError" class="form-error">{{ coverError }}</div>
          </div>

          <!-- 分类（固定：新增取当前 Tab，编辑取模板原分类） -->
          <div class="form-row">
            <div class="form-category-fixed">{{ formCategory }}</div>
          </div>

          <!-- 名称 -->
          <div class="form-row">
            <label class="form-label">模板名称</label>
            <UInput
              v-model="form.name"
              placeholder="如：商务蓝底正装"
              class="w-full"
              maxlength="30"
            />
          </div>

          <!-- 提示词 -->
          <div class="form-row">
            <label class="form-label">提示词</label>
            <UTextarea
              v-model="form.prompt"
              :rows="4"
              placeholder="描述该模板的生成风格，如「专业商务形象，深色西装，浅蓝背景，光线柔和」"
              class="w-full"
              :ui="{ base: 'resize-y' }"
            />
          </div>

          <!-- 启用 -->
          <div class="form-row inline">
            <label class="form-label">启用</label>
            <USwitch v-model="form.enabled" />
          </div>

          <div v-if="formError" class="form-error">{{ formError }}</div>

          <div class="form-actions">
            <UButton color="neutral" variant="ghost" :disabled="submitting" @click="resetForm">
              {{ editingId ? '取消' : '清空' }}
            </UButton>
            <UButton color="primary" :loading="submitting" @click="onSubmit">
              {{ editingId ? '保存修改' : '保存模板' }}
            </UButton>
          </div>
        </div>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { TipsIcon } from 'tdesign-icons-vue-next';
import { compressImage, validateImage } from '../utils/imageCompress';

/** 固定分类顺序（产品约定） */
const CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;

const categoryOptions = CATEGORY_ORDER.map((c) => ({ label: c, value: c }));
void categoryOptions; // 预留：后续若恢复分类选择可复用

/** 模板原始行（对应 templates 表） */
type TemplateRow = {
  id: string;
  category: string;
  name: string;
  params: string;
  prompt: string;
  sampleImages: string;
  coverImage: string | null;
  enabled: number;
  createdAt: string;
  updatedAt: string;
};

/** 展示用模板（带封面 dataUrl） */
type DisplayTemplate = TemplateRow & { coverDataUrl: string | null };

const loading = ref(true);
const loadError = ref<string | null>(null);
const templates = ref<DisplayTemplate[]>([]);

/** 按分类分桶（每个桶内按 createdAt 倒序），含固定分类与自定义分类 */
const buckets = computed<Map<string, DisplayTemplate[]>>(() => {
  const map = new Map<string, DisplayTemplate[]>();
  for (const tpl of templates.value) {
    const key = tpl.category || '未分类';
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(tpl);
  }
  for (const items of map.values()) {
    items.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }
  return map;
});

/** Tab 列表：固定分类在前，自定义分类按中文序追加 */
const categoryTabs = computed(() => {
  const fixed = CATEGORY_ORDER.map((c) => ({ label: c, value: c }));
  const rest = Array.from(buckets.value.keys())
    .filter((c) => !CATEGORY_ORDER.includes(c as (typeof CATEGORY_ORDER)[number]))
    .sort((a, b) => a.localeCompare(b, 'zh'))
    .map((c) => ({ label: c, value: c }));
  return [...fixed, ...rest];
});

/** 当前选中分类（默认第一个固定分类） */
const activeCategory = ref<string>(CATEGORY_ORDER[0]);

/** 当前分类下的模板 */
const activeItems = computed<DisplayTemplate[]>(
  () => buckets.value.get(activeCategory.value) ?? []
);

async function loadTemplates() {
  loading.value = true;
  loadError.value = null;
  try {
    const config = (await window.portraitbase.listConfig()) as { templates?: TemplateRow[] };
    const rows = config.templates ?? [];

    // 解析封面路径：coverImage 优先，其次 sampleImages 第一张
    const withCovers = rows.map((row) => {
      let coverPath: string | null = row.coverImage;
      if (!coverPath) {
        try {
          const samples = JSON.parse(row.sampleImages || '[]') as unknown[];
          if (Array.isArray(samples) && samples.length && typeof samples[0] === 'string') {
            coverPath = samples[0];
          }
        } catch {
          coverPath = null;
        }
      }
      return { ...row, coverDataUrl: null, _coverPath: coverPath };
    }) as (DisplayTemplate & { _coverPath: string | null })[];

    templates.value = withCovers;

    await Promise.all(
      withCovers
        .filter((t) => t._coverPath)
        .map(async (t) => {
          try {
            const res = await window.portraitbase.readFileData(t._coverPath!);
            if (res.ok) t.coverDataUrl = res.dataUrl;
          } catch {
            /* 单张失败不影响整体 */
          }
        })
    );
  } catch (err) {
    loadError.value = err instanceof Error ? err.message : '加载模板失败';
  } finally {
    loading.value = false;
  }
}

/* ---------- 新增/编辑模板（固定表单）---------- */
const submitting = ref(false);
const formError = ref<string | null>(null);
const coverInputRef = ref<HTMLInputElement | null>(null);
const coverPreview = ref<string | null>(null);
const coverError = ref<string | null>(null);
// UFileUpload 的 v-model（File | null）
const coverFile = ref<File | null>(null);
// 已上传到主进程的封面路径（落盘到 templates/）
const savedCoverPath = ref<string | null>(null);
// 编辑模式：当前正在编辑的模板 id；null = 新增模式
const editingId = ref<string | null>(null);
// 编辑模式：模板原分类（用于分类只读显示与保存）；null = 新增
const editingCategory = ref<string | null>(null);

/** 表单分类显示：编辑时用模板原分类，否则用当前 Tab */
const formCategory = computed(() => editingCategory.value ?? activeCategory.value);

const form = ref({
  name: '',
  prompt: '',
  enabled: true
});

function resetForm() {
  editingId.value = null;
  editingCategory.value = null;
  form.value = { name: '', prompt: '', enabled: true };
  coverPreview.value = null;
  savedCoverPath.value = null;
  coverFile.value = null;
  coverError.value = null;
  formError.value = null;
}

/** 点击卡片进入编辑模式：填充表单 */
async function onEdit(tpl: DisplayTemplate) {
  editingId.value = tpl.id;
  editingCategory.value = tpl.category || activeCategory.value;
  form.value = {
    name: tpl.name,
    prompt: tpl.prompt,
    enabled: tpl.enabled !== 0
  };
  coverPreview.value = tpl.coverDataUrl;
  coverFile.value = null;
  // 编辑时复用已有封面路径（用户未重新上传则保持原封面）
  savedCoverPath.value = tpl.coverImage || (JSON.parse(tpl.sampleImages || '[]')[0] ?? null);
  coverError.value = null;
  formError.value = null;
}

/** 替换封面：有封面时通过隐藏原生 input 触发选择 */
function pickCover() {
  coverInputRef.value?.click();
}

/** 移除封面 */
function clearCover() {
  coverPreview.value = null;
  savedCoverPath.value = null;
  coverFile.value = null;
  coverError.value = null;
}

/** 隐藏原生 input（替换按钮）的 change：取到 File 后交给统一处理 */
function onCoverInputChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (input) input.value = '';
  if (file) void processCoverFile(file);
}

/**
 * UFileUpload 通过 v-model 同步所选 File，这里 watch 驱动处理流程。
 * 注意：UFileUpload 的 @change emit 的是合成事件，target 不是 <input>，
 * 不能从 Event 取 files，必须从 v-model 拿。
 */
watch(coverFile, (file) => {
  if (file) void processCoverFile(file);
});

/** 封面处理核心：校验 → 压缩 → 预览 → 落盘 */
async function processCoverFile(file: File) {
  coverError.value = null;
  // 校验
  const validate = await validateImage(file);
  if (!validate.ok) {
    coverError.value = validate.error;
    coverFile.value = null;
    return;
  }
  // 压缩
  let compressed;
  try {
    compressed = await compressImage(file);
  } catch {
    coverError.value = '图片处理失败，请重试';
    coverFile.value = null;
    return;
  }
  if (!compressed.ok) {
    coverError.value = compressed.error;
    coverFile.value = null;
    return;
  }

  // 本地预览
  coverPreview.value = URL.createObjectURL(
    new Blob([compressed.bytes as BlobPart], { type: 'image/jpeg' })
  );

  // 落盘到 templates/
  try {
    const res = await window.portraitbase.saveTemplateImage({
      bytes: compressed.bytes,
      fileName: file.name,
      mimeType: 'image/jpeg'
    });
    if (!res.ok) {
      coverError.value = res.error;
      coverPreview.value = null;
      coverFile.value = null;
      return;
    }
    savedCoverPath.value = res.path;
  } catch (err) {
    coverError.value = err instanceof Error ? err.message : '封面保存失败';
    coverPreview.value = null;
    coverFile.value = null;
  }
}

async function onSubmit() {
  formError.value = null;
  if (!form.value.name.trim()) {
    formError.value = '请填写模板名称';
    return;
  }
  const category = formCategory.value;
  if (!category) {
    formError.value = '请选择分类';
    return;
  }
  if (!savedCoverPath.value) {
    formError.value = '请上传封面图';
    return;
  }

  submitting.value = true;
  try {
    const isEdit = Boolean(editingId.value);
    const id = editingId.value || `tpl_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = new Date().toISOString();
    // 编辑时保留原 createdAt（save-template 用 ON CONFLICT 更新）
    const original = isEdit ? templates.value.find((t) => t.id === editingId.value) : null;
    const payload = {
      id,
      category,
      name: form.value.name.trim(),
      params: {},
      prompt: form.value.prompt.trim(),
      sampleImages: JSON.stringify([savedCoverPath.value]),
      coverImage: savedCoverPath.value,
      enabled: form.value.enabled ? 1 : 0,
      createdAt: original?.createdAt || now
    };
    const res = await window.portraitbase.saveTemplate(payload);
    if (!res?.ok) {
      formError.value = '保存失败';
      return;
    }
    resetForm();
    await loadTemplates();
  } catch (err) {
    formError.value = err instanceof Error ? err.message : '保存失败';
  } finally {
    submitting.value = false;
  }
}

async function onDelete(tpl: DisplayTemplate) {
  if (!confirm(`确定删除模板「${tpl.name}」吗？`)) return;
  try {
    await window.portraitbase.deleteTemplate(tpl.id);
    // 若正在编辑被删除的模板，清空表单回到新增模式
    if (editingId.value === tpl.id) resetForm();
    await loadTemplates();
  } catch (err) {
    alert(err instanceof Error ? err.message : '删除失败');
  }
}

onMounted(loadTemplates);
</script>

<style scoped>
.template-page {
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
  min-height: 0;
}

.page-header {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

.category-tabs {
  flex: 1;
  min-width: 0;
}

/* 让 tab list 横向滚动，不挤压 */
.category-tabs :deep(ul[role="tablist"]) {
  overflow-x: auto;
  scrollbar-width: thin;
}

/* 主体：左列表 + 右表单 */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 310px;
  gap: var(--space-xl);
  align-items: start;
}

.list-pane {
  min-width: 0;
  min-height: 0;
  overflow: auto;
}

.form-pane {
  position: sticky;
  top: 0;
  max-height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

@media (max-width: 1080px) {
  .body {
    grid-template-columns: 1fr;
  }
  .form-pane {
    position: static;
    max-height: none;
  }
}

/* 状态提示 */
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
}

.retry-btn {
  margin-left: var(--space-sm);
  padding: 4px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-accent-primary);
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.retry-btn:hover {
  opacity: 0.85;
}

/* 分类分组 */
.group-header {
  display: flex;
  align-items: baseline;
  gap: var(--space-sm);
  margin-bottom: var(--space-md);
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

/* 网格 */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
  gap: var(--space-lg);
}

/* 卡片 */
.card {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  cursor: pointer;
}

.card.active .cover {
  box-shadow: 0 0 0 2px var(--color-accent-primary), 0 0 18px rgba(147, 51, 234, 0.35);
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

.cover-icon {
  width: 28px;
  height: 28px;
}

.disabled-mask {
  position: absolute;
  inset: 0;
  background: rgba(5, 0, 16, 0.55);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--font-size-sm);
}

.cover-actions {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  gap: 6px;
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
  background: rgba(5, 0, 16, 0.6);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease;
}

.icon-btn:hover {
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

.badge-icon {
  width: 16px;
  height: 16px;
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

/* ---------- 表单 ---------- */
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

.form-row.inline {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.form-label {
  font-size: var(--font-size-sm);
  color: var(--color-text-label);
  font-weight: var(--font-weight-medium);
}

.form-error {
  font-size: var(--font-size-xs);
  color: var(--color-error);
}

.form-category-fixed {
  height: 36px;
  padding: 0 12px;
  display: flex;
  align-items: center;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.form-mode {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: calc(var(--space-md) * -1);
}

.form-mode-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.exit-edit {
  width: 22px;
  height: 22px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-hint);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.exit-edit:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.exit-edit :deep(svg) {
  width: 14px;
  height: 14px;
}

.form-textarea {
  width: 100%;
  min-height: 84px;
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

.form-textarea:focus {
  outline: none;
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border);
}

.form-textarea::placeholder {
  color: var(--color-text-placeholder);
}

/* 封面上传 */
.cover-preview-wrap {
  position: relative;
  width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-md);
  overflow: hidden;
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

.cover-preview {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.cover-preview-actions {
  position: absolute;
  bottom: var(--space-sm);
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: var(--space-sm);
}

.hidden-upload {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  border: 0;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  opacity: 0;
  pointer-events: none;
}

.btn-icon {
  width: 14px;
  height: 14px;
  flex: none;
}

.form-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--space-sm);
  margin-top: var(--space-sm);
}
</style>
