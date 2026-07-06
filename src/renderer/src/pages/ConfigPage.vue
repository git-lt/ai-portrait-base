<template>
  <section class="workshop-page">
    <!-- 顶部：两个 Tab -->
    <header class="page-header">
      <UTabs
        v-model="activeTab"
        :items="tabItems"
        :content="false"
        size="sm"
        variant="pill"
        class="mode-tabs"
      />
    </header>

    <!-- ============ Tab 1：按模板生成 ============ -->
    <div v-show="activeTab === 'template'" class="body">
      <!-- 左：分类筛选 + 模板列表 -->
      <div class="list-pane">
        <UTabs
          v-if="!loading && !loadError"
          v-model="activeCategory"
          :items="categoryTabs"
          :content="false"
          size="sm"
          variant="link"
          class="category-tabs"
        />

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

        <!-- 模板列表 -->
        <div v-else class="group">
          <div v-if="activeItems.length" class="grid">
            <article
              v-for="tpl in activeItems"
              :key="tpl.id"
              class="card"
              :class="{ active: selectedTplId === tpl.id }"
              :title="tpl.name"
              @click="selectTemplate(tpl)"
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
              </div>
              <div class="card-title">{{ tpl.name }}</div>
            </article>
          </div>

          <div v-else class="state-tip empty">
            <span>该分类下还没有模板。</span>
          </div>
        </div>
      </div>

      <!-- 右：生成表单 -->
      <aside class="form-pane">
        <div class="form-card">
          <div v-if="selectedTplName" class="selected-tpl">
            <span class="selected-label">已选模板：</span>
            <span class="selected-name">{{ selectedTplName }}</span>
            <button class="exit-select" title="取消选择" @click="clearSelectedTemplate">
              <UIcon name="i-lucide-x" />
            </button>
          </div>

            <WorkshopGenerateForm
              v-model:prompt="tplPrompt"
              v-model:aspect="tplAspect"
              v-model:resolution="tplResolution"
              v-model:selected-input-path="selectedBasePath"
              :input-preview-url="basePhotoUrl"
              :input-items="basePhotoItems"
              input-label="底片"
              :input-missing-hint="baseMissingHint"
              :task-state="tplTaskState"
              :results="tplResults"
              :error="tplError"
              :can-generate="!!selectedBasePath"
            empty-hint="选择模板后点击「生成」，结果会显示在这里"
            @generate="runTemplateTask"
            @reveal="revealTemplateLast"
            @preview="onPreviewResult"
            @delete="onDeleteTemplateResult"
          />
        </div>
      </aside>
    </div>

    <!-- ============ Tab 2：按参考图生成 ============ -->
    <div v-show="activeTab === 'reference'" class="body">
      <!-- 左：参考图上传（仅参考图模式需要） -->
      <div class="list-pane center-pane">
        <div v-if="refMode === 'reference'" class="group">
          <!-- 上传区 -->
          <UFileUpload
            v-if="!refPreviewUrl && !uploadStage"
            v-model="refFile"
            accept="image/jpeg,image/png"
            label="拖拽或点击上传参考图"
            variant="area"
            :multiple="false"
            :file-delete="false"
            class="ref-uploader"
            :ui="{
              root: 'w-[384px] aspect-[3/4] rounded-[var(--radius-lg)] overflow-hidden',
              base: 'h-full w-full flex items-center justify-center !border-dashed !border-[var(--upload-border)] !bg-[image:var(--upload-gradient)] !rounded-[var(--radius-lg)]',
              label: '!text-base !font-semibold',
              leading: '!mb-3'
            }"
          >
            <template #leading>
              <UIcon name="i-lucide-cloud-upload" class="upload-cloud-icon" />
            </template>
            <template #description>
              <span class="upload-desc">支持 JPG / PNG 格式，大小不超过 10MB</span>
            </template>
          </UFileUpload>

          <!-- 压缩/上传中 -->
          <div v-else-if="uploadStage" class="ref-frame">
            <span class="spinner" />
            <span class="progress-text">{{ stageText }}</span>
          </div>

          <!-- 已上传：预览 + 替换 -->
          <div v-else class="ref-preview-wrap">
            <img v-if="refPreviewUrl" :src="refPreviewUrl" class="ref-preview" alt="参考图" />
            <button class="replace-btn" @click="triggerReplace">
              <RefreshIcon class="replace-icon" />
              <span>替换图片</span>
            </button>
            <input
              ref="replaceInputRef"
              type="file"
              accept="image/jpeg,image/png"
              class="hidden-upload"
              @change="onReplaceInput"
            />
          </div>

          <div v-if="uploadError" class="error-row">
            <TipsIcon class="badge-icon" />
            <span class="error-text">{{ uploadError }}</span>
          </div>
        </div>

        <div v-else class="prompt-mode-empty">
          <UIcon name="i-lucide-text-cursor-input" class="prompt-mode-icon" />
          <span>提示词模式仅使用右侧选中的底片人物形象生成</span>
        </div>
      </div>

      <!-- 右：生成表单 -->
      <aside class="form-pane">
        <div class="form-card">
          <!-- 模式切换：提示词 / 参考图 -->
          <div class="mode-switch">
            <button
              class="mode-btn"
              :class="{ active: refMode === 'prompt' }"
              @click="setRefMode('prompt')"
            >提示词</button>
            <button
              class="mode-btn"
              :class="{ active: refMode === 'reference' }"
              @click="setRefMode('reference')"
            >参考图</button>
          </div>

          <WorkshopGenerateForm
            :prompt="refEffectivePrompt"
            @update:prompt="onRefPromptUpdate"
            v-model:aspect="refAspect"
            v-model:resolution="refResolution"
            v-model:selected-input-path="refSelectedBasePath"
            :input-preview-url="basePhotoUrl"
            :input-items="basePhotoItems"
            input-label="底片"
            :input-missing-hint="baseMissingHint"
            :show-prompt="true"
            :prompt-readonly="refMode === 'reference'"
            :task-state="refTaskState"
            :results="refResults"
            :error="refError"
            :can-generate="canGenerateReference"
            :empty-hint="refMode === 'reference' ? '上传参考图后点击「生成」，结果会显示在这里' : '输入提示词后点击「生成」，结果会显示在这里'"
            @generate="runReferenceTask"
            @reveal="revealReferenceLast"
            @preview="onPreviewResult"
            @delete="onDeleteReferenceResult"
          >
            <!-- 提示词模式：提示词转换工具 -->
            <template #prompt-extra>
              <div v-if="refMode === 'prompt'" class="prompt-converter">
                <textarea
                  v-model="convertPromptInput"
                  class="converter-input"
                  rows="4"
                  placeholder="粘贴一段人像写真生成提示词"
                ></textarea>
                <button
                  class="converter-btn"
                  :disabled="!convertPromptInput.trim() || convertingPrompt"
                  @click="convertPortraitPrompt"
                >
                  {{ convertingPrompt ? '转换中…' : '转换提示词' }}
                </button>
                <div v-if="convertPromptError" class="converter-error">{{ convertPromptError }}</div>
              </div>
            </template>
          </WorkshopGenerateForm>
        </div>
      </aside>
    </div>

    <!-- 结果预览遮罩 -->
    <div v-if="previewUrl" class="preview-mask" @click="closePreview">
      <img :src="previewUrl" class="preview-image" alt="预览" @click.stop />
      <button class="preview-close" title="关闭" @click="closePreview">
        <UIcon name="i-lucide-x" />
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch, type Ref } from 'vue';
import { RefreshIcon, TipsIcon } from 'tdesign-icons-vue-next';
import { compressImage, validateImage } from '../utils/imageCompress';
import WorkshopGenerateForm from '../components/WorkshopGenerateForm.vue';

