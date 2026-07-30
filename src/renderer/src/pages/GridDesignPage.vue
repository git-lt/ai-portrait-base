<template>
  <section class="page">
    <header><WorkshopToolNav /></header>
    <div class="layout">
      <div class="library">
        <h2>{{ config.title }}</h2>
        <p class="hint">选择人像底片，再按顺序选择最多 {{ config.max }} 个模板</p>
        <div class="base-list">
          <button v-for="item in baseItems" :key="item.path" class="base-card" :class="{ active: inputPath === item.path }" @click="inputPath = item.path">
            <img :src="item.dataUrl" alt="人像底片" />
          </button>
          <p v-if="!baseItems.length" class="hint">请先前往证件照页生成人像底片</p>
        </div>
        <div class="categories">
          <button v-for="category in categories" :key="category" :class="{ active: activeCategory === category }" @click="activeCategory = category">{{ category }}</button>
        </div>
        <div class="grid">
          <button v-for="template in visibleTemplates" :key="template.id" class="template-card" :class="{ active: selectedIds.includes(template.id), disabled: atLimit && !selectedIds.includes(template.id) }" :disabled="atLimit && !selectedIds.includes(template.id)" @click="toggle(template.id)">
            <span v-if="selectedIds.includes(template.id)" class="order">{{ selectedIds.indexOf(template.id) + 1 }}</span>
            <img v-if="template.coverDataUrl" class="template-image" :src="template.coverDataUrl" :alt="`${template.name}模板图`" />
            <span class="template-name">{{ template.name }}</span>
            <span class="template-tags">{{ template.tags.join(' · ') }}</span>
          </button>
        </div>
      </div>
      <aside class="panel">
        <p class="selection">已选 {{ selectedIds.length }} / {{ config.max }}</p>
        <ol v-if="selectedTemplates.length" class="queue"><li v-for="template in selectedTemplates" :key="template.id">{{ template.name }}</li></ol>
        <p class="hint">{{ config.gridSpec }} 宫格图会按当前顺序从左到右、从上到下生成。</p>
        <UButton block :loading="running" :disabled="!inputPath || !selectedIds.length || running" @click="generate">生成{{ config.title }}</UButton>
        <p v-if="error" class="error">{{ error }}</p>
        <div v-if="resultUrl" class="result"><img :src="resultUrl" alt="生成结果" /><div><UButton size="xs" variant="soft" @click="reveal">定位文件</UButton><UButton size="xs" color="error" variant="ghost" @click="removeResult">删除</UButton></div></div>
      </aside>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute } from 'vue-router';
import WorkshopToolNav from '../components/WorkshopToolNav.vue';

type Template = { id: string; featureType?: string; category: string; name: string; prompt: string; tags: string; sampleImages?: string; coverImage?: string | null; enabled: number };
type Item = { path: string; dataUrl: string };
const route = useRoute();
const config = computed(() => route.name === 'emoji-pack'
  ? { title: '表情包设计', feature: 'emoji-pack', max: 9, gridSpec: '3×3', category: 'workshop-emoji-grid' }
  : route.name === 'avatar'
    ? { title: '头像设计', feature: 'avatar', max: 6, gridSpec: '2×3', category: 'workshop-avatar-grid' }
    : { title: '发型设计', feature: 'hairstyle', max: 6, gridSpec: '2×3', category: 'workshop-hairstyle-grid' });
const templates = ref<Array<Template & { tags: string[]; coverDataUrl: string | null }>>([]);
const baseItems = ref<Item[]>([]);
const inputPath = ref<string | null>(null);
const selectedIds = ref<string[]>([]);
const activeCategory = ref('全部');
const running = ref(false);
const error = ref('');
const taskId = ref('');
const resultPath = ref('');
const resultUrl = ref('');
let loadVersion = 0;
let pollVersion = 0;
const categories = computed(() => ['全部', ...Array.from(new Set(templates.value.map((item) => item.category)))]);
const visibleTemplates = computed(() => activeCategory.value === '全部' ? templates.value : templates.value.filter((item) => item.category === activeCategory.value));
const selectedTemplates = computed(() => selectedIds.value.map((id) => templates.value.find((item) => item.id === id)).filter(Boolean) as Array<Template & { tags: string[] }>);
const atLimit = computed(() => selectedIds.value.length >= config.value.max);

