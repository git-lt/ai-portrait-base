<template>
  <section class="content">
    <!-- 左侧：预处理素材库（所有历史 succeeded 预处理结果，垂直滚动） -->
    <aside class="prefetch-panel">
      <div class="prefetch-title">预处理素材</div>
      <div class="prefetch-list">
        <div v-if="!prefetchList.length" class="prefetch-empty">暂无预处理素材</div>
        <div
          v-for="item in prefetchList"
          :key="item.id"
          class="prefetch-item"
          :class="{ active: item.id === selectedPrefetchId }"
          tabindex="0"
          :title="`生成于 ${item.createdAt}`"
          @click="selectPrefetch(item)"
          @keydown.enter.self="selectPrefetch(item)"
        >
          <img :src="item.dataUrl" class="prefetch-thumb" alt="预处理结果" />
          <button
            type="button"
            class="prefetch-del"
            title="删除该预处理素材"
            @click.stop="deletePrefetch(item)"
          >
            <DeleteIcon class="result-action-icon" />
          </button>
        </div>
      </div>
    </aside>

    <div class="center">
      <div class="photo-card">
        <!-- 未上传且未选中任何预处理素材：显示上传区 -->
        <UFileUpload
          v-if="!uploadedPath && !uploadStage && !enhancedDataUrl"
          ref="uploadRef"
          v-model="file"
          :accept="ACCEPTED_IMAGE_TYPES"
          label="拖拽、粘贴或点击上传自拍照片"
          variant="area"
          :multiple="false"
          :file-delete="false"
          class="upload-box"
          :ui="{
            root: 'w-full aspect-[3/4] rounded-3xl overflow-hidden',
            base: 'h-full w-full flex items-center justify-center !border-dashed !border-[var(--upload-border)] !bg-[image:var(--upload-gradient)] !rounded-3xl',
            label: '!text-base !font-semibold',
            leading: '!mb-3'
          }"
          @change="onFileChange"
        >
          <template #leading>
            <UIcon name="i-lucide-cloud-upload" class="upload-cloud-icon" />
          </template>
          <template #description>
            <span class="upload-desc">支持 {{ IMAGE_FORMAT_LABEL }} 格式，大小不超过 10MB</span>
            <div class="upload-tips">
              <div class="tips-group">
                <span class="tips-label pass"><CheckCircleFilledIcon class="badge-icon" />建议</span>
                <span class="tips-tag pass">正面清晰</span>
                <span class="tips-tag pass">光线均匀</span>
                <span class="tips-tag pass">五官无遮挡</span>
              </div>
              <div class="tips-group">
                <span class="tips-label warn"><TipsIcon class="badge-icon" />避免</span>
                <span class="tips-tag warn">遮挡面部</span>
                <span class="tips-tag warn">多人/宠物</span>
                <span class="tips-tag warn">侧脸/仰拍</span>
              </div>
            </div>
          </template>
        </UFileUpload>

        <!-- 压缩/上传中 -->
        <div v-else-if="uploadStage" class="photo-frame">
          <span class="spinner" />
          <span class="progress-text">{{ stageText }}</span>
        </div>

        <!-- AI 预处理中：原图上叠加 loading，原图不消失 -->
        <div v-else-if="prefetchState === 'running' && originalDataUrl" class="photo-overlay">
          <img :src="originalDataUrl" class="photo-preview" alt="上传照片" />
          <div class="photo-loading-mask">
            <span class="spinner" />
            <span class="progress-text">AI 预处理中，清晰化与构图优化…</span>
          </div>
        </div>

        <!-- 预处理成功：前后对比组件 -->
        <BeforeAfterSlider
          v-else-if="prefetchState === 'succeeded' && originalDataUrl && enhancedDataUrl"
          :before="originalDataUrl"
          :after="enhancedDataUrl"
        />

        <!-- 选中历史预处理项（无原图对比）：单图预览 -->
        <img
          v-else-if="enhancedDataUrl"
          :src="enhancedDataUrl"
          class="photo-preview"
          alt="预处理结果"
        />

        <!-- 预处理失败：原图上叠加错误信息与重试按钮 -->
        <div v-else-if="prefetchState === 'failed' && originalDataUrl" class="photo-overlay">
          <img :src="originalDataUrl" class="photo-preview" alt="上传照片" />
          <div class="photo-error-mask">
            <TipsIcon class="badge-icon" />
            <span class="error-text">{{ prefetchError || 'AI 预处理失败' }}</span>
            <button class="retry-btn" @click="retryPrefetch">重试</button>
          </div>
        </div>

        <!-- 预处理失败且无原图：错误卡片 -->
        <div v-else-if="prefetchState === 'failed'" class="photo-frame error-frame">
          <TipsIcon class="badge-icon" />
          <span class="error-text">{{ prefetchError || 'AI 预处理失败' }}</span>
          <button class="retry-btn" @click="retryPrefetch">重试</button>
        </div>

        <!-- 预处理失败/未发起：仅展示压缩原图 -->
        <img
          v-else-if="originalDataUrl"
          :src="originalDataUrl"
          class="photo-preview"
          alt="上传照片"
        />

        <!-- 替换/上传图片：已上传或已选中历史预处理素材时显示在底部 -->
        <button
          v-if="(uploadedPath || enhancedDataUrl) && !uploadStage"
          class="replace-btn"
          @click="triggerReplace"
        >
          <RefreshIcon class="replace-icon" />
          <span>{{ uploadedPath ? '替换图片' : '上传新图' }}</span>
        </button>

        <!-- 隐藏的原生文件选择器：已上传或已选中历史预处理素材时用于「替换/上传」 -->
        <input
          v-if="(uploadedPath || enhancedDataUrl) && !uploadStage"
          ref="replaceInputRef"
          type="file"
          :accept="ACCEPTED_IMAGE_TYPES"
          class="hidden-upload"
          @change="onReplaceInput"
        />

        <!-- 行内错误（持续显示直到下次重新选择） -->
        <div v-if="uploadError" class="error-row">
          <TipsIcon class="badge-icon" />
          <span class="error-text">{{ uploadError }}</span>
        </div>
      </div>

      <!-- 生成结果区：横向滚动列表，位于上传区下方 -->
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
              @click="revealLast"
            >
              <DownloadIcon class="replace-icon" />
              <span>在文件夹中显示</span>
            </button>
          </div>
        </div>

        <div class="result-list">
          <!-- 生成中占位卡片 -->
          <div v-if="taskState === 'running'" class="result-item result-loading">
            <span class="spinner" />
            <span>生成中…</span>
          </div>

          <!-- 失败卡片 -->
          <div v-else-if="taskState === 'failed'" class="result-item result-error">
            <TipsIcon class="badge-icon" />
            <span class="error-text">{{ generateError || '生成失败' }}</span>
          </div>

          <!-- 空态 -->
          <div v-if="!results.length && taskState === 'idle'" class="result-empty">
            上传照片并点击「生成证件照」后，结果会显示在这里
          </div>

          <!-- 已完成的结果卡片 -->
          <div
            v-for="item in results"
            :key="item.path"
            class="result-item"
            :class="{ 'is-base': item.path === basePhotoPath }"
            tabindex="0"
            role="button"
            title="点击放大预览"
            @click="openImageViewer(item.dataUrl)"
            @keydown.enter.self="openImageViewer(item.dataUrl)"
          >
            <img :src="item.dataUrl" class="result-image" alt="生成结果" />
            <!-- 预览 / 删除操作：右上角悬浮按钮组 -->
            <div class="result-actions">
              <button
                type="button"
                class="result-action result-action-preview"
                title="放大预览"
                @click.stop="openImageViewer(item.dataUrl)"
              >
                <UIcon name="i-lucide-eye" />
              </button>
              <button
                type="button"
                class="result-action result-action-delete"
                title="删除结果"
                @click.stop="deleteResult(item)"
              >
                <DeleteIcon class="result-action-icon" />
              </button>
            </div>
            <!-- 已设为底片：右上角徽标 -->
            <span v-if="item.path === basePhotoPath" class="base-badge">底片</span>
            <!-- 底部渐变遮罩 + 设为底片操作 -->
            <div class="result-overlay">
              <button
                class="base-btn"
                :class="{ active: item.path === basePhotoPath }"
                @click.stop="toggleBase(item.path)"
              >
                <StarIcon class="badge-icon" />
                <span>{{ item.path === basePhotoPath ? '已设为底片' : '设为底片' }}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>

    <aside class="right-panel">
      <section class="group">
        <div class="group-title">证件照规格</div>
        <div class="spec-grid">
          <button
            v-for="item in sizeOptions"
            :key="item.key"
            class="spec-card"
            :class="{ active: sizePreset === item.key }"
            @click="sizePreset = item.key"
          >
            <div class="spec-name">{{ item.label }}</div>
            <div class="spec-size">{{ item.meta }}</div>
          </button>
        </div>
      </section>

      <section class="group">
        <div class="group-title">背景颜色</div>
        <div class="color-row">
          <button
            v-for="color in backgroundColors"
            :key="color.key"
            class="color-card"
            :class="{ active: backgroundColor === color.key }"
            @click="backgroundColor = color.key"
          >
            <span class="swatch" :style="{ background: color.dot }"></span>
            <span class="color-name">{{ color.label }}</span>
          </button>
        </div>
      </section>

      <section class="group">
        <div class="group-title">着装选择</div>
        <div class="outfit-row">
          <button
            v-for="item in outfitOptions"
            :key="item.key"
            class="outfit-card"
            :class="{ active: outfitKey === item.key }"
            @click="selectOutfit(item.key)"
          >
            {{ item.label }}
          </button>
        </div>
        <input
          v-if="outfitKey === 'custom'"
          v-model="customOutfit"
          class="outfit-input"
          placeholder="请输入自定义着装描述，如「浅蓝色连衣裙」"
        />
      </section>

      <section class="group">
        <div class="group-title prompt-group-title">
          <span>提示词</span>
          <button class="prompt-edit-btn" @click="openPromptModal">
            <UIcon name="i-lucide-pencil" class="edit-icon" />
            <span>编辑默认模板</span>
          </button>
        </div>
        <textarea
          v-model="prompt"
          class="prompt-input"
          rows="8"
          placeholder="描述你想要的证件照效果，可手动修改"
        ></textarea>
      </section>

      <button class="generate-btn" :disabled="!canGenerate || taskState === 'running'" @click="runTask">
        <UIcon name="i-lucide-wand-sparkles" class="spark" />
        <span>{{ taskState === 'running' ? '生成中…' : '生成证件照' }}</span>
      </button>

      <div class="foot-note">AI 自动识别人脸 · 智能抠图换底</div>
    </aside>

    <!-- 提示词模板编辑弹窗：证件照默认模板（含占位符） + 预处理提示词 -->
    <UModal v-model:open="promptModalOpen" title="提示词模板设置" :ui="{ content: 'max-w-2xl' }">
      <template #body>
        <div class="modal-prompt-body">
          <div class="modal-prompt-section">
            <label class="modal-label">证件照默认模板</label>
            <span class="placeholder-hint">
              支持占位符：<code>{{ PLACEHOLDER_COLOR }}</code> /
              <code>{{ PLACEHOLDER_SIZE }}</code> /
              <code>{{ PLACEHOLDER_OUTFIT }}</code>
            </span>
            <textarea
              v-model="modalCertificateTemplate"
              class="prompt-input modal-prompt-input"
              rows="7"
              placeholder="证件照生成提示词模板，背景/尺寸/着装变化时会替换占位符并填入下方输入框"
            ></textarea>
          </div>

          <div class="modal-prompt-section">
            <label class="modal-label">预处理提示词</label>
            <span class="placeholder-hint">上传照片后自动调用的 AI 优化提示词，纯文本无占位符</span>
            <textarea
              v-model="modalPrefetchPrompt"
              class="prompt-input modal-prompt-input"
              rows="9"
              placeholder="清晰化 + 皮肤肤色优化 + 全身转半身 + 3:4 竖图"
            ></textarea>
          </div>

          <div v-if="modalError" class="modal-error">
            <TipsIcon class="badge-icon" />
            <span>{{ modalError }}</span>
          </div>
        </div>
      </template>
      <template #footer>
        <div class="modal-footer">
          <UButton color="neutral" variant="ghost" :disabled="modalSaving" @click="resetModalToDefault">
            恢复默认
          </UButton>
          <div class="modal-footer-right">
            <UButton color="neutral" variant="ghost" :disabled="modalSaving" @click="promptModalOpen = false">
              取消
            </UButton>
            <UButton color="primary" :loading="modalSaving" @click="savePromptModal">
              保存
            </UButton>
          </div>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { api as viewerApi } from 'v-viewer';