/* ============ 类型 ============ */
type AspectRatio =
  | '1:1' | '16:9' | '9:16' | '4:3' | '3:4'
  | '3:2' | '2:3' | '4:5' | '5:4';
type ResolutionTier = '1k' | '2k' | '4k';
type TaskState = 'idle' | 'running' | 'succeeded' | 'failed';
type ResultItem = { path: string; dataUrl: string };
type ModelConfig = {
  name: string;
  baseUrl: string;
  apiKey: string;
  modelId: string;
  category: 'image-recognition' | 'image-generation';
  enabled: number;
  isDefault: number;
};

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

type DisplayTemplate = TemplateRow & { coverDataUrl: string | null };

/* ============ Tab 切换 ============ */
type TabKey = 'template' | 'reference';
const tabItems = [
  { label: '按模板生成', value: 'template' as TabKey },
  { label: '按参考图生成', value: 'reference' as TabKey }
];
const activeTab = ref<TabKey>('template');

/* ============ 模板加载 ============ */
const CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;

const loading = ref(true);
const loadError = ref<string | null>(null);
const templates = ref<DisplayTemplate[]>([]);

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

const categoryTabs = computed(() => {
  const fixed = CATEGORY_ORDER.map((c) => ({ label: c, value: c }));
  const rest = Array.from(buckets.value.keys())
    .filter((c) => !CATEGORY_ORDER.includes(c as (typeof CATEGORY_ORDER)[number]))
    .sort((a, b) => a.localeCompare(b, 'zh'))
    .map((c) => ({ label: c, value: c }));
  return [...fixed, ...rest];
});