function parseTags(value: string) { try { const parsed = JSON.parse(value); return Array.isArray(parsed) ? parsed.map(String) : []; } catch { return []; } }
function getCoverPath(template: Template) {
  if (template.coverImage) return template.coverImage;
  try {
    const samples = JSON.parse(template.sampleImages || '[]') as unknown[];
    return typeof samples[0] === 'string' ? samples[0] : null;
  } catch {
    return null;
  }
}
function toggle(id: string) { const index = selectedIds.value.indexOf(id); if (index >= 0) selectedIds.value.splice(index, 1); else if (!atLimit.value) selectedIds.value.push(id); }
async function load() {
  const version = ++loadVersion;
  const feature = config.value.feature;
  const [raw, tasks] = await Promise.all([window.portraitbase.listConfig(), window.portraitbase.listTasks()]);
  if (version !== loadVersion) return;
  const templateRows = ((raw.templates || []) as Template[]).filter((item) => item.featureType === feature && item.enabled !== 0);
  const loadedTemplates = await Promise.all(templateRows.map(async (template) => {
    const coverPath = getCoverPath(template);
    if (!coverPath) return { ...template, tags: parseTags(template.tags), coverDataUrl: null };
    try {
      const data = await window.portraitbase.readFileData(coverPath);
      return { ...template, tags: parseTags(template.tags), coverDataUrl: data.ok ? data.dataUrl : null };
    } catch {
      return { ...template, tags: parseTags(template.tags), coverDataUrl: null };
    }
  }));
  if (version !== loadVersion) return;
  templates.value = loadedTemplates;
  const done = (tasks as Array<{ category: string; status: string; outputPath?: string }>).filter((task) => task.category === 'certificate' && task.status === 'succeeded' && task.outputPath).slice(0, 6);
  const items = (await Promise.all(done.map(async (task) => { const data = await window.portraitbase.readFileData(task.outputPath!); return data.ok ? { path: task.outputPath!, dataUrl: data.dataUrl } : null; }))).filter(Boolean) as Item[];
  if (version !== loadVersion) return;
  baseItems.value = items;
  inputPath.value = baseItems.value[0]?.path || null;
}
async function generate() {
  if (!inputPath.value || !selectedIds.value.length) return;
  running.value = true; error.value = ''; resultUrl.value = '';
  const created = await window.portraitbase.createTask({ category: config.value.category, templateId: '', inputPath: inputPath.value, params: { templateIds: selectedIds.value } }) as { id?: string; error?: string };
  if (!created.id) { running.value = false; error.value = created.error || '任务创建失败'; return; }
  taskId.value = created.id;
  await poll(++pollVersion);
}
async function poll(version: number) {
  if (version !== pollVersion) return;
  const tasks = await window.portraitbase.listTasks() as Array<{ id: string; status: string; outputPath?: string; errorMessage?: string }>;
  if (version !== pollVersion) return;
  const task = tasks.find((item) => item.id === taskId.value);
  if (!task || task.status === 'pending' || task.status === 'running') { window.setTimeout(() => { void poll(version); }, 1500); return; }
  running.value = false;
  if (task.status !== 'succeeded' || !task.outputPath) { error.value = task?.errorMessage || '生成失败'; return; }
  resultPath.value = task.outputPath;
  const data = await window.portraitbase.readFileData(task.outputPath); if (data.ok) resultUrl.value = data.dataUrl;
}
async function reveal() { if (resultPath.value) await window.portraitbase.revealFile(resultPath.value); }
async function removeResult() { if (!taskId.value || !confirm('确定删除该结果图吗？')) return; await window.portraitbase.deleteHistoryTask(taskId.value); resultUrl.value = ''; resultPath.value = ''; taskId.value = ''; }
function resetFeatureState() {
  pollVersion += 1;
  templates.value = [];
  baseItems.value = [];
  inputPath.value = null;
  selectedIds.value = [];
  activeCategory.value = '全部';
  running.value = false;
  error.value = '';
  taskId.value = '';
  resultPath.value = '';
  resultUrl.value = '';
}
watch(() => config.value.feature, () => {
  resetFeatureState();
  void load();
});
onMounted(load);
</script>

<style scoped>
.page{height:100%;padding:var(--content-padding-right);padding-left:var(--content-padding-left);display:flex;flex-direction:column;gap:var(--space-xl)} .layout{display:grid;grid-template-columns:minmax(0,1fr) 360px;gap:var(--space-xl);min-height:0}.library{min-width:0;overflow:auto}.library h2{margin:0;color:var(--color-text-primary);font-size:var(--font-size-lg)}.hint{color:var(--color-text-secondary);font-size:var(--font-size-sm)}.base-list,.grid{display:flex;gap:var(--space-sm);flex-wrap:wrap}.base-list{padding-inline:var(--space-xs)}.base-card{width:72px;height:92px;padding:0;border:1px solid var(--color-border-default);border-radius:var(--radius-sm);overflow:hidden;background:var(--color-bg-card);cursor:pointer}.base-card.active{box-shadow:0 0 0 2px var(--color-accent-primary)}.base-card img{width:100%;height:100%;object-fit:cover}.categories{display:flex;gap:var(--space-xs);margin:var(--space-md) 0}.categories button{border:0;border-radius:var(--radius-sm);padding:4px var(--space-sm);background:var(--color-bg-input);color:var(--color-text-secondary);cursor:pointer}.categories button.active{background:var(--color-accent-primary);color:#fff}.template-card{position:relative;width:150px;min-height:90px;padding:var(--space-sm);display:flex;flex-direction:column;align-items:flex-start;gap:var(--space-xs);border:1px solid var(--color-border-default);border-radius:var(--radius-md);background:var(--color-bg-card);color:var(--color-text-primary);cursor:pointer;text-align:left}.template-card.active{border-color:var(--color-accent-primary);box-shadow:0 0 0 1px var(--color-accent-primary)}.template-card.disabled{opacity:.45}.template-image{display:block;width:100%;aspect-ratio:3 / 4;border-radius:var(--radius-sm);object-fit:cover}.order{position:absolute;right:var(--space-sm);top:var(--space-sm);width:20px;height:20px;border-radius:var(--radius-full);background:var(--color-accent-primary);color:#fff;text-align:center;font-size:var(--font-size-xs);line-height:20px}.template-name{font-weight:var(--font-weight-semibold)}.template-tags{color:var(--color-text-hint);font-size:var(--font-size-xs)}.panel{display:flex;flex-direction:column;gap:var(--space-md);padding:var(--space-md);border-radius:var(--radius-lg);background:var(--color-bg-panel)}.selection{margin:0;color:var(--color-text-primary)}.queue{margin:0;padding-left:var(--space-lg);color:var(--color-text-secondary);font-size:var(--font-size-sm)}.error{margin:0;color:var(--color-error);font-size:var(--font-size-sm)}.result img{width:100%;border-radius:var(--radius-md)}.result div{display:flex;gap:var(--space-sm);margin-top:var(--space-sm)}@media(max-width:1080px){.layout{grid-template-columns:1fr}}
</style>