import {
  CheckCircleFilledIcon,
  DeleteIcon,
  DownloadIcon,
  RefreshIcon,
  StarIcon,
  TipsIcon
} from 'tdesign-icons-vue-next';
import { compressImage, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';
import BeforeAfterSlider from '../components/BeforeAfterSlider.vue';

async function openImageViewer(src: string) {
  let title: string | false = false;
  try {
    const dims = await new Promise<{ w: number; h: number } | null>((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = src;
    });
    if (dims) title = `${dims.w} × ${dims.h}`;
  } catch {
    /* 取尺寸失败：无标题 */
  }

  viewerApi({
    images: [src],
    options: { title, navbar: false, initialViewIndex: 0 }
  });
}

// 证件照默认提示词模板（权威默认 + 「恢复默认」源头），{{...}} 为占位符，由表单选择填充
const DEFAULT_CERTIFICATE_PROMPT_TEMPLATE = [
  '参考照片，使用人物真实面部作为身份来源，必须保留人物真实脸型、肤色、五官、眼睛、鼻子、嘴唇、发型、头型和自然气质，不要改变人物身份，不要美颜过度，不要变成另一个人。',
  '将照片优化为干净、专业、真实的中国证件照风格：',
  '人物正面朝向镜头，双眼直视前方，表情自然中性，嘴巴自然闭合，头部端正，不歪头，不低头，不仰头。',
  '画面为正面免冠半身证件照，露出完整头部、脖子和上肩位置，五官清晰，皮肤质感自然，光线均匀柔和，无明显阴影，无夸张修图。',
  '背景必须纯净、平整、无纹理、无杂物。背景颜色：{{用户选择的颜色}}。',
  '尺寸：{{用户选择尺寸}}，着装：{{用户选择的着装}}。'
].join('');

// 预处理默认提示词（清晰化 + 皮肤肤色优化 + 全身转半身 + 3:4 竖图），与主进程兜底保持一致
const DEFAULT_PREFETCH_PROMPT = [
  '严格保持与原图完全一致的面部解剖结构、人物身份特征。',
  '保留原始表情、视线、姿势，不允许任何偏差。',
  '服装、头发与背景元素的结构和设计必须完全不变，仅优化人物皮肤质感与肤色。',
  '以自然真实的方式恢复细节层次。增强发丝、睫毛、织物纹理、缝线与材质边缘，同时避免引入任何风格化效果。',
  '证件照布光标准：重新布光为柔和、均匀的正面漫射光，消除生硬阴影与高对比高光；光照强度适中，面部明暗过渡自然，不改变形体结构；对比度适中，保留皮肤与画面层次，仅提升清晰度并扩展动态范围。',
  '人物皮肤优化（影楼级标准）：实施轻微磨皮，保留真实毛孔纹理，避免塑料感或过度光滑；去除所有明显瑕疵，包括湿疹、口水印、小疤痕、痘印与皮肤不均，呈现干净自然的肌肤质感。',
  '肤色统一与色温矫正：去除偏黄、偏红色调，矫正影棚灯光色温偏差，让面部、颈部、手臂、腿部肤色均匀一致、过渡自然。',
  '适度提亮：整体明度提升控制在一档以内，适合打印输出，高光不过曝、暗部不死黑，保留皮肤与画面层次。',
  '去除所有颗粒噪点与压缩伪影，应用受控锐化与高频细节重建。',
  '整张图像中的面部特征必须保持一致，解剖结构连贯，边缘干净稳定。',
  '负面约束：禁止形变、面部漂移、修改手部、透视扭曲、添加文字或图形、虚构细节、风格化渲染、过度磨皮、塑料感皮肤、肤色发黄发红、高光过曝。',
  '最终输出必须呈现为与参考图人物身份完全一致的真实照片级超分辨率增强效果，仅在清晰度、锐度、分辨率与皮肤肤色质感上得到提升。',
  '将画面裁剪为半身像，比例严格 3:4 竖图，头部位于上方，保留肩部以上至胸部。'
].join('');

// settings 表持久化 key
const SETTING_KEY_CERTIFICATE = 'certificatePromptTemplate';
const SETTING_KEY_PREFETCH = 'prefetchPrompt';

// 占位符字面量（避免在模板里写 {{...}} 字符串导致 Vue 解析冲突）
const PLACEHOLDER_COLOR = '{{用户选择的颜色}}';
const PLACEHOLDER_SIZE = '{{用户选择尺寸}}';
const PLACEHOLDER_OUTFIT = '{{用户选择的着装}}';

// 背景色键 → 自然语言描述
const BACKGROUND_DESC: Record<string, string> = {
  white: '纯白色 (#FFFFFF)',
  blue: '标准证件照蓝色 (#2F6FFF)',
  red: '标准证件照红色 (#FF4D3D)'
};

// 尺寸键 → 物理尺寸说明
const SIZE_DESC: Record<string, string> = {
  一寸: '一寸 (25×35mm)',
  二寸: '二寸 (35×49mm)'
};

const sizeOptions = [
  { key: '一寸', label: '一寸', meta: '25×35mm' },
  { key: '二寸', label: '二寸', meta: '35×49mm' }
] as const;

const backgroundColors = [
  { key: 'white', label: '白色', dot: '#ffffff' },
  { key: 'blue', label: '蓝色', dot: '#2f6fff' },
  { key: 'red', label: '红色', dot: '#ff4d3d' }
] as const;

// 着装预设：原着装 / 正装 / 学生校服 / 白衬衫 / 自定义
const outfitOptions = [
  { key: 'formal', label: '正式西装' },
  { key: 'casual', label: '休闲西装' },
  { key: 'uniform', label: '学生校服' },
  { key: 'shirt', label: '白衬衫' },
  { key: 'original', label: '原着装' },
  { key: 'custom', label: '自定义' }
] as const;
type OutfitKey = (typeof outfitOptions)[number]['key'];
const outfitKey = ref<OutfitKey>('formal');
const customOutfit = ref('');

function selectOutfit(key: OutfitKey) {
  outfitKey.value = key;
}

// 当前生效的着装描述（自定义时取输入值）
const outfitText = computed(() => {
  switch (outfitKey.value) {
    case 'formal': return '深色正式西装搭配领带';
    case 'casual': return '休闲西装';
    case 'uniform': return '学生校服';
    case 'shirt': return '白色衬衫';
    case 'original': return '保持原有着装';
    case 'custom': return customOutfit.value.trim();
    default: return '';
  }
});

const file = ref<File | null>(null);
const uploadRef = ref<{ inputRef: HTMLInputElement | null } | null>(null);
const replaceInputRef = ref<HTMLInputElement | null>(null);
const sizePreset = ref<'一寸' | '二寸'>('一寸');
const backgroundColor = ref<'white' | 'blue' | 'red'>('white');

// 提示词模板源（可被用户编辑并持久化到 settings 表）；初始为权威默认值
const certificatePromptTemplate = ref(DEFAULT_CERTIFICATE_PROMPT_TEMPLATE);
const prefetchPrompt = ref(DEFAULT_PREFETCH_PROMPT);

// 用当前表单选择 + 当前模板生成完整默认提示词（占位符替换）
function buildDefaultPrompt(): string {
  const colorText = BACKGROUND_DESC[backgroundColor.value] || '纯白色 (#FFFFFF)';
  const sizeText = SIZE_DESC[sizePreset.value] || '一寸 (25×35mm)';
  const outfitTextValue = outfitText.value || '保持原有着装';
  const tpl = certificatePromptTemplate.value.trim() || DEFAULT_CERTIFICATE_PROMPT_TEMPLATE;
  return tpl
    .replace('{{用户选择的颜色}}', colorText)
    .replace('{{用户选择尺寸}}', sizeText)
    .replace('{{用户选择的着装}}', outfitTextValue);
}

// 提示词输入框：初始为完整默认模板；用户可手动编辑，选项变化时自动重生成覆盖
const prompt = ref(buildDefaultPrompt());

// 背景颜色 / 尺寸 / 着装变化时，重新生成默认提示词覆盖输入框
watch([backgroundColor, sizePreset, outfitText], () => {
  prompt.value = buildDefaultPrompt();
});

// 生成状态：'idle' | 'running' | 'succeeded' | 'failed'
type TaskState = 'idle' | 'running' | 'succeeded' | 'failed';
const taskState = ref<TaskState>('idle');
const taskId = ref<string | null>(null);
type ResultItem = { id: string; path: string; dataUrl: string };
const results = ref<ResultItem[]>([]);
// 全局唯一底片路径（持久化在 settings 表，key=basePhotoPath）
const basePhotoPath = ref<string | null>(null);
const generateError = ref<string | null>(null);
let pollTimer: ReturnType<typeof setTimeout> | null = null;

// 预处理状态（上传压缩成功后自动发起：清晰化 + 全身转半身 + 3:4）
type PrefetchState = 'idle' | 'running' | 'succeeded' | 'failed';
const prefetchState = ref<PrefetchState>('idle');
const prefetchTaskId = ref<string | null>(null);
const originalDataUrl = ref<string | null>(null);  // 压缩上传图
const enhancedDataUrl = ref<string | null>(null);  // AI 预处理结果
const enhancedPath = ref<string | null>(null);     // AI 预处理产物落盘路径
const prefetchError = ref<string | null>(null);    // 预处理失败原因
let prefetchTimer: ReturnType<typeof setTimeout> | null = null;

// 预处理素材库（所有历史 succeeded 预处理结果，跨会话可复用）
type PrefetchItem = { id: string; path: string; dataUrl: string; createdAt: string };
const prefetchList = ref<PrefetchItem[]>([]);
const selectedPrefetchId = ref<string | null>(null);

// 上传状态：null | 'compressing' | 'uploading'
type UploadStage = null | 'compressing' | 'uploading';
const uploadStage = ref<UploadStage>(null);
const uploadError = ref<string | null>(null);
const uploadedPath = ref<string | null>(null);

const stageText = computed(() =>
  uploadStage.value === 'compressing'
    ? '正在压缩图片…'
    : uploadStage.value === 'uploading'
      ? '正在上传图片…'
      : ''
);

// 可生成条件：有已上传图，或已选中一张预处理素材（支持复用历史预处理结果直接生成）
const canGenerate = computed(() => Boolean(uploadedPath.value || enhancedPath.value));

// 文件变化：先清理上一次上传的孤立文件，再走 校验 → 压缩 → 落盘 流程
async function onFileChange() {
  // 切换图片时清理上一次生成结果与当前预处理状态（保留 prefetchList 素材库）
  stopPolling();
  stopPrefetchPolling();
  taskState.value = 'idle';
  taskId.value = null;
  results.value = [];
  generateError.value = null;
  prefetchState.value = 'idle';
  prefetchTaskId.value = null;
  originalDataUrl.value = null;
  enhancedDataUrl.value = null;
  enhancedPath.value = null;
  prefetchError.value = null;
  uploadError.value = null;
  selectedPrefetchId.value = null;

  // 清理上一次上传
  const previous = uploadedPath.value;
  uploadedPath.value = null;
  if (previous) {
    await window.portraitbase.deleteUpload(previous);
  }

  const current = file.value;
  if (!current) return;

  // 1. 校验：大小 + 格式
  const validate = await validateImage(current);
  if (!validate.ok) {
    uploadError.value = validate.error;
    file.value = null;
    return;
  }

  // 2. 压缩：最长边 1024px 的 JPEG，≤ 5MB
  uploadStage.value = 'compressing';
  let compressed;
  try {
    compressed = await compressImage(current, 1024);
  } catch {
    uploadStage.value = null;
    uploadError.value = '图片处理失败，请重试';
    file.value = null;
    return;
  }
  if (!compressed.ok) {
    uploadStage.value = null;
    uploadError.value = compressed.error;
    file.value = null;
    return;
  }

  // 3. 上传到主进程落盘（主进程会二次校验 magic bytes 与大小）
  uploadStage.value = 'uploading';
  window.portraitbase.log('info', 'compress', `图片压缩 ${current.name}`, {
    originalSize: compressed.originalSize,
    originalWidth: compressed.originalWidth,
    originalHeight: compressed.originalHeight,
    size: compressed.size,
    width: compressed.width,
    height: compressed.height,
    quality: compressed.quality,
    ratio: `${((compressed.size / compressed.originalSize) * 100).toFixed(1)}%`
  });
  const result = await window.portraitbase.uploadImage({
    bytes: compressed.bytes,
    fileName: current.name,
    mimeType: 'image/jpeg',
    width: compressed.width,
    height: compressed.height
  });
  uploadStage.value = null;

  if (!result.ok) {
    uploadError.value = result.error;
    file.value = null;
    return;
  }

  uploadedPath.value = result.path;

  // 上传成功后自动发起 AI 预处理（清晰化 + 全身转半身 + 3:4），失败静默回退
  void runPrefetch(result.path);
}

// 发起 AI 预处理任务并轮询；失败时静默回退到仅展示压缩图
async function runPrefetch(inputPath: string) {
  prefetchState.value = 'running';
  prefetchTaskId.value = null;
  enhancedDataUrl.value = null;
  enhancedPath.value = null;
  prefetchError.value = null;

  // 先读取压缩上传图作为原图（对比组件 before）
  try {
    const orig = await window.portraitbase.readFileData(inputPath);
    originalDataUrl.value = orig.ok ? orig.dataUrl : null;
  } catch (err) {
    console.warn('[GeneratePage] 读取原图失败：', err);
  }

  try {
    const created = (await window.portraitbase.createTask({
      category: 'prefetch',
      templateId: 'prefetch-enhance',
      inputPath,
      params: {
        resolution: '2k',
        quality: 'high',
        prefetchPrompt: prefetchPrompt.value
      }
    })) as { id?: string; status?: string };

    if (!created?.id) {
      prefetchState.value = 'failed';
      prefetchError.value = '预处理任务创建失败';
      return;
    }
    prefetchTaskId.value = created.id;
    startPrefetchPolling();
  } catch (err) {
    console.warn('[GeneratePage] 预处理任务创建失败：', err);
    prefetchState.value = 'failed';
    prefetchError.value = err instanceof Error ? err.message : '预处理任务创建失败';
  }
}

function startPrefetchPolling() {
  stopPrefetchPolling();
  prefetchTimer = setTimeout(pollPrefetchOnce, 500);
}

async function pollPrefetchOnce() {
  const id = prefetchTaskId.value;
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
      if (prefetchState.value === 'running') startPrefetchPolling();
      return;
    }

    if (task.status === 'succeeded') {
      prefetchState.value = 'succeeded';
      if (task.outputPath) {
        enhancedPath.value = task.outputPath;
        const data = await window.portraitbase.readFileData(task.outputPath);
        enhancedDataUrl.value = data.ok ? data.dataUrl : null;
        // 当前会话新预处理成功 → 追加到素材库顶部并选中
        if (data.ok && !prefetchList.value.some((p) => p.id === task.id)) {
          prefetchList.value.unshift({
            id: task.id,
            path: task.outputPath,
            dataUrl: data.dataUrl,
            createdAt: new Date().toISOString()
          });
          selectedPrefetchId.value = task.id;
        }
      }
      stopPrefetchPolling();
      return;
    }
    if (task.status === 'failed') {
      prefetchState.value = 'failed';
      prefetchError.value = task.errorMessage || 'AI 预处理失败';
      stopPrefetchPolling();
      return;
    }
    if (prefetchState.value === 'running') startPrefetchPolling();
  } catch (err) {
    console.warn('[GeneratePage] 预处理轮询失败：', err);
    if (prefetchState.value === 'running') startPrefetchPolling();
  }
}