const activeCategory = ref<string>(CATEGORY_ORDER[0]);

const activeItems = computed<DisplayTemplate[]>(
  () => buckets.value.get(activeCategory.value) ?? []
);

async function loadTemplates() {
  loading.value = true;
  loadError.value = null;
  try {
    const config = (await window.portraitbase.listConfig()) as { templates?: TemplateRow[] };
    const rows = config.templates ?? [];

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

/* ============ 全局底片 ============ */
const basePhotoPath = ref<string | null>(null);
const basePhotoUrl = ref<string | null>(null);
const basePhotoItems = ref<ResultItem[]>([]);
const selectedBasePath = ref<string | null>(null);
const baseMissingHint = computed(() =>
  basePhotoItems.value.length
    ? ''
    : '尚未设置底片，请先到「证件照」页生成并设为底片'
);

async function loadBasePhoto() {
  try {
    const val = await window.portraitbase.getSetting('basePhotoPath');
    const path = val && val.trim() ? val.trim() : null;
    basePhotoPath.value = path;
    selectedBasePath.value = path;
    if (!path) {
      basePhotoUrl.value = null;
    } else {
      const data = await window.portraitbase.readFileData(path);
      basePhotoUrl.value = data.ok ? data.dataUrl : null;
    }
    await loadBasePhotoItems();
  } catch (err) {
    console.warn('[ConfigPage] 读取底片失败：', err);
    basePhotoPath.value = null;
    basePhotoUrl.value = null;
    basePhotoItems.value = [];
    selectedBasePath.value = null;
  }
}

async function loadBasePhotoItems() {
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      category: string;
      status: string;
      outputPath?: string | null;
      createdAt?: string;
    }>;
    const done = tasks
      .filter((t) => t.category === 'certificate' && t.status === 'succeeded' && t.outputPath)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const selected = basePhotoPath.value;
    const ordered = selected
      ? [
          ...done.filter((t) => t.outputPath === selected),
          ...done.filter((t) => t.outputPath !== selected)
        ]
      : done;
    const topThree = ordered.slice(0, 3);
    const items: ResultItem[] = [];
    for (const task of topThree) {
      const path = task.outputPath!;
      const data = await window.portraitbase.readFileData(path);
      if (data.ok) items.push({ path, dataUrl: data.dataUrl });
    }
    basePhotoItems.value = items;
    if (!selectedBasePath.value && items.length) {
      selectedBasePath.value = items[0].path;
    }
    // 同步参考图 Tab 的默认底片（仅首次为空时跟随全局底片）
    if (!refSelectedBasePath.value) {
      refSelectedBasePath.value = selectedBasePath.value;
    }
  } catch (err) {
    console.warn('[ConfigPage] 读取证件照列表失败：', err);
    basePhotoItems.value = [];
  }
}

