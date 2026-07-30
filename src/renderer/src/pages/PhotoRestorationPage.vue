<template>
  <section class="page">
    <header><WorkshopToolNav /></header>
    <div class="layout">
      <div>
        <UFileUpload
          v-if="!preview"
          v-model="file"
          :accept="ACCEPTED_IMAGE_TYPES"
          label="拖拽、粘贴或点击上传待修复照片"
          variant="area"
          :multiple="false"
          :file-delete="false"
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
        <div v-else class="preview">
          <img :src="preview" alt="待修复照片" />
          <button @click="reset">重新选择</button>
        </div>
        <p v-if="uploadError" class="error">{{ uploadError }}</p>
      </div>
      <aside class="panel">
        <div class="switch">
          <button :class="{ active: mode === 'old-photo-restoration' }" @click="mode = 'old-photo-restoration'; light = false">旧照片修复</button>
          <button :class="{ active: mode === 'photo-enhancement' }" @click="mode = 'photo-enhancement'">普通照片增强</button>
        </div>
        <div v-if="mode === 'old-photo-restoration'" class="option-section">
          <div class="option-group">
            <span class="option-label">修复模式</span>
            <div class="option-switch">
              <button :class="{ active: repairModes.includes('colorize') }" @click="toggleRepairMode('colorize')">黑白上色</button>
              <button :class="{ active: repairModes.includes('scratch-denoise') }" @click="toggleRepairMode('scratch-denoise')">去噪划痕</button>
            </div>
          </div>
          <div class="option-group">
            <span class="option-label">降噪等级</span>
            <div class="level-row">
              <button :class="{ active: denoiseLevel === 'light' }" @click="denoiseLevel = 'light'">轻度</button>
              <button :class="{ active: denoiseLevel === 'medium' }" @click="denoiseLevel = 'medium'">中度</button>
              <button :class="{ active: denoiseLevel === 'deep' }" @click="denoiseLevel = 'deep'">深度</button>
            </div>
          </div>
        </div>
        <div v-if="mode === 'photo-enhancement'" class="enhancement-card" :class="{ active: light }">
          <UCheckbox
            v-model="light"
            label="轻度人像优化"
            description="轻度皮肤美白、轻度磨皮，并自然改善肤色与面部观感，保持本人特征。"
            color="primary"
            size="md"
            :ui="{
              root: 'items-start',
              label: '!text-[var(--color-text-primary)] !font-medium',
              description: '!text-[var(--color-text-tertiary)]'
            }"
          />
        </div>
        <UButton block :loading="running" :disabled="!path || running" @click="generate">开始修复</UButton>
        <p v-if="error" class="error">{{ error }}</p>
        <img v-if="result" :src="result" class="result" alt="修复结果" />
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';
import { compressImage, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';

const file = ref<File | null>(null);
const path = ref('');
const preview = ref('');
const uploadError = ref('');
const error = ref('');
const result = ref('');
type RepairMode = 'colorize' | 'scratch-denoise';

const mode = ref<'old-photo-restoration' | 'photo-enhancement'>('old-photo-restoration');
const repairModes = ref<RepairMode[]>(['colorize']);
const denoiseLevel = ref<'light' | 'medium' | 'deep'>('medium');
const light = ref(false);
const running = ref(false);
const taskId = ref('');

watch(file, (value) => {
  if (value) void upload(value);
});

async function upload(value: File) {
  await reset();
  const valid = await validateImage(value);
  if (!valid.ok) {
    uploadError.value = valid.error;
    return;
  }
  const data = await compressImage(value, 1024);
  if (!data.ok) {
    uploadError.value = data.error;
    return;
  }
  const res = await window.portraitbase.uploadImage({
    bytes: data.bytes,
    fileName: value.name,
    mimeType: 'image/jpeg',
    width: data.width,
    height: data.height
  });
  if (!res.ok) {
    uploadError.value = res.error;
    return;
  }
  path.value = res.path;
  preview.value = URL.createObjectURL(new Blob([data.bytes as BlobPart], { type: 'image/jpeg' }));
}

async function reset() {
  if (preview.value) URL.revokeObjectURL(preview.value);
  if (path.value) await window.portraitbase.deleteUpload(path.value);
  path.value = '';
  preview.value = '';
  result.value = '';
  error.value = '';
}

function onPaste(event: ClipboardEvent) {
  if (running.value || isEditablePasteTarget(event.target)) return;
  const pasted = getImageFileFromPaste(event);
  if (!pasted) return;

  event.preventDefault();
  file.value = pasted;
}

function toggleRepairMode(value: RepairMode) {
  if (repairModes.value.includes(value)) {
    if (repairModes.value.length === 1) return;
    repairModes.value = repairModes.value.filter((item) => item !== value);
    return;
  }
  repairModes.value = [...repairModes.value, value];
}

async function generate() {
  if (!path.value) return;
  running.value = true;
  error.value = '';
  const res = await window.portraitbase.createTask({
    category: 'workshop-photo-restoration',
    templateId: '',
    inputPath: path.value,
    params: {
      mode: mode.value,
      lightPortraitEnhancement: light.value,
      repairModes: mode.value === 'old-photo-restoration' ? repairModes.value : undefined,
      denoiseLevel: mode.value === 'old-photo-restoration' ? denoiseLevel.value : undefined
    }
  }) as { id?: string; error?: string };
  if (!res.id) {
    running.value = false;
    error.value = res.error || '任务创建失败';
    return;
  }
  taskId.value = res.id;
  void poll();
}

async function poll() {
  const tasks = await window.portraitbase.listTasks() as Array<{ id: string; status: string; outputPath?: string; errorMessage?: string }>;
  const task = tasks.find((item) => item.id === taskId.value);
  if (!task || task.status === 'pending' || task.status === 'running') {
    window.setTimeout(poll, 1500);
    return;
  }
  running.value = false;
  if (task.status !== 'succeeded' || !task.outputPath) {
    error.value = task?.errorMessage || '修复失败';
    return;
  }
  const data = await window.portraitbase.readFileData(task.outputPath);
  if (data.ok) result.value = data.dataUrl;
}

onMounted(() => {
  document.addEventListener('paste', onPaste);
});

onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
  void reset();
});
</script>