function stopPrefetchPolling() {
  if (prefetchTimer) {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
  }
}

// 重试预处理
function retryPrefetch() {
  const inputPath = uploadedPath.value;
  if (!inputPath) return;
  void runPrefetch(inputPath);
}

// 触发文件选择对话框替换当前图片
function triggerReplace() {
  replaceInputRef.value?.click();
}

// 「替换图片」原生 input 变化：把所选文件交给现有 onFileChange 流程
function onReplaceInput(e: Event) {
  const input = e.target as HTMLInputElement;
  const picked = input.files?.[0];
  if (picked) {
    file.value = picked;
    void onFileChange();
  }
  // 清空以便重复选择同一文件仍能触发 change
  input.value = '';
}

function onPaste(event: ClipboardEvent) {
  if (uploadStage.value || taskState.value === 'running' || isEditablePasteTarget(event.target)) return;
  const pasted = getImageFileFromPaste(event);
  if (!pasted) return;

  event.preventDefault();
  file.value = pasted;
  void onFileChange();
}

// 把字节数格式化为人类可读（B / KB / MB）
function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

async function runTask() {
  // 优先使用预处理增强后的图片，没有再回退到压缩上传图
  const inputPath = enhancedPath.value || uploadedPath.value;
  if (!inputPath || taskState.value === 'running') return;
  console.log('[GeneratePage] 生成输入图：', enhancedPath.value ? '预处理增强图' : '压缩上传图', inputPath);

  // 重置上一次结果（保留已生成的历史列表）
  stopPolling();
  taskState.value = 'running';
  taskId.value = null;
  generateError.value = null;

  const created = (await window.portraitbase.createTask({
    category: 'certificate',
    templateId: 'certificate-base',
    inputPath,
    params: {
      prompt: prompt.value,
      resolution: '2k',
      quality: 'high'
    }
  })) as { id?: string; status?: string };

  if (!created?.id) {
    taskState.value = 'failed';
    generateError.value = '任务创建失败';
    return;
  }
  taskId.value = created.id;
  startPolling();
}