/* ============ Tab 1：按模板生成 ============ */
const selectedTplId = ref<string | null>(null);
const selectedTplName = ref<string>('');
const tplPrompt = ref('');
const tplAspect = ref<AspectRatio>('3:4');
const tplResolution = ref<ResolutionTier>('2k');

const tplTaskState = ref<TaskState>('idle');
const tplTaskId = ref<string | null>(null);
const tplResults = ref<ResultItem[]>([]);
const tplError = ref<string | null>(null);
let tplTimer: ReturnType<typeof setTimeout> | null = null;

function selectTemplate(tpl: DisplayTemplate) {
  selectedTplId.value = tpl.id;
  selectedTplName.value = tpl.name;
  // 切换模板时把模板的提示词带入表单（用户可再编辑）
  tplPrompt.value = tpl.prompt || '';
}

function clearSelectedTemplate() {
  selectedTplId.value = null;
  selectedTplName.value = '';
  tplPrompt.value = '';
}

async function runTemplateTask() {
  if (!selectedBasePath.value || tplTaskState.value === 'running') return;
  if (!selectedTplId.value) {
    tplError.value = '请先选择一个模板';
    return;
  }

  stopTplPolling();
  tplTaskState.value = 'running';
  tplTaskId.value = null;
  tplError.value = null;

  try {
    const created = (await window.portraitbase.createTask({
      category: 'workshop-template',
      templateId: selectedTplId.value,
      inputPath: selectedBasePath.value,
      params: {
        prompt: tplPrompt.value,
        aspectRatio: tplAspect.value,
        resolution: tplResolution.value,
        quality: 'high'
      }
    })) as { id?: string; status?: string };

    if (!created?.id) {
      tplTaskState.value = 'failed';
      tplError.value = '任务创建失败';
      return;
    }
    tplTaskId.value = created.id;
    startTplPolling();
  } catch (err) {
    tplTaskState.value = 'failed';
    tplError.value = err instanceof Error ? err.message : '任务创建失败';
  }
}

function startTplPolling() {
  stopTplPolling();
  if (!tplTaskId.value) return;
  tplTimer = setTimeout(pollTplOnce, 1500);
}

async function pollTplOnce() {
  const id = tplTaskId.value;
  if (!id) return;
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      status: string;
      outputPath?: string | null;
      errorMessage?: string | null;
    }>;
    const task = tasks.find((t) => t.id === id);
    if (!task) {
      if (tplTaskState.value === 'running') startTplPolling();
      return;
    }

    if (task.status === 'succeeded') {
      tplTaskState.value = 'succeeded';
      if (task.outputPath && !tplResults.value.some((r) => r.path === task.outputPath)) {
        const data = await window.portraitbase.readFileData(task.outputPath);
        if (data.ok) tplResults.value.push({ path: task.outputPath, dataUrl: data.dataUrl });
      }
      stopTplPolling();
      return;
    }
    if (task.status === 'failed') {
      tplTaskState.value = 'failed';
      tplError.value = task.errorMessage || '生成失败';
      stopTplPolling();
      return;
    }
    if (tplTaskState.value === 'running') startTplPolling();
  } catch (err) {
    console.error('[ConfigPage] 模板任务轮询失败：', err);
    if (tplTaskState.value === 'running') startTplPolling();
  }
}

function stopTplPolling() {
  if (tplTimer) {
    clearTimeout(tplTimer);
    tplTimer = null;
  }
}

async function revealTemplateLast() {
  const last = tplResults.value[tplResults.value.length - 1];
  if (last) await window.portraitbase.revealFile(last.path);
}

/* ============ 结果预览 / 删除（两个 Tab 共用） ============ */
const previewUrl = ref<string | null>(null);

function onPreviewResult(item: ResultItem) {
  previewUrl.value = item.dataUrl;
}

function closePreview() {
  previewUrl.value = null;
}

