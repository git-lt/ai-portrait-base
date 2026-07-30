<template>
  <section class="template-page">
    <!-- 主体：左侧竖向导航 + 模板列表 + 右侧固定表单 -->
    <div class="body">
      <!-- 左：场景类型（竖向导航，全部展开） -->
      <nav class="nav-pane">
        <div class="nav-section">
          <div class="nav-section-title">场景类型</div>
          <ul class="nav-list">
            <li
              v-for="ft in featureTypes"
              :key="ft.value"
              class="nav-item"
              :class="{ active: activeFeatureType === ft.value }"
              @click="activeFeatureType = ft.value"
            >
              <span class="nav-leading">
                <UIcon :name="ft.icon" class="nav-icon" />
              </span>
              <span class="nav-label">{{ ft.label }}</span>
              <span v-if="featureTypeCount(ft.value)" class="nav-count">{{ featureTypeCount(ft.value) }}</span>
            </li>
          </ul>
        </div>
      </nav>

      <!-- 中：当前场景模板列表 -->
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

        <!-- 当前场景模板列表 -->
        <div v-else class="group">
          <div class="group-header">
            <span class="group-title">{{ activeFeatureLabel }}</span>
            <span class="group-count">
              共 {{ sceneItems.length }} 个
              <span v-if="activeCategory !== null" class="group-count-filtered">· 筛选 {{ activeItems.length }}</span>
            </span>
          </div>

          <!-- 子分类筛选 -->
          <div v-if="currentCategories.length" class="subcat-bar">
            <button
              class="subcat-chip"
              :class="{ active: activeCategory === null }"
              @click="activeCategory = null"
            >全部</button>
            <button
              v-for="cat in currentCategories"
              :key="cat"
              class="subcat-chip"
              :class="{ active: activeCategory === cat }"
              @click="activeCategory = cat"
            >{{ cat }}</button>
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
              <div class="card-meta">{{ tpl.modelId || DEFAULT_TEMPLATE_MODEL_ID }}</div>
              <div v-if="parseTemplateTags(tpl.tags).length" class="tag-list compact">
                <span v-for="tag in parseTemplateTags(tpl.tags)" :key="tag" class="tag-chip">{{ tag }}</span>
              </div>
            </article>
          </div>

          <!-- 当前场景空态 -->
          <div v-else class="state-tip empty">
            <span>该场景下还没有模板，在右侧表单添加。</span>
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
                  color="primary"
                  variant="solid"
                  size="xs"
                  :disabled="submitting"
                  @click="pickCover"
                >替换</UButton>
                <UButton
                  icon="i-lucide-trash-2"
                  color="primary"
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
              :accept="ACCEPTED_IMAGE_TYPES"
              icon="i-lucide-cloud-upload"
              label="点击、拖拽或粘贴上传封面"
              :description="`${IMAGE_FORMAT_LABEL}，3:4 最佳`"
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
              :accept="ACCEPTED_IMAGE_TYPES"
              class="hidden-upload"
              @click.stop
              @change="onCoverInputChange"
            />
            <div v-if="coverError" class="form-error">{{ coverError }}</div>
          </div>

          <!-- 分类（可自定义填写，选填） -->
          <div class="form-row">
            <label class="form-label">分类</label>
            <UInput
              v-model="form.category"
              placeholder="选填，如：职业形象、短发、情绪"
              class="w-full"
              maxlength="20"
            />
          </div>

          <div v-if="activeFeatureType === 'emoji-pack'" class="form-row">
            <label class="form-label">默认短文案</label>
            <UInput v-model="form.defaultCaption" placeholder="如：好耶" class="w-full" maxlength="20" />
          </div>

          <div class="form-row">
            <label class="form-label">排序</label>
            <UInput v-model.number="form.sortOrder" type="number" class="w-full" />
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

          <!-- 模型 ID -->
          <div class="form-row">
            <label class="form-label">模型 ID</label>
            <UInput
              v-model="form.modelId"
              placeholder="gpt-image-2"
              class="w-full"
            />
          </div>

          <!-- 标签 -->
          <div class="form-row">
            <label class="form-label">标签</label>
            <UTextarea
              v-model="form.tags"
              :rows="2"
              placeholder="可用逗号、顿号或换行分隔多个标签"
              class="w-full"
              :ui="{ base: 'resize-y' }"
            />
            <div v-if="parseTagInput(form.tags).length" class="tag-list">
              <span v-for="tag in parseTagInput(form.tags)" :key="tag" class="tag-chip">{{ tag }}</span>
            </div>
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
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { TipsIcon } from 'tdesign-icons-vue-next';
import { encodeOriginalAsPng, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';

const DEFAULT_TEMPLATE_MODEL_ID = 'gpt-image-2';

/** 人像场景下的固定子分类顺序（产品约定） */
const PORTRAIT_CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;

function parseTagInput(input: string): string[] {
  return Array.from(new Set(input.split(/[,，、\n]/).map((tag) => tag.trim()).filter(Boolean)));
}

function parseTemplateTags(tags: string | null | undefined): string[] {
  if (!tags) return [];
  try {
    const parsed = JSON.parse(tags) as unknown;
    if (Array.isArray(parsed)) return Array.from(new Set(parsed.map((tag) => String(tag).trim()).filter(Boolean)));
  } catch {
    return parseTagInput(tags);
  }
  return [];
}

/** 模板原始行（对应 templates 表） */
type TemplateRow = {
  id: string;
  category: string;
  name: string;
  params: string;
  prompt: string;
  sampleImages: string;
  coverImage: string | null;
  modelId: string;
  tags: string;
  featureType?: 'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit';
  sortOrder?: number;
  enabled: number;
  createdAt: string;
  updatedAt: string;
};

/** 展示用模板（带封面 dataUrl） */
type DisplayTemplate = TemplateRow & { coverDataUrl: string | null };

const loading = ref(true);
const loadError = ref<string | null>(null);
const templates = ref<DisplayTemplate[]>([]);
const activeFeatureType = ref<'legacy' | 'hairstyle' | 'emoji-pack' | 'avatar' | 'outfit'>('legacy');

/** 功能类型导航（全部展开，无下拉） */
const featureTypes = [
  { value: 'legacy', label: '人像', icon: 'i-lucide-user-round' },
  { value: 'hairstyle', label: '发型', icon: 'i-lucide-scissors' },
  { value: 'emoji-pack', label: '表情', icon: 'i-lucide-smile' },
  { value: 'avatar', label: '头像', icon: 'i-lucide-circle-user' },
  { value: 'outfit', label: '服装', icon: 'i-lucide-shirt' }
] as const;

/** 某功能类型下的模板数量 */
function featureTypeCount(ft: string): number {
  return templates.value.filter((t) => (t.featureType || 'legacy') === ft).length;
}

/** 当前选中场景的中文标签 */
const activeFeatureLabel = computed(
  () => featureTypes.find((ft) => ft.value === activeFeatureType.value)?.label ?? ''
);

/** 当前场景下的所有模板（按 createdAt 倒序），未按子分类筛选 */
const sceneItems = computed<DisplayTemplate[]>(() =>
  templates.value
    .filter((item) => (item.featureType || 'legacy') === activeFeatureType.value)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
);

/** 当前场景下的子分类列表：
 *  - 人像场景：7 个固定分类在前，自定义分类按中文序追加
 *  - 其他场景：按中文序去重列出 */
const currentCategories = computed<string[]>(() => {
  const present = new Set<string>();
  for (const item of sceneItems.value) {
    const cat = (item.category || '').trim();
    if (cat) present.add(cat);
  }
  if (activeFeatureType.value !== 'legacy') {
    return Array.from(present).sort((a, b) => a.localeCompare(b, 'zh'));
  }
  const fixed = PORTRAIT_CATEGORY_ORDER.slice();
  const rest = Array.from(present)
    .filter((c) => !PORTRAIT_CATEGORY_ORDER.includes(c as (typeof PORTRAIT_CATEGORY_ORDER)[number]))
    .sort((a, b) => a.localeCompare(b, 'zh'));
  return [...fixed, ...rest];
});

/** 当前选中的子分类（null = 全部） */
const activeCategory = ref<string | null>(null);

/** 最终展示的模板：按子分类筛选 */
const activeItems = computed<DisplayTemplate[]>(() =>
  activeCategory.value === null
    ? sceneItems.value
    : sceneItems.value.filter((item) => (item.category || '').trim() === activeCategory.value)
);

watch(activeFeatureType, () => {
  activeCategory.value = null;
  resetForm();
});

// 新增模式下：选中二级分类时实时带入表单（编辑模式不覆盖正在编辑的分类）
watch(activeCategory, (cat) => {
  if (editingId.value) return;
  form.value.category = cat ?? '';
});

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

const form = ref({
  name: '',
  category: '',
  prompt: '',
  modelId: DEFAULT_TEMPLATE_MODEL_ID,
  tags: '',
  defaultCaption: '',
  sortOrder: 0,
  enabled: true
});

function resetForm() {
  editingId.value = null;
  // 新增模式：带入当前选中的二级分类（若已筛选），方便连续录入同分类模板
  const presetCategory = activeCategory.value ?? '';
  form.value = { name: '', category: presetCategory, prompt: '', modelId: DEFAULT_TEMPLATE_MODEL_ID, tags: '', defaultCaption: '', sortOrder: 0, enabled: true };
  coverPreview.value = null;
  savedCoverPath.value = null;
  coverFile.value = null;
  coverError.value = null;
  formError.value = null;
}

/** 点击卡片进入编辑模式：填充表单 */
async function onEdit(tpl: DisplayTemplate) {
  editingId.value = tpl.id;
  let params: { defaultCaption?: string } = {};
  try { params = JSON.parse(tpl.params || '{}'); } catch { /* 保持空值 */ }
  form.value = {
    name: tpl.name,
    category: tpl.category || '',
    prompt: tpl.prompt,
    modelId: tpl.modelId || DEFAULT_TEMPLATE_MODEL_ID,
    tags: parseTemplateTags(tpl.tags).join('，'),
    defaultCaption: params.defaultCaption || '',
    sortOrder: tpl.sortOrder || 0,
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

function onPaste(event: ClipboardEvent) {
  if (submitting.value || isEditablePasteTarget(event.target)) return;
  const file = getImageFileFromPaste(event);
  if (!file) return;

  event.preventDefault();
  void processCoverFile(file);
}

/**
 * UFileUpload 通过 v-model 同步所选 File，这里 watch 驱动处理流程。
 * 注意：UFileUpload 的 @change emit 的是合成事件，target 不是 <input>，
 * 不能从 Event 取 files，必须从 v-model 拿。
 */
watch(coverFile, (file) => {
  if (file) void processCoverFile(file);
});

/** 封面处理核心：校验 → 预览 → 落盘（模板封面纯展示用，不压缩，保留原图画质） */
async function processCoverFile(file: File) {
  coverError.value = null;
  // 校验
  const validate = await validateImage(file);
  if (!validate.ok) {
    coverError.value = validate.error;
    coverFile.value = null;
    return;
  }

  // 不压缩：JPEG/PNG 原始字节直接落盘；WebP 主进程不收，无损转 PNG 后落盘
  let bytes: Uint8Array;
  let mimeType: string;
  if (validate.format === 'webp') {
    const encoded = await encodeOriginalAsPng(file);
    if (!encoded.ok) {
      coverError.value = encoded.error;
      coverFile.value = null;
      return;
    }
    bytes = encoded.bytes;
    mimeType = 'image/png';
  } else {
    const buf = await file.arrayBuffer();
    bytes = new Uint8Array(buf);
    mimeType = validate.format === 'png' ? 'image/png' : 'image/jpeg';
  }

  // 本地预览
  coverPreview.value = URL.createObjectURL(
    new Blob([bytes as BlobPart], { type: mimeType })
  );

  // 落盘到 templates/
  try {
    const res = await window.portraitbase.saveTemplateImage({
      bytes,
      fileName: file.name,
      mimeType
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
  if (!form.value.prompt.trim()) {
    formError.value = '请填写模板提示词';
    return;
  }
  const category = form.value.category.trim() || '未分类';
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
      params: activeFeatureType.value === 'emoji-pack' ? { defaultCaption: form.value.defaultCaption.trim() } : {},
      prompt: form.value.prompt.trim(),
      sampleImages: [savedCoverPath.value],
      coverImage: savedCoverPath.value,
      modelId: form.value.modelId.trim() || DEFAULT_TEMPLATE_MODEL_ID,
      tags: parseTagInput(form.value.tags),
      featureType: activeFeatureType.value,
      sortOrder: Number(form.value.sortOrder) || 0,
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

onMounted(() => {
  document.addEventListener('paste', onPaste);
  void loadTemplates();
});

onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
});
</script>

<style scoped>
.template-page {
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* 主体：左导航 + 中列表 + 右表单 */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr) 310px;
  gap: var(--space-xl);
  align-items: start;
}

/* 左侧竖向导航 */
.nav-pane {
  position: sticky;
  top: 0;
  max-height: 100%;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
  min-width: 0;
}

.nav-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.nav-section-title {
  padding: 0 var(--space-sm);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-hint);
  text-transform: uppercase;
  letter-spacing: 0.04em;
}

.nav-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: 7px var(--space-sm);
  border-radius: var(--radius-md);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
  user-select: none;
}

.nav-item:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.nav-item.active {
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
}

.nav-leading {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  flex: none;
}

.nav-icon {
  width: 16px;
  height: 16px;
}

.nav-label {
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.nav-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  flex: none;
}

.nav-item.active .nav-count {
  color: var(--color-accent-light);
  opacity: 0.8;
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

@media (max-width: 1280px) {
  .body {
    grid-template-columns: 110px minmax(0, 1fr) 310px;
  }
}

@media (max-width: 1080px) {
  .body {
    grid-template-columns: 1fr;
  }
  .nav-pane {
    position: static;
    max-height: none;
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

.group-count-filtered {
  color: var(--color-accent-light);
}

/* 子分类筛选条 */
.subcat-bar {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
  margin-bottom: var(--space-md);
}

.subcat-chip {
  padding: 4px var(--space-md);
  border-radius: var(--radius-full, 999px);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
  white-space: nowrap;
  cursor: pointer;
  transition: border-color 0.15s ease, color 0.15s ease, background 0.15s ease;
}

.subcat-chip:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-text-primary);
}

.subcat-chip.active {
  border-color: var(--color-accent-primary);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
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

.card-meta {
  margin-top: calc(var(--space-xs) * -1);
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
}

.tag-list.compact {
  margin-top: calc(var(--space-xs) * -1);
}

.tag-chip {
  max-width: 100%;
  padding: 2px var(--space-sm);
  border-radius: var(--radius-sm);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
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