// 轮询任务状态：每 0.5s 拉一次 listTasks，更新状态机
function startPolling() {
  stopPolling();
  const id = taskId.value;
  if (!id) return;
  pollTimer = setTimeout(pollOnce, 500);
}

async function pollOnce() {
  const id = taskId.value;
  if (!id) return;
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      status: string;
      outputPath?: string | null;
      errorMessage?: string | null;
    }>;
    const task = tasks.find((t) => t.id === id);
    if (!task) return; // 任务还未落库，继续轮询

    if (task.status === 'succeeded') {
      taskState.value = 'succeeded';
      if (task.outputPath && !results.value.some((r) => r.path === task.outputPath)) {
        const data = await window.portraitbase.readFileData(task.outputPath);
        if (data.ok) {
          results.value.push({ id: task.id, path: task.outputPath, dataUrl: data.dataUrl });
        }
      }
      stopPolling();
      return;
    }
    if (task.status === 'failed') {
      taskState.value = 'failed';
      generateError.value = task.errorMessage || '生成失败';
      stopPolling();
      return;
    }
    // pending / running → 继续轮询
    if (taskState.value === 'running') startPolling();
  } catch (err) {
    console.error('[GeneratePage] 轮询任务状态失败：', err);
    if (taskState.value === 'running') startPolling();
  }
}