async function deleteResultItem(item: ResultItem, list: Ref<ResultItem[]>) {
  if (!confirm('确定删除该结果图吗？')) return;
  // 尝试删除落盘文件（容错：失败不影响列表移除）
  try {
    await window.portraitbase.deleteUpload(item.path);
  } catch (err) {
    console.warn('[ConfigPage] 删除结果文件失败：', err);
  }
  const idx = list.value.findIndex((r) => r.path === item.path);
  if (idx >= 0) list.value.splice(idx, 1);
}

function onDeleteTemplateResult(item: ResultItem) {
  void deleteResultItem(item, tplResults);
}

function onDeleteReferenceResult(item: ResultItem) {
  void deleteResultItem(item, refResults);
}

/* ============ Tab 2：按参考图生成 ============ */
const refFile = ref<File | null>(null);
const refPreviewUrl = ref<string | null>(null);
const refUploadedPath = ref<string | null>(null);
type UploadStage = null | 'compressing' | 'uploading';
const uploadStage = ref<UploadStage>(null);
const uploadError = ref<string | null>(null);
const replaceInputRef = ref<HTMLInputElement | null>(null);

const stageText = computed(() =>
  uploadStage.value === 'compressing'
    ? '正在压缩图片…'
    : uploadStage.value === 'uploading'
      ? '正在上传图片…'
      : ''
);

const refAspect = ref<AspectRatio>('3:4');
const refResolution = ref<ResolutionTier>('2k');
// 参考图 Tab 也使用底片作为生成输入（与模板生成一致），在 loadBasePhoto 中同步默认值
const refSelectedBasePath = ref<string | null>(null);

/* 参考图 Tab 模式：'prompt' 用户自定义提示词；'reference' 固定提示词保持参考图风格 */
type RefMode = 'prompt' | 'reference';
const refMode = ref<RefMode>('prompt');
// 提示词模式下：用户输入 / 转换后的最终提示词
const refUserPrompt = ref('');
// 提示词转换工具输入：用户粘贴原始人像写真 prompt
const convertPromptInput = ref('');
const convertingPrompt = ref(false);
const convertPromptError = ref<string | null>(null);

// 参考图模式：固定提示词——保持参考图风格，仅将人物替换为底片中人物
const REFERENCE_MODE_PROMPT =
  '保持参考图的整体风格、构图、场景、光线与色调不变，仅将参考图中的人物替换为底片中的人物形象：' +
  '保留底片人物的真实面部、五官、脸型、肤色、发型与身形特征，不改变其身份，' +
  '让人物自然融入参考图的环境，姿态与参考图中人物一致，画面整体观感与参考图保持一致。';

// 人物替换改写前缀：把任意写真 prompt 转为「以底片人物形象生成」
const SWAP_FACE_PREFIX =
  '以底片中的人物形象生成：必须严格保留底片人物的真实面部、五官、脸型、肤色、发型、头型与身形特征，不改变人物身份，不要美颜过度，不要变成另一个人。';

// 参考图 Tab 实际生效的 prompt（由模式派生）
const refEffectivePrompt = computed(() => {
  if (refMode.value === 'reference') return REFERENCE_MODE_PROMPT;
  return refUserPrompt.value.trim();
});

function setRefMode(mode: RefMode) {
  refMode.value = mode;
}

// 表单 textarea 编辑回调：提示词模式写入 refUserPrompt（参考图模式只读，不会触发）
function onRefPromptUpdate(value: string) {
  if (refMode.value === 'prompt') refUserPrompt.value = value;
}