<style scoped>
.page{height:100%;padding:var(--content-padding-right);padding-left:var(--content-padding-left);display:flex;flex-direction:column;gap:var(--space-xl)}.layout{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:var(--space-xl)}.uploader,.preview{width:min(100%,520px)}.upload-icon{width:24px;height:24px;color:var(--color-accent-primary)}.upload-desc{color:var(--color-text-secondary);font-size:var(--font-size-sm)}.preview img,.result{max-width:100%;max-height:520px;display:block;border-radius:var(--radius-lg)}.preview button{margin-top:var(--space-sm)}.panel{display:flex;flex-direction:column;gap:var(--space-md);padding:var(--space-md);background:var(--color-bg-panel);border:1px solid var(--color-border-subtle);border-radius:var(--radius-lg)}.switch,.option-switch,.level-row{display:flex;padding:var(--space-xs);gap:var(--space-xs);background:var(--color-bg-input);border-radius:var(--radius-md)}.switch button,.option-switch button,.level-row button{border:0;padding:var(--space-sm);background:transparent;color:var(--color-text-secondary);border-radius:var(--radius-sm);cursor:pointer}.switch button{flex:1}.level-row button{flex:1}.switch button.active,.option-switch button.active,.level-row button.active{background:var(--color-accent-primary);color:var(--ui-text-inverted)}.option-section{display:flex;flex-direction:column;gap:var(--space-md);padding:var(--space-md);background:var(--color-bg-card);border:1px solid var(--color-border-default);border-radius:var(--radius-lg)}.option-group{display:flex;flex-direction:column;gap:var(--space-sm)}.option-label{color:var(--color-text-secondary);font-size:var(--font-size-sm);font-weight:var(--font-weight-medium)}.option-switch button{flex:1}.enhancement-card{display:flex;flex-direction:column;gap:var(--space-sm);padding:var(--space-md);background:var(--color-bg-card);border:1px solid var(--color-border-default);border-radius:var(--radius-lg);transition:border-color .2s ease,background-color .2s ease}.enhancement-card.active{background:var(--color-accent-bg);border-color:var(--color-accent-border)}.error{color:var(--color-error);font-size:var(--font-size-sm)}@media(max-width:1080px){.layout{grid-template-columns:1fr}}
</style>