function stopPolling() {
  if (pollTimer) {
    clearTimeout(pollTimer);
    pollTimer = null;
  }
}

async function revealLast() {
  const last = results.value[results.value.length - 1];
  if (last) await window.portraitbase.revealFile(last.path);
}

async function deleteResult(item: ResultItem) {
  if (!confirm('确定删除这张生成结果吗？删除后将同时移除历史记录与本地文件。')) return;
  const res = await window.portraitbase.deleteHistoryTask(item.id);
  if (!res.ok) {
    alert(res.error || '删除失败');
    return;
  }

  const idx = results.value.findIndex((entry) => entry.id === item.id);
  if (idx >= 0) results.value.splice(idx, 1);

  if (basePhotoPath.value === item.path) {
    basePhotoPath.value = null;
    try {
      await window.portraitbase.setSetting({ key: 'basePhotoPath', value: '' });
    } catch (err) {
      console.warn('[GeneratePage] 清除底片设置失败：', err);
      alert('结果已删除，但清除底片设置失败，请稍后在页面中重新设置底片。');
    }
  }
}

// 进入页面时读取历史已完成的证件照任务，填充到生成结果列表
async function loadHistoryResults() {
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      category: string;
      status: string;
      outputPath?: string | null;
      createdAt?: string;
    }>;
    // 仅取已成功的证件照任务，按时间正序（旧 → 新）排列，与生成时 push 顺序一致
    const done = tasks
      .filter((t) => t.category === 'certificate' && t.status === 'succeeded' && t.outputPath)
      .sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));

    for (const t of done) {
      const data = await window.portraitbase.readFileData(t.outputPath!);
      if (data.ok && !results.value.some((r) => r.path === t.outputPath)) {
        results.value.push({ id: t.id, path: t.outputPath!, dataUrl: data.dataUrl });
      }
    }
  } catch (err) {
    console.warn('[GeneratePage] 读取历史结果失败：', err);
  }
}