async function convertPortraitPrompt() {
  const raw = convertPromptInput.value.trim();
  if (!raw || convertingPrompt.value) return;

  convertPromptError.value = null;
  convertingPrompt.value = true;
  try {
    const models = (await window.portraitbase.listModels()) as ModelConfig[];
    const model = models
      .filter((m) => m.category === 'image-recognition' && m.enabled !== 0)
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault))[0];

    if (!model) {
      convertPromptError.value = '请先在设置中配置并启用默认文本对话模型';
      return;
    }

    const prompt = [
      '你是一个人像写真提示词改写助手。',
      '任务：把用户提供的人像写真生成提示词，改写为“以用户选择底片中的人物形象生成”的提示词。',
      '重要限制：不要读取、推断或加入任何底片人物的具体性别、年龄、种族、职业、眼镜、发型、身形等特征；不要出现男性、女性、男、女、男士、女士、美女、帅哥、少年、少女等性别相关词。',
      '必须使用性别中立表达，例如“人物”“底片人物”“真实人物”“该人物”。',
      '必须明确要求保留底片人物的真实面部、五官、脸型、肤色、发型、头型、身形与整体气质，不改变人物身份，不要美颜过度，不要变成另一个人。',
      '保留用户原始提示词中的摄影风格、场景、服装、姿态、光线、滤镜、构图、比例等要求；如原文包含明显性别词，请改写为中性表达。',
      '只输出改写后的最终提示词，不要解释，不要使用 Markdown。',
      `用户原始提示词：${raw}`
    ].join('\n');

    const result = await window.portraitbase.testModel({
      category: 'image-recognition',
      baseUrl: model.baseUrl,
      apiKey: model.apiKey,
      modelId: model.modelId,
      prompt
    });

    if (!result.ok) {
      convertPromptError.value = result.error || '提示词转换失败';
      return;
    }

    refUserPrompt.value = result.content.trim();
  } catch (err) {
    convertPromptError.value = err instanceof Error ? err.message : '提示词转换失败';
  } finally {
    convertingPrompt.value = false;
  }
}

const refTaskState = ref<TaskState>('idle');
const refTaskId = ref<string | null>(null);
const refResults = ref<ResultItem[]>([]);
const refError = ref<string | null>(null);
let refTimer: ReturnType<typeof setTimeout> | null = null;

// 参考图上传流程：校验 → 压缩 → 落盘 → 本地预览
watch(refFile, (file) => {
  if (file) void processRefFile(file);
});

async function processRefFile(file: File) {
  uploadError.value = null;
  // 切换图片时清理上一次上传
  await resetRefUpload();

  const validate = await validateImage(file);
  if (!validate.ok) {
    uploadError.value = validate.error;
    refFile.value = null;
    return;
  }

  uploadStage.value = 'compressing';
  let compressed;
  try {
    compressed = await compressImage(file);
  } catch {
    uploadStage.value = null;
    uploadError.value = '图片处理失败，请重试';
    refFile.value = null;
    return;
  }
  if (!compressed.ok) {
    uploadStage.value = null;
    uploadError.value = compressed.error;
    refFile.value = null;
    return;
  }

  uploadStage.value = 'uploading';
  const result = await window.portraitbase.uploadImage({
    bytes: compressed.bytes,
    fileName: file.name,
    mimeType: 'image/jpeg',
    width: compressed.width,
    height: compressed.height
  });
  uploadStage.value = null;

  if (!result.ok) {
    uploadError.value = result.error;
    refFile.value = null;
    return;
  }

  refUploadedPath.value = result.path;
  refPreviewUrl.value = URL.createObjectURL(
    new Blob([compressed.bytes as BlobPart], { type: 'image/jpeg' })
  );
}

async function resetRefUpload() {
  stopRefPolling();
  refTaskState.value = 'idle';
  refTaskId.value = null;
  refResults.value = [];
  refError.value = null;

  const previousPath = refUploadedPath.value;
  const previousUrl = refPreviewUrl.value;
  refUploadedPath.value = null;
  if (previousUrl) URL.revokeObjectURL(previousUrl);
  refPreviewUrl.value = null;
  if (previousPath) {
    try {
      await window.portraitbase.deleteUpload(previousPath);
    } catch {
      /* 忽略清理失败 */
    }
  }
}

function triggerReplace() {
  replaceInputRef.value?.click();
}

function onReplaceInput(e: Event) {
  const input = e.target as HTMLInputElement;
  const picked = input.files?.[0];
  if (picked) {
    refFile.value = picked;
  }
  input.value = '';
}

