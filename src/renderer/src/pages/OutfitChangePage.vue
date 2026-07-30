<template>
  <section class="page">
    <header><WorkshopToolNav /></header>
    <div class="layout">
      <div>
        <UFileUpload
          v-if="!preview"
          v-model="file"
          :accept="ACCEPTED_IMAGE_TYPES"
          label="拖拽、粘贴或点击上传人物照片"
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
          <img :src="preview" alt="人物照片" />
          <button @click="reset">重新选择</button>
        </div>
        <div class="templates">
          <button v-for="item in templates" :key="item.id" :class="{ active: selectedId === item.id }" @click="selectedId = item.id">
            <strong>{{ item.name }}</strong>
            <span>{{ item.category }}</span>
          </button>
        </div>
      </div>
      <aside class="panel">
        <label>补充要求（可选）</label>
        <UTextarea v-model="supplement" :maxlength="300" :rows="5" placeholder="例如白色衬衫、正式商务、不要领带" />
        <p class="count">{{ supplement.length }} / 300</p>
        <UButton block :loading="running" :disabled="!path || !selectedId || running" @click="generate">生成换装效果</UButton>
        <p v-if="error" class="error">{{ error }}</p>
        <img v-if="result" :src="result" class="result" alt="换装结果" />
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';
import { compressImage, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';

type Template = { id: string; name: string; category: string; featureType?: string; enabled: number };

const file = ref<File | null>(null);
const path = ref('');
const preview = ref('');
const templates = ref<Template[]>([]);
const selectedId = ref('');
const supplement = ref('');
const running = ref(false);
const error = ref('');
const result = ref('');
const taskId = ref('');

watch(file, (value) => {
  if (value) void upload(value);
});

async function load() {
  const config = await window.portraitbase.listConfig();
  templates.value = ((config.templates || []) as Template[]).filter((item) => item.featureType === 'outfit' && item.enabled !== 0);
}

async function upload(value: File) {
  await reset();
  const valid = await validateImage(value);
  if (!valid.ok) {
    error.value = valid.error;
    return;
  }
  const data = await compressImage(value, 1024);
  if (!data.ok) {
    error.value = data.error;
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
    error.value = res.error;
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

async function generate() {
  if (!path.value || !selectedId.value) return;
  running.value = true;
  error.value = '';
  const res = await window.portraitbase.createTask({
    category: 'workshop-outfit-change',
    templateId: selectedId.value,
    inputPath: path.value,
    params: { supplement: supplement.value }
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
    error.value = task?.errorMessage || '生成失败';
    return;
  }
  const data = await window.portraitbase.readFileData(task.outputPath);
  if (data.ok) result.value = data.dataUrl;
}

onMounted(() => {
  document.addEventListener('paste', onPaste);
  void load();
});

onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
  void reset();
});
</script>

<style scoped>
.page{height:100%;padding:var(--content-padding-right);padding-left:var(--content-padding-left);display:flex;flex-direction:column;gap:var(--space-xl)}.layout{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:var(--space-xl)}.uploader,.preview{width:min(100%,520px)}.upload-icon{width:24px;height:24px;color:var(--color-accent-primary)}.upload-desc{color:var(--color-text-secondary);font-size:var(--font-size-sm)}.preview img,.result{max-width:100%;max-height:460px;display:block;border-radius:var(--radius-lg)}.preview button{margin-top:var(--space-sm)}.templates{display:flex;flex-wrap:wrap;gap:var(--space-sm);margin-top:var(--space-md)}.templates button{min-width:130px;display:flex;flex-direction:column;gap:var(--space-xs);padding:var(--space-md);border:1px solid var(--color-border-default);border-radius:var(--radius-md);background:var(--color-bg-card);color:var(--color-text-primary);text-align:left;cursor:pointer}.templates button.active{border-color:var(--color-accent-primary);box-shadow:0 0 0 1px var(--color-accent-primary)}.templates span,.count{color:var(--color-text-hint);font-size:var(--font-size-xs)}.panel{display:flex;flex-direction:column;gap:var(--space-md);padding:var(--space-md);background:var(--color-bg-panel);border-radius:var(--radius-lg);color:var(--color-text-secondary);font-size:var(--font-size-sm)}.count{margin:calc(var(--space-sm)*-1) 0 0;text-align:right}.error{margin:0;color:var(--color-error)}@media(max-width:1080px){.layout{grid-template-columns:1fr}}
</style>