// 读取当前底片路径（持久化在 settings 表）
async function loadBasePhoto() {
  try {
    const val = await window.portraitbase.getSetting('basePhotoPath');
    basePhotoPath.value = val && val.trim() ? val.trim() : null;
  } catch (err) {
    console.warn('[GeneratePage] 读取底片设置失败：', err);
  }
}

// 进入页面时加载所有历史 succeeded 预处理结果（跨会话素材库）
async function loadPrefetchList() {
  try {
    const tasks = (await window.portraitbase.listTasks()) as Array<{
      id: string;
      category: string;
      status: string;
      outputPath?: string | null;
      createdAt?: string;
    }>;
    // 仅取已成功的预处理任务，按时间倒序（新 → 旧）
    const done = tasks
      .filter((t) => t.category === 'prefetch' && t.status === 'succeeded' && t.outputPath)
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    for (const t of done) {
      const data = await window.portraitbase.readFileData(t.outputPath!);
      if (data.ok && !prefetchList.value.some((p) => p.path === t.outputPath)) {
        prefetchList.value.push({
          id: t.id,
          path: t.outputPath!,
          dataUrl: data.dataUrl,
          createdAt: t.createdAt || new Date().toISOString()
        });
      }
    }
  } catch (err) {
    console.warn('[GeneratePage] 读取预处理素材失败：', err);
  }
}

// 选中某张预处理素材：切换中间预览 + 设为生成输入
function selectPrefetch(item: PrefetchItem) {
  selectedPrefetchId.value = item.id;
  enhancedPath.value = item.path;
  enhancedDataUrl.value = item.dataUrl;
  // 注意：originalDataUrl 不在此处改动。
  // - 当前会话刚上传并预处理：originalDataUrl 有值 → 中间走 BeforeAfterSlider 对比
  // - 选中历史项（originalDataUrl 为空）→ 中间走「单图预览」分支
}

// 删除某张预处理素材：清库 + 清文件
async function deletePrefetch(item: PrefetchItem) {
  if (!confirm('确定删除这张预处理素材吗？将同时移除本地文件与记录。')) return;
  const res = await window.portraitbase.deleteHistoryTask(item.id);
  if (!res.ok) {
    alert(res.error || '删除失败');
    return;
  }
  const idx = prefetchList.value.findIndex((p) => p.id === item.id);
  if (idx >= 0) prefetchList.value.splice(idx, 1);
  // 删除的是当前选中项 → 重置选中与生成输入
  if (selectedPrefetchId.value === item.id) {
    selectedPrefetchId.value = null;
    enhancedPath.value = null;
    enhancedDataUrl.value = null;
  }
}

// 设为底片 / 取消底片（全局唯一）
async function toggleBase(path: string) {
  if (basePhotoPath.value === path) {
    await window.portraitbase.setSetting({ key: 'basePhotoPath', value: '' });
    basePhotoPath.value = null;
  } else {
    await window.portraitbase.setSetting({ key: 'basePhotoPath', value: path });
    basePhotoPath.value = path;
  }
}