const canGenerateReference = computed(() => {
  if (!refSelectedBasePath.value || refTaskState.value === 'running') return false;
  return refMode.value === 'reference' ? Boolean(refUploadedPath.value) : true;
});

async function runReferenceTask() {
  if (!canGenerateReference.value) return;

  stopRefPolling();
  refTaskState.value = 'running';
  refTaskId.value = null;
  refError.value = null;

  const params: Record<string, unknown> = {
    prompt: refEffectivePrompt.value,
    aspectRatio: refAspect.value,
    resolution: refResolution.value,
    quality: 'high'
  };
  if (refMode.value === 'reference' && refUploadedPath.value) {
    params.referenceImage = refUploadedPath.value;
  }

  try {
    const created = (await window.portraitbase.createTask({
      category: 'workshop-reference',
      templateId: refMode.value === 'reference' ? 'reference' : 'prompt',
      inputPath: refSelectedBasePath.value,
      params
    })) as { id?: string; status?: string };

    if (!created?.id) {
      refTaskState.value = 'failed';
      refError.value = '任务创建失败';
      return;
    }
    refTaskId.value = created.id;
    startRefPolling();
  } catch (err) {
    refTaskState.value = 'failed';
    refError.value = err instanceof Error ? err.message : '任务创建失败';
  }
}

function startRefPolling() {
  stopRefPolling();
  if (!refTaskId.value) return;
  refTimer = setTimeout(pollRefOnce, 1500);
}

async function pollRefOnce() {
  const id = refTaskId.value;
  if (!id) return;
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      status: string;
      outputPath?: string | null;
      errorMessage?: string | null;
    }>;
    const task = tasks.find((t) => t.id === id);
    if (!task) {
      if (refTaskState.value === 'running') startRefPolling();
      return;
    }

    if (task.status === 'succeeded') {
      refTaskState.value = 'succeeded';
      if (task.outputPath && !refResults.value.some((r) => r.path === task.outputPath)) {
        const data = await window.portraitbase.readFileData(task.outputPath);
        if (data.ok) refResults.value.push({ path: task.outputPath, dataUrl: data.dataUrl });
      }
      stopRefPolling();
      return;
    }
    if (task.status === 'failed') {
      refTaskState.value = 'failed';
      refError.value = task.errorMessage || '生成失败';
      stopRefPolling();
      return;
    }
    if (refTaskState.value === 'running') startRefPolling();
  } catch (err) {
    console.error('[ConfigPage] 参考图任务轮询失败：', err);
    if (refTaskState.value === 'running') startRefPolling();
  }
}

function stopRefPolling() {
  if (refTimer) {
    clearTimeout(refTimer);
    refTimer = null;
  }
}

async function revealReferenceLast() {
  const last = refResults.value[refResults.value.length - 1];
  if (last) await window.portraitbase.revealFile(last.path);
}

/* ============ 生命周期 ============ */
onMounted(() => {
  void loadTemplates();
  void loadBasePhoto();
});

onUnmounted(() => {
  stopTplPolling();
  stopRefPolling();
  if (refPreviewUrl.value) URL.revokeObjectURL(refPreviewUrl.value);
});
</script>

<style scoped>
.workshop-page {
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
  min-height: 0;
  height: 100%;
}

.page-header {
  display: flex;
  align-items: center;
  gap: var(--space-md);
}

.mode-tabs {
  flex: 1;
  min-width: 0;
}

.mode-tabs :deep(ul[role="tablist"]) {
  overflow-x: auto;
  scrollbar-width: thin;
}

/* 主体：左列表 + 右表单（与 TemplatePage 一致：列按内容高度，不互相拉伸） */
.body {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 360px;
  gap: var(--space-xl);
  align-items: start;
}