// 进入页面时读取已保存的提示词模板（settings 表），覆盖默认值并重算 prompt
async function loadPromptTemplates() {
  try {
    const [certVal, preVal] = await Promise.all([
      window.portraitbase.getSetting(SETTING_KEY_CERTIFICATE),
      window.portraitbase.getSetting(SETTING_KEY_PREFETCH)
    ]);
    if (certVal && certVal.trim()) certificatePromptTemplate.value = certVal;
    if (preVal && preVal.trim()) prefetchPrompt.value = preVal;
    // 模板可能被覆盖，重算下方 prompt 输入框（占位符替换）
    prompt.value = buildDefaultPrompt();
  } catch (err) {
    console.warn('[GeneratePage] 读取提示词模板失败：', err);
  }
}

// ---- 提示词模板编辑弹窗 ----
const promptModalOpen = ref(false);
const modalSaving = ref(false);
const modalError = ref<string | null>(null);
// 弹窗内编辑用局部 ref，取消不污染主状态
const modalCertificateTemplate = ref('');
const modalPrefetchPrompt = ref('');

// 打开弹窗：把当前生效的模板拷到局部 ref
function openPromptModal() {
  modalCertificateTemplate.value = certificatePromptTemplate.value;
  modalPrefetchPrompt.value = prefetchPrompt.value;
  modalError.value = null;
  promptModalOpen.value = true;
}

// 恢复默认：把局部 ref 重置为权威默认（不直接保存，需点保存才落库）
function resetModalToDefault() {
  modalCertificateTemplate.value = DEFAULT_CERTIFICATE_PROMPT_TEMPLATE;
  modalPrefetchPrompt.value = DEFAULT_PREFETCH_PROMPT;
  modalError.value = null;
}

// 保存：写 settings → 同步主 ref → 重算 prompt → 关闭
async function savePromptModal() {
  modalSaving.value = true;
  modalError.value = null;
  try {
    const certVal = modalCertificateTemplate.value;
    const preVal = modalPrefetchPrompt.value;
    await Promise.all([
      window.portraitbase.setSetting({ key: SETTING_KEY_CERTIFICATE, value: certVal }),
      window.portraitbase.setSetting({ key: SETTING_KEY_PREFETCH, value: preVal })
    ]);
    certificatePromptTemplate.value = certVal;
    prefetchPrompt.value = preVal;
    prompt.value = buildDefaultPrompt();
    promptModalOpen.value = false;
  } catch (err) {
    modalError.value = err instanceof Error ? err.message : '保存失败';
  } finally {
    modalSaving.value = false;
  }
}

onMounted(() => {
  document.addEventListener('paste', onPaste);
  void loadHistoryResults();
  void loadBasePhoto();
  void loadPromptTemplates();
  void loadPrefetchList();
});

onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
  stopPolling();
  stopPrefetchPolling();
});
</script>

<style scoped>
.content {
  display: grid;
  grid-template-columns: var(--prefetch-w) minmax(0, 1fr) var(--panel-w);
  gap: 0;
  height: 100%;
  min-height: 0;
}

.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-xl);
  min-width: 0;
  padding: var(--content-padding-right);
  padding-left: var(--content-padding-left);
  overflow: auto;
}

/* 左侧预处理素材库面板 */
.prefetch-panel {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  background: var(--color-bg-panel);
  border-right: 1px solid var(--color-border-subtle);
}

.prefetch-title {
  flex: none;
  padding: var(--panel-padding) var(--space-md) var(--space-sm);
  color: var(--color-text-label);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}

.prefetch-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  padding: 0 var(--space-md) var(--space-md);
}

.prefetch-item {
  position: relative;
  flex: none;
  cursor: pointer;
}

.prefetch-item:focus-visible {
  outline: 2px solid var(--color-accent-primary);
  outline-offset: 3px;
  border-radius: var(--radius-md);
}

.prefetch-thumb {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  display: block;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

/* 选中态：紫色高亮边框（复用 TemplatePage 选中样式模式） */
.prefetch-item.active .prefetch-thumb {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 2px var(--color-accent-primary), 0 0 18px rgba(147, 51, 234, 0.35);
}

/* hover 删除按钮（复用 .result-action 视觉模式） */
.prefetch-del {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: rgba(16, 5, 27, 0.78);
  color: #fff;
  cursor: pointer;
  opacity: 0;
  transition: background 0.15s ease, opacity 0.2s ease, transform 0.15s ease;
}

.prefetch-item:hover .prefetch-del,
.prefetch-item:focus-within .prefetch-del {
  opacity: 1;
}

.prefetch-del:hover {
  background: var(--color-error);
  transform: translateY(-1px);
}

.prefetch-empty {
  flex: none;
  padding: var(--space-lg) var(--space-sm);
  border-radius: var(--radius-md);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  text-align: center;
  line-height: 1.5;
}

.photo-card {
  width: 100%;
  max-width: 384px;
  transition: width 0.25s ease;
}

.replace-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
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

.prompt-input {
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

.prompt-input:focus {
  outline: none;
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border);
}

.prompt-input::placeholder {
  color: var(--color-text-placeholder);
}

/* 提示词分组标题：左侧文案 + 右侧编辑按钮 */
.prompt-group-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.prompt-edit-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 8px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  transition: border-color 0.15s ease, color 0.15s ease;
}

.prompt-edit-btn:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-primary);
}

.prompt-edit-btn .edit-icon {
  width: 12px;
  height: 12px;
  flex: none;
}