.list-pane {
  min-width: 0;
  min-height: 0;
  overflow: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

/* 参考图 Tab：左列表内容水平居中 */
.list-pane.center-pane {
  align-items: center;
}

.list-pane.center-pane .group {
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.prompt-mode-empty {
  width: 384px;
  max-width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-lg);
  color: var(--color-text-hint);
  font-size: var(--font-size-sm);
  line-height: 1.5;
  text-align: center;
}

.prompt-mode-icon {
  width: 28px;
  height: 28px;
  color: var(--color-accent-primary);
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

.form-card {
  padding: var(--space-md);
  border-radius: var(--radius-lg);
  background: var(--color-bg-panel);
}

/* 参考图 Tab 模式切换 */
.mode-switch {
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
  padding: 4px;
  margin-bottom: var(--space-md);
  border-radius: var(--radius-md);
  background: var(--color-bg-input);
  border: 1px solid var(--color-border-default);
}

.mode-btn {
  height: 30px;
  padding: 0 16px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}

.mode-btn:hover {
  color: var(--color-text-primary);
}

.mode-btn.active {
  background: var(--color-accent-primary);
  color: #fff;
}

/* 提示词转换工具 */
.prompt-converter {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  margin-bottom: 6px;
}

.converter-input {
  width: 100%;
  min-height: 72px;
  padding: 8px 10px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-input);
  background: var(--color-bg-input);
  color: var(--color-text-primary);
  font-size: var(--font-size-xs);
  line-height: 1.5;
  resize: vertical;
  font-family: inherit;
  transition: border-color 0.15s ease;
}

.converter-input:focus {
  outline: none;
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border);
}

.converter-input::placeholder {
  color: var(--color-text-placeholder);
}

.converter-btn {
  align-self: flex-end;
  height: 30px;
  padding: 0 14px;
  border-radius: var(--radius-sm);
  border: 0;
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.converter-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.converter-btn:not(:disabled):hover {
  opacity: 0.88;
}

.converter-error {
  color: var(--color-error);
  font-size: var(--font-size-xs);
  line-height: 1.4;
  text-align: right;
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

/* 分类筛选 tab */
.category-tabs {
  flex: 1;
  min-width: 0;
}

.category-tabs :deep(ul[role="tablist"]) {
  overflow-x: auto;
  scrollbar-width: thin;
}

/* 分组标题 */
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

/* 模板网格 */
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
  gap: var(--space-lg);
}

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

.card-title {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  line-height: var(--line-height-sm);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* 已选模板条 */
.selected-tpl {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin-bottom: var(--space-md);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-md);
  background: var(--color-accent-bg);
  border: 1px solid var(--color-border-accent);
  font-size: var(--font-size-sm);
}

.selected-label {
  color: var(--color-text-secondary);
}

.selected-name {
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);
  flex: 1;
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.exit-select {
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

.exit-select:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.exit-select :deep(svg) {
  width: 14px;
  height: 14px;
}

/* ============ 参考图上传 ============ */
.ref-uploader {
  width: 384px;
  max-width: 100%;
}

.upload-cloud-icon {
  width: 20px;
  height: 20px;
  font-size: 20px;
  color: var(--color-accent-primary);
}

.upload-desc {
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
}

.ref-frame {
  width: 384px;
  max-width: 100%;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.ref-preview-wrap {
  position: relative;
  width: 384px;
  max-width: 100%;
}

.ref-preview {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

.replace-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 384px;
  max-width: 100%;
  height: 36px;
  margin-top: 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  transition: border-color 0.15s ease, color 0.15s ease;
}

.replace-btn:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-primary);
}

.replace-icon {
  width: 14px;
  height: 14px;
  flex: none;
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

.error-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-top: 14px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: rgba(220, 38, 38, 0.12);
  color: var(--color-error);
  font-size: var(--font-size-sm);
}

.progress-text {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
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

/* 结果预览遮罩 */
.preview-mask {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(5, 0, 16, 0.85);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-xl);
}

.preview-image {
  max-width: 90vw;
  max-height: 90vh;
  border-radius: var(--radius-md);
  object-fit: contain;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.5);
}

.preview-close {
  position: absolute;
  top: 24px;
  right: 24px;
  width: 36px;
  height: 36px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease;
}

.preview-close:hover {
  background: rgba(255, 255, 255, 0.22);
}

.preview-close :deep(svg) {
  width: 18px;
  height: 18px;
}
</style>