/* 弹窗内提示词编辑区 */
.modal-prompt-body {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.modal-prompt-section {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.modal-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.placeholder-hint {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  line-height: 1.6;
}

.placeholder-hint code {
  padding: 1px 5px;
  border-radius: var(--radius-sm);
  background: var(--color-bg-card);
  color: var(--color-accent-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 11px;
}

.modal-prompt-input {
  min-height: 120px;
  resize: vertical;
}

.modal-error {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: rgba(220, 38, 38, 0.12);
  color: var(--color-error);
  font-size: var(--font-size-sm);
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
}

.modal-footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

/* 生成结果区：横向滚动列表 */
.result-section {
  width: 100%;
  max-width: 720px;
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

.reveal-btn .replace-icon {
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
  width: 150px;
  cursor: zoom-in;
}

.result-item:focus-visible {
  outline: 2px solid var(--color-accent-primary);
  outline-offset: 3px;
  border-radius: var(--radius-md);
}

/* 底部渐变遮罩 + 操作（hover 时显现） */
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
  opacity: 0;
  transition: opacity 0.2s ease;
}

.result-item:hover .result-overlay {
  opacity: 1;
}

.base-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(255, 255, 255, 0.3);
  background: rgba(0, 0, 0, 0.5);
  color: #fff;
  font-size: var(--font-size-xs);
  transition: background 0.15s ease, border-color 0.15s ease;
}

.base-btn:hover {
  border-color: var(--color-accent-primary);
}

.base-btn.active {
  background: var(--color-accent-primary);
  border-color: var(--color-accent-primary);
}

.base-btn .badge-icon {
  width: 12px;
  height: 12px;
}

.result-actions {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.2s ease;
}

.result-item:hover .result-actions,
.result-item:focus-within .result-actions {
  opacity: 1;
}

.result-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  background: rgba(16, 5, 27, 0.78);
  color: #fff;
  cursor: pointer;
  transition: background 0.15s ease, transform 0.15s ease;
}

.result-action:hover {
  transform: translateY(-1px);
}

.result-action-preview:hover {
  background: var(--color-accent-primary);
}

.result-action-delete:hover {
  background: var(--color-error);
}

.result-action .icon,
.result-action [class*='i-lucide'],
.result-action-icon {
  width: 14px;
  height: 14px;
}

/* 左上角底片徽标 */
.base-badge {
  position: absolute;
  top: 6px;
  left: 6px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.4);
}

.result-image {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

.result-loading,
.result-error,
.result-empty {
  flex: none;
  width: 150px;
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

/* 上传引导：建议 / 避免 两组，渲染在上传区 description 插槽内 */
.upload-tips {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
}

/* 放大上传区图标（通过 leading 插槽渲染的 UIcon） */
.upload-cloud-icon {
  width: 20px;
  height: 20px;
  font-size: 20px;
  color: var(--color-accent-primary);
}

.tips-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.tips-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-semibold);
  flex: none;
}

.tips-label.pass {
  color: var(--color-success);
}

.tips-label.warn {
  color: var(--color-warning, #f59e0b);
}

.tips-tag {
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 10px;
  border-radius: var(--radius-sm);
  font-size: var(--font-size-xs);
  border: 1px solid transparent;
}

.tips-tag.pass {
  background: rgba(16, 185, 129, 0.12);
  color: var(--color-success);
  border-color: rgba(16, 185, 129, 0.25);
}

.tips-tag.warn {
  background: rgba(245, 158, 11, 0.1);
  color: var(--color-warning, #f59e0b);
  border-color: rgba(245, 158, 11, 0.25);
}

.badge-icon {
  width: 14px;
  height: 14px;
  flex: none;
}

.progress-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin-top: 14px;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

/* 占位/加载/预览框：3:4 比例容器，与上传区一致 */
.photo-frame {
  width: 100%;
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

.photo-preview {
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
}

/* 预处理中：原图保留，上方叠加半透明 loading 遮罩 */
.photo-overlay {
  position: relative;
  width: 100%;
}

.photo-loading-mask {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-lg);
  background: rgba(5, 0, 16, 0.55);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: #fff;
  font-size: var(--font-size-sm);
}

/* 预处理失败：原图保留，上方叠加错误信息与重试按钮 */
.photo-error-mask {
  position: absolute;
  inset: 0;
  border-radius: var(--radius-lg);
  background: rgba(5, 0, 16, 0.65);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 16px;
  text-align: center;
  color: #fff;
  font-size: var(--font-size-sm);
}

.photo-error-mask .error-text {
  color: #fff;
  max-width: 90%;
  word-break: break-word;
  line-height: 1.5;
}

.photo-error-mask .badge-icon {
  width: 20px;
  height: 20px;
  color: var(--color-error);
}

.retry-btn {
  margin-top: 4px;
  padding: 6px 18px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-accent-primary);
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.retry-btn:hover {
  opacity: 0.85;
}

.error-frame {
  color: var(--color-error);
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

.spark,
.download-icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.right-panel {
  height: 100%;
  padding: var(--panel-padding);
  display: flex;
  flex-direction: column;
  gap: var(--space-xl);
  background: var(--color-bg-panel);
  border-left: 1px solid var(--color-border-subtle);
}

.group-title {
  color: var(--color-text-label);
  font-size: var(--font-size-sm);
  margin-bottom: 14px;
}

.spec-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--space-md);
}

.spec-card,
.color-card {
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-primary);
  padding: var(--space-md) 10px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 48px;
}

.spec-card.active,
.color-card.active {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border), 0 0 18px rgba(147, 51, 234, 0.25);
}

/* 规格卡片更紧凑 */
.spec-card {
  padding: var(--space-sm) 8px;
  min-height: 38px;
}

.spec-name {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
}

.spec-size {
  margin-top: 2px;
  font-size: 10px;
  color: var(--color-text-placeholder);
}

.color-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-md);
}

.outfit-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-md);
}

.outfit-card {
  height: 36px;
  padding: 0 14px;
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

.outfit-card.active {
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border), 0 0 18px rgba(147, 51, 234, 0.25);
}

.outfit-input {
  width: 100%;
  margin-top: var(--space-md);
  height: 36px;
  padding: 0 12px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-input);
  background: var(--color-bg-input);
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  font-family: inherit;
  transition: border-color 0.15s ease;
}

.outfit-input:focus {
  outline: none;
  border-color: var(--color-accent-primary);
  box-shadow: 0 0 0 1px var(--color-accent-border);
}

.outfit-input::placeholder {
  color: var(--color-text-placeholder);
}

.color-card {
  height: 48px;
  flex-direction: row;
  gap: 10px;
}

.swatch {
  width: 18px;
  height: 18px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px var(--color-border-input);
}

.color-name {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.generate-btn {
  height: 48px;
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

.foot-note {
  margin-top: 16px;
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
}

@media (max-width: 1200px) {
  .content {
    grid-template-columns: 1fr;
  }

  .prefetch-panel {
    display: none;
  }

  .photo-card,
  .result-section {
    max-width: min(720px, 100%);
  }
}
</style>
