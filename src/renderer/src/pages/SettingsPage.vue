<template>
  <section class="settings">
    <!-- 两栏：左侧菜单 + 右侧内容区 -->
    <div class="settings-body">
      <!-- 左侧导航 -->
      <nav class="settings-nav">
        <button
          v-for="s in SECTIONS"
          :key="s.value"
          type="button"
          class="nav-item"
          :class="{ active: activeSection === s.value }"
          @click="activeSection = s.value"
        >
          <UIcon :name="s.icon" class="nav-icon" />
          <span class="nav-label">{{ s.label }}</span>
        </button>
      </nav>

      <!-- 右侧内容区 -->
      <div class="settings-content">
        <!-- ============ 模型管理 ============ -->
        <div v-show="activeSection === 'models'" class="content-pane">
          <div class="pane-head">
            <div class="pane-head-left">
              <h2 class="pane-title">模型管理</h2>
              <p class="pane-desc">管理可用于生成、识别与编辑的 AI 模型。</p>
            </div>
            <button class="primary-btn" :disabled="loading" @click="openCreate">
              <UIcon name="i-lucide-plus" class="btn-icon" />
              <span>添加模型</span>
            </button>
          </div>

          <!-- 加载中 -->
          <div v-if="loading && !models.length" class="state-tip">
            <span class="spinner" />
            <span>加载中…</span>
          </div>

          <!-- 空态 -->
          <div v-else-if="!models.length" class="empty-state">
            <UIcon name="i-lucide-cpu" class="empty-icon" />
            <p class="empty-text">还没有配置任何模型</p>
            <p class="empty-hint">点击右上角「添加模型」开始</p>
          </div>

          <!-- 模型列表（按分类分组） -->
          <template v-else>
            <section v-for="g in groupedModels" :key="g.value" class="category-group">
              <div class="group-head">
                <span class="group-tag" :class="`cat-${g.value}`">{{ g.label }}</span>
                <span class="group-count">{{ g.items.length }}</span>
              </div>
              <div class="model-grid">
                <article v-for="m in g.items" :key="m.id" class="model-card" :class="{ 'is-default': m.isDefault }">
                  <div class="card-head">
                    <div class="card-title-row">
                      <span class="model-name">{{ m.name }}</span>
                      <span v-if="m.isDefault" class="default-badge" title="该分类默认模型">
                        <UIcon name="i-lucide-star" />
                        <span>默认</span>
                      </span>
                    </div>
                    <div class="card-actions">
                      <button
                        class="icon-btn"
                        :class="{ active: !!m.isDefault }"
                        :title="m.isDefault ? '取消默认' : '设为默认'"
                        :disabled="defaultingId === m.id"
                        @click="toggleDefault(m)"
                      >
                        <UIcon v-if="defaultingId === m.id" name="i-lucide-loader-circle" class="spin" />
                        <UIcon v-else name="i-lucide-star" />
                      </button>
                      <button class="icon-btn" title="编辑" @click="openEdit(m)">
                        <UIcon name="i-lucide-pencil" />
                      </button>
                      <button class="icon-btn danger" title="删除" :disabled="deletingId === m.id" @click="onDelete(m)">
                        <UIcon v-if="deletingId === m.id" name="i-lucide-loader-circle" class="spin" />
                        <UIcon v-else name="i-lucide-trash-2" />
                      </button>
                    </div>
                  </div>

                  <dl class="card-body">
                    <div class="field-line">
                      <dt>模型ID</dt>
                      <dd class="mono">{{ m.modelId }}</dd>
                    </div>
                    <div class="field-line">
                      <dt>BaseUrl</dt>
                      <dd class="mono ellipsis">{{ m.baseUrl }}</dd>
                    </div>
                    <div class="field-line">
                      <dt>APIKey</dt>
                      <dd class="mono">{{ maskKey(m.apiKey) }}</dd>
                    </div>
                    <div v-if="m.remark" class="field-line">
                      <dt>备注</dt>
                      <dd class="remark">{{ m.remark }}</dd>
                    </div>
                  </dl>
                </article>
              </div>
            </section>
          </template>

          <!-- 模型测试 -->
          <section class="test-panel">
            <div class="test-head">
              <div class="test-title-row">
                <UIcon name="i-lucide-flask-conical" class="test-icon" />
                <div>
                  <h2 class="test-title">模型测试</h2>
                  <p class="test-desc">选择一个已配置的模型，输入测试 Prompt，验证连通性与可用性。</p>
                </div>
              </div>
            </div>

      <div class="test-body">
        <div class="test-field">
          <label class="test-label">模型</label>
          <USelect
            v-model="test.selectedModelId"
            color="neutral"
            :items="testModelItems"
            placeholder="选择要测试的模型"
            class="test-select"
          />
          <p v-if="selectedTestModel" class="test-hint">
            分类：{{ categoryLabel(selectedTestModel.category) }} ·
            {{ imageRequired ? '需要上传测试图片' : '可上传参考图（图生图），不上传则文生图' }}
          </p>
        </div>

        <!-- 测试图片：文本对话必填，图片生成可选（图生图） -->
        <div v-if="selectedTestModel" class="test-field">
          <label class="test-label">
            测试图片
            <span v-if="imageRequired" class="test-required">*</span>
            <span v-else class="test-optional">（可选）</span>
          </label>
          <div class="image-input-row">
            <button class="image-pick-btn" :disabled="test.uploading" @click="pickImage">
              <UIcon name="i-lucide-image-up" />
              <span>{{ test.uploading ? '处理中…' : '选择图片' }}</span>
            </button>
            <input
              ref="imageInputRef"
              type="file"
              accept="image/jpeg,image/png"
              class="hidden-input"
              @change="onImageChange"
            />
            <span v-if="test.imageName" class="image-name ellipsis">{{ test.imageName }}</span>
            <button
              v-if="test.imagePath"
              class="image-clear-btn"
              title="移除"
              @click="clearImage"
            >
              <UIcon name="i-lucide-x" />
            </button>
          </div>
          <p v-if="test.uploadError" class="field-error">{{ test.uploadError }}</p>
        </div>

        <div class="test-field">
          <label class="test-label">
            {{ imageRequired ? '指令 / Prompt' : '生成指令 / Prompt' }}
          </label>
          <UTextarea
            v-model="test.prompt"
            color="neutral"
            :rows="3"
            :placeholder="promptPlaceholder"
            class="test-textarea"
          />
        </div>

        <!-- 图片生成专用参数 -->
        <div v-if="isImageGeneration" class="gen-opts">
          <div class="gen-field">
            <label class="test-label">画面质量</label>
            <div class="seg-row">
              <button
                v-for="q in QUALITY_ITEMS"
                :key="q"
                class="seg-btn"
                :class="{ active: gen.quality === q }"
                @click="gen.quality = q"
              >
                {{ QUALITY_LABEL[q] }}
              </button>
            </div>
          </div>

          <div class="gen-field">
            <label class="test-label">分辨率档位</label>
            <div class="seg-row">
              <button
                v-for="r in RESOLUTION_ITEMS"
                :key="r"
                class="seg-btn"
                :class="{ active: gen.resolution === r }"
                @click="gen.resolution = r"
              >
                {{ r.toUpperCase() }}
              </button>
            </div>
          </div>

          <div class="gen-field">
            <label class="test-label">比例</label>
            <USelect
              v-model="gen.aspectRatio"
              color="neutral"
              :items="aspectRatioItems"
              class="test-select"
            />
          </div>

          <p class="gen-size-preview">输出尺寸：{{ computedSize || '请选择分辨率与比例' }}</p>
        </div>

        <div class="test-actions">
          <button
            class="folder-open-btn"
            :title="`查看结果文件夹：${outputsDirPath}`"
            @click="openOutputsDir"
          >
            <UIcon name="i-lucide-folder-open" />
            <span>查看结果</span>
          </button>
          <button
            class="test-btn"
            :disabled="!canRunTest"
            @click="runTest"
          >
            <UIcon v-if="test.running" name="i-lucide-loader-circle" class="spin" />
            <UIcon v-else name="i-lucide-play" />
            <span>{{ test.running ? '测试中…' : '开始测试' }}</span>
          </button>
        </div>

        <div v-if="test.result" class="test-result" :class="test.result.ok ? 'result-ok' : 'result-fail'">
          <div class="result-meta">
            <UIcon
              :name="test.result.ok ? 'i-lucide-check-circle-2' : 'i-lucide-x-circle'"
              class="result-state-icon"
            />
            <span v-if="test.result.ok" class="result-state-text">
              测试成功 · 耗时 {{ formatLatency(test.result.latencyMs) }}
            </span>
            <span v-else class="result-state-text">测试失败</span>
            <button
              v-if="test.result.ok && test.result.kind === 'image' && test.result.savedPath"
              class="result-download"
              title="打开所在位置"
              @click="revealImage(test.result.savedPath!)"
            >
              <UIcon name="i-lucide-folder-open" />
              <span>查看文件</span>
            </button>
          </div>
          <pre v-if="test.result.ok && test.result.kind === 'text'" class="result-content">{{ test.result.content }}</pre>
          <div v-else-if="test.result.ok && test.result.kind === 'image'" class="result-image-wrap">
            <img
              :src="`data:${test.result.mimeType || 'image/png'};base64,${test.result.content}`"
              alt="生成结果"
              class="result-image"
            />
          </div>
          <pre v-else class="result-content">{{ test.result.error }}</pre>
        </div>
      </div>
    </section>
        </div><!-- /content-pane models -->

        <!-- ============ 通用设置 ============ -->
        <div v-show="activeSection === 'general'" class="content-pane">
          <div class="pane-head">
            <h2 class="pane-title">通用设置</h2>
            <p class="pane-desc">应用的基础偏好配置。</p>
          </div>

          <!-- 主题模式 -->
          <section class="setting-card">
            <div class="setting-row">
              <div class="setting-row-info">
                <div class="setting-row-text">
                  <h3 class="setting-row-title">主题模式</h3>
                  <p class="setting-row-desc">切换应用界面使用的主题外观</p>
                </div>
              </div>
              <div class="setting-row-actions theme-seg">
                <button
                  v-for="opt in THEME_OPTIONS"
                  :key="opt.value"
                  type="button"
                  class="seg-btn"
                  :class="{ active: theme.current === opt.value }"
                  @click="theme.current = opt.value"
                >
                  <UIcon :name="opt.icon" />
                  <span>{{ opt.label }}</span>
                </button>
              </div>
            </div>
          </section>

          <!-- 主题颜色 -->
          <section class="setting-card">
            <div class="setting-row">
              <div class="setting-row-info">
                <div class="setting-row-text">
                  <h3 class="setting-row-title">主题颜色</h3>
                  <p class="setting-row-desc">点击色块切换强调色</p>
                </div>
              </div>
              <div class="setting-row-actions">
                <button
                  v-for="c in ACCENT_PRESETS"
                  :key="c.value"
                  type="button"
                  class="color-chip"
                  :class="{ active: accent.current === c.value }"
                  :style="{ background: c.swatch }"
                  :title="c.label"
                  @click="setAccent(c.value)"
                >
                  <UIcon v-if="accent.current === c.value" name="i-lucide-check" class="color-check" />
                </button>
                <button
                  type="button"
                  class="color-reset"
                  :class="{ active: accent.current === '' }"
                  @click="setAccent('')"
                >
                  <UIcon name="i-lucide-rotate-ccw" />
                </button>
              </div>
            </div>
          </section>

          <!-- 缓存清理 -->
          <section class="setting-card">
            <div class="setting-row">
              <div class="setting-row-info">
                <div class="setting-row-text">
                  <h3 class="setting-row-title">缓存清理</h3>
                  <p v-if="cache.stats" class="setting-row-desc mono">
                    上传 {{ formatBytes(cache.stats.uploads.size) }} · 生成 {{ formatBytes(cache.stats.outputs.size) }} · 合计 {{ formatBytes(cache.stats.totalSize) }}
                  </p>
                  <p v-else class="setting-row-desc">
                    <UIcon name="i-lucide-loader-circle" class="spin inline-spin" />
                    统计中…
                  </p>
                </div>
              </div>
              <div class="setting-row-actions">
                <button
                  type="button"
                  class="act-btn"
                  :disabled="cache.clearing || !cache.stats || cache.stats.uploads.files === 0"
                  @click="clearCache('uploads')"
                >
                  <UIcon v-if="cache.clearing === 'uploads'" name="i-lucide-loader-circle" class="spin" />
                  <span>清空上传</span>
                </button>
                <button
                  type="button"
                  class="act-btn"
                  :disabled="cache.clearing || !cache.stats || cache.stats.outputs.files === 0"
                  @click="clearCache('outputs')"
                >
                  <UIcon v-if="cache.clearing === 'outputs'" name="i-lucide-loader-circle" class="spin" />
                  <span>清空生成</span>
                </button>
                <button
                  type="button"
                  class="act-btn danger"
                  :disabled="cache.clearing || !cache.stats || cache.stats.totalFiles === 0"
                  @click="clearCache('all')"
                >
                  <UIcon v-if="cache.clearing === 'all'" name="i-lucide-loader-circle" class="spin" />
                  <span>全部清空</span>
                </button>
                <button
                  type="button"
                  class="act-btn ghost"
                  :disabled="cache.clearing !== null"
                  title="刷新统计"
                  @click="loadCacheStats"
                >
                  <UIcon name="i-lucide-refresh-cw" />
                </button>
              </div>
            </div>
            <p v-if="cache.error" class="row-error">{{ cache.error }}</p>
          </section>

          <!-- 生成图片路径 -->
          <section class="setting-card">
            <div class="setting-row">
              <div class="setting-row-info">
                <div class="setting-row-text">
                  <h3 class="setting-row-title">生成图片路径</h3>
                  <p class="setting-row-desc ellipsis mono">
                    {{ outputPath.display || outputPath.defaultDir || '未设置' }}
                  </p>
                </div>
              </div>
              <div class="setting-row-actions">
                <button
                  type="button"
                  class="act-btn ghost"
                  title="在文件夹中打开"
                  :disabled="!outputPath.display && !outputPath.defaultDir || outputPath.saving"
                  @click="openOutputDir"
                >
                  <UIcon name="i-lucide-folder-open" />
                </button>
                <button
                  type="button"
                  class="act-btn"
                  :disabled="outputPath.saving"
                  @click="pickOutputDir"
                >
                  <UIcon v-if="outputPath.saving" name="i-lucide-loader-circle" class="spin" />
                  <UIcon v-else name="i-lucide-folder-input" />
                  <span>{{ outputPath.display ? '更换' : '选择' }}</span>
                </button>
                <button
                  v-if="outputPath.display && outputPath.display !== outputPath.defaultDir"
                  type="button"
                  class="act-btn ghost"
                  title="恢复默认"
                  :disabled="outputPath.saving"
                  @click="resetOutputDir"
                >
                  <UIcon name="i-lucide-rotate-ccw" />
                </button>
              </div>
            </div>
            <p v-if="outputPath.error" class="row-error">{{ outputPath.error }}</p>
          </section>
        </div>

        <!-- ============ 关于 ============ -->
        <div v-show="activeSection === 'about'" class="content-pane">
          <div class="pane-head">
            <h2 class="pane-title">关于</h2>
            <p class="pane-desc">关于证影工坊。</p>
          </div>
          <div class="about-pane">
            <div class="about-row">
              <span class="about-label">应用名称</span>
              <span class="about-value">证影工坊 PortraitBase</span>
            </div>
            <div class="about-row">
              <span class="about-label">版本</span>
              <span class="about-value mono">0.1.0</span>
            </div>
          </div>
        </div>
      </div><!-- /settings-content -->
    </div><!-- /settings-body -->

    <!-- 新增 / 编辑 弹窗 -->
    <UModal v-model:open="modalOpen" title="模型配置" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <form class="model-form" @submit.prevent="onSubmit">
          <div class="field">
            <label class="field-label">名称 <span class="required-mark">*</span></label>
            <UInput v-model="form.name" color="neutral" placeholder="例如：GPT-4o" class="w-full" />
            <p v-if="errors.name" class="field-error">{{ errors.name }}</p>
          </div>

          <div class="field">
            <label class="field-label">BaseUrl <span class="required-mark">*</span></label>
            <UInput v-model="form.baseUrl" color="neutral" placeholder="https://api.example.com/v1" class="w-full" />
            <p v-if="errors.baseUrl" class="field-error">{{ errors.baseUrl }}</p>
          </div>

          <div class="field">
            <label class="field-label">APIKey <span class="required-mark">*</span></label>
            <UInput v-model="form.apiKey" color="neutral" type="password" placeholder="sk-..." class="w-full" />
            <p v-if="errors.apiKey" class="field-error">{{ errors.apiKey }}</p>
          </div>

          <div class="field">
            <label class="field-label">模型ID <span class="required-mark">*</span></label>
            <UInput v-model="form.modelId" color="neutral" placeholder="gpt-4o" class="w-full" />
            <p v-if="errors.modelId" class="field-error">{{ errors.modelId }}</p>
          </div>

          <div class="field">
            <label class="field-label">分类 <span class="required-mark">*</span></label>
            <USelect
              v-model="form.category"
              color="neutral"
              :items="categoryItems"
              placeholder="选择模型分类"
              class="w-full"
            />
            <p v-if="errors.category" class="field-error">{{ errors.category }}</p>
          </div>

          <div class="field field-switch">
            <label class="field-label">设为该分类的默认模型</label>
            <p class="field-switch-hint">每个分类仅一个默认模型，开启会自动取消同分类其它默认。</p>
            <USwitch v-model="form.isDefault" color="primary" />
          </div>

          <div class="field">
            <label class="field-label">备注 <span class="field-hint">非必填</span></label>
            <UTextarea v-model="form.remark" color="neutral" placeholder="可选，给这个模型加一点说明" :rows="3" class="w-full" />
          </div>

          <p v-if="formError" class="form-error">{{ formError }}</p>
        </form>
      </template>

      <template #footer>
        <div class="modal-footer">
          <UButton color="neutral" variant="ghost" :disabled="submitting" @click="modalOpen = false">取消</UButton>
          <UButton color="primary" :loading="submitting" @click="onSubmit">
            {{ editingId ? '保存修改' : '添加' }}
          </UButton>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import type { ModelCategory, ModelConfig } from '../types/window';

type SelectItem = { label: string; value: ModelCategory };

const CATEGORY_ITEMS: SelectItem[] = [
  { label: '文本对话', value: 'image-recognition' },
  { label: '图片生成', value: 'image-generation' }
];

const categoryItems = CATEGORY_ITEMS;

/* ---------- 设置页分区 ---------- */
type SettingsSection = 'models' | 'general' | 'about';
const SECTIONS: { value: SettingsSection; label: string; icon: string }[] = [
  { value: 'models', label: '模型管理', icon: 'i-lucide-cpu' },
  { value: 'general', label: '通用设置', icon: 'i-lucide-settings-2' },
  { value: 'about', label: '关于', icon: 'i-lucide-info' }
];
const activeSection = ref<SettingsSection>('models');

/* ============ 通用设置 ============ */

/* ---------- 主题模式 ---------- */
// 与 App.vue / WorkspaceLayout.vue 共享同一 storageKey，保证状态一致
// 三种模式：light / dark / auto（auto = 跟随系统 prefers-color-scheme）
const THEME_OPTIONS = [
  { value: 'light', label: '浅色', icon: 'i-lucide-sun' },
  { value: 'dark', label: '深色', icon: 'i-lucide-moon' },
  { value: 'auto', label: '跟随系统', icon: 'i-lucide-laptop' }
] as const;
type ThemeValue = (typeof THEME_OPTIONS)[number]['value'];

const theme = reactive<{
  current: ThemeValue;
}>({
  // 初始选中：优先 localStorage，无记录时按 <html> 当前实际 class 推断
  current: (() => {
    const STORAGE_KEY = 'portraitbase-color-scheme';
    const stored = localStorage.getItem(STORAGE_KEY) as ThemeValue | null;
    if (stored === 'light' || stored === 'dark' || stored === 'auto') return stored;
    const root = document.documentElement;
    if (root.classList.contains('light')) return 'light';
    if (root.classList.contains('dark')) return 'dark';
    return 'dark';
  })()
});

// 与 App.vue / WorkspaceLayout.vue 共享同一 storageKey，保证状态一致
const THEME_STORAGE_KEY = 'portraitbase-color-scheme';
const themeMql = window.matchMedia('(prefers-color-scheme: dark)');

function applyThemeClass(mode: ThemeValue) {
  const root = document.documentElement;
  root.classList.remove('dark', 'light');
  const target = mode === 'auto' ? (themeMql.matches ? 'dark' : 'light') : mode;
  root.classList.add(target);
}

// 系统主题变化时，若处于 auto 模式则实时跟随
themeMql.addEventListener('change', () => {
  if (theme.current === 'auto') applyThemeClass('auto');
});

// 选中变化 → 写入 localStorage + 应用 class
watch(
  () => theme.current,
  (v) => {
    localStorage.setItem(THEME_STORAGE_KEY, v);
    applyThemeClass(v);
  }
);

/* ---------- 主题颜色（强调色） ---------- */
// 预设强调色：覆盖 --color-accent-* 系列。空字符串 = 恢复默认（紫色 token）
type AccentPreset = {
  value: string;
  label: string;
  swatch: string;
  vars: Record<string, string>;
};
const ACCENT_PRESETS: AccentPreset[] = [
  {
    value: 'purple',
    label: '紫色',
    swatch: '#9333ea',
    vars: {
      '--color-accent-primary': '#9333ea',
      '--color-accent-light': '#a855f7',
      '--color-accent-bg': 'rgba(147, 51, 234, 0.15)',
      '--color-accent-bg-hover': 'rgba(147, 51, 234, 0.20)',
      '--color-accent-border': 'rgba(147, 51, 234, 0.40)'
    }
  },
  {
    value: 'blue',
    label: '蓝色',
    swatch: '#3b82f6',
    vars: {
      '--color-accent-primary': '#3b82f6',
      '--color-accent-light': '#60a5fa',
      '--color-accent-bg': 'rgba(59, 130, 246, 0.15)',
      '--color-accent-bg-hover': 'rgba(59, 130, 246, 0.20)',
      '--color-accent-border': 'rgba(59, 130, 246, 0.40)'
    }
  },
  {
    value: 'green',
    label: '绿色',
    swatch: '#10b981',
    vars: {
      '--color-accent-primary': '#10b981',
      '--color-accent-light': '#34d399',
      '--color-accent-bg': 'rgba(16, 185, 129, 0.15)',
      '--color-accent-bg-hover': 'rgba(16, 185, 129, 0.20)',
      '--color-accent-border': 'rgba(16, 185, 129, 0.40)'
    }
  },
  {
    value: 'orange',
    label: '橙色',
    swatch: '#f59e0b',
    vars: {
      '--color-accent-primary': '#f59e0b',
      '--color-accent-light': '#fbbf24',
      '--color-accent-bg': 'rgba(245, 158, 11, 0.15)',
      '--color-accent-bg-hover': 'rgba(245, 158, 11, 0.20)',
      '--color-accent-border': 'rgba(245, 158, 11, 0.40)'
    }
  },
  {
    value: 'rose',
    label: '玫红',
    swatch: '#f43f5e',
    vars: {
      '--color-accent-primary': '#f43f5e',
      '--color-accent-light': '#fb7185',
      '--color-accent-bg': 'rgba(244, 63, 94, 0.15)',
      '--color-accent-bg-hover': 'rgba(244, 63, 94, 0.20)',
      '--color-accent-border': 'rgba(244, 63, 94, 0.40)'
    }
  }
];

const ACCENT_STORAGE_KEY = 'portraitbase-accent';
const accent = reactive({ current: '' });

/**
 * 从 <html> 当前实际生效的 --color-accent-primary 推断属于哪个预设。
 * 匹配不到（如默认紫色 token，或自定义值）返回 ''（= 默认）。
 */
function detectAccent(): string {
  const root = document.documentElement;
  // 优先取行内样式（applyAccent 写入的），无则取计算值（token 解析后的）
  let val = root.style.getPropertyValue('--color-accent-primary').trim();
  if (!val) {
    val = getComputedStyle(root).getPropertyValue('--color-accent-primary').trim();
  }
  if (!val) return '';
  const matched = ACCENT_PRESETS.find((p) => p.vars['--color-accent-primary'].toLowerCase() === val.toLowerCase());
  return matched?.value ?? '';
}

function applyAccent(value: string) {
  const root = document.documentElement;
  // 先清除所有预设变量
  for (const p of ACCENT_PRESETS) {
    for (const k of Object.keys(p.vars)) root.style.removeProperty(k);
  }
  if (!value) return; // 空 = 恢复默认 token
  const preset = ACCENT_PRESETS.find((p) => p.value === value);
  if (!preset) return;
  for (const [k, v] of Object.entries(preset.vars)) root.style.setProperty(k, v);
}

function setAccent(value: string) {
  accent.current = value;
  if (value) localStorage.setItem(ACCENT_STORAGE_KEY, value);
  else localStorage.removeItem(ACCENT_STORAGE_KEY);
  applyAccent(value);
}

/* ---------- 缓存清理 ---------- */
const cache = reactive<{
  stats: {
    uploads: { size: number; files: number; dir: string };
    outputs: { size: number; files: number; dir: string };
    totalSize: number;
    totalFiles: number;
  } | null;
  clearing: 'uploads' | 'outputs' | 'all' | null;
  error: string | null;
}>({
  stats: null,
  clearing: null,
  error: null
});

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

async function loadCacheStats() {
  cache.error = null;
  try {
    cache.stats = await window.portraitbase.getCacheStats();
  } catch (err) {
    console.error('[SettingsPage] getCacheStats 失败：', err);
    cache.error = '统计失败，请重启应用后重试';
  }
}

async function clearCache(target: 'uploads' | 'outputs' | 'all') {
  if (cache.clearing) return;
  const labels: Record<typeof target, string> = {
    uploads: '上传原图',
    outputs: '生成结果',
    all: '全部缓存'
  };
  if (!window.confirm(`确认清空${labels[target]}？该操作不可恢复。`)) return;
  cache.clearing = target;
  cache.error = null;
  try {
    const res = await window.portraitbase.clearCache(target);
    if (!res.ok) {
      cache.error = '清理失败';
      return;
    }
    await loadCacheStats();
  } catch (err) {
    console.error('[SettingsPage] clearCache 失败：', err);
    cache.error = '清理失败，请重启应用后重试';
  } finally {
    cache.clearing = null;
  }
}

/* ---------- 生成图片路径 ---------- */
const outputPath = reactive<{
  display: string;
  defaultDir: string;
  saving: boolean;
  error: string | null;
}>({
  display: '',
  defaultDir: '',
  saving: false,
  error: null
});

async function loadOutputPath() {
  outputPath.error = null;
  try {
    const res = await window.portraitbase.getOutputsDir();
    outputPath.defaultDir = res.default;
    // 当前生效目录与默认一致时，认为"未自定义"，留空显示
    outputPath.display = res.path === res.default ? '' : res.path;
  } catch (err) {
    console.error('[SettingsPage] getOutputsDir 失败：', err);
    outputPath.error = '读取失败，请重启应用后重试';
  }
}

async function pickOutputDir() {
  if (outputPath.saving) return;
  outputPath.saving = true;
  outputPath.error = null;
  try {
    const result = (await window.portraitbase.openDialog({
      title: '选择生成图片保存目录',
      properties: ['openDirectory', 'createDirectory']
    })) as { canceled: boolean; filePaths: string[] };
    if (result.canceled || !result.filePaths?.length) {
      return;
    }
    const dir = result.filePaths[0];
    const res = await window.portraitbase.setOutputsDir(dir);
    if (!res.ok) {
      outputPath.error = res.error || '设置失败';
      return;
    }
    outputPath.display = res.path === outputPath.defaultDir ? '' : res.path;
  } catch (err) {
    console.error('[SettingsPage] setOutputsDir 失败：', err);
    outputPath.error = '设置失败，请重启应用后重试';
  } finally {
    outputPath.saving = false;
  }
}

async function resetOutputDir() {
  if (outputPath.saving) return;
  outputPath.saving = true;
  outputPath.error = null;
  try {
    // 写回默认目录即等于"重置"
    const res = await window.portraitbase.setOutputsDir(outputPath.defaultDir);
    if (!res.ok) {
      outputPath.error = res.error || '重置失败';
      return;
    }
    outputPath.display = '';
  } catch (err) {
    console.error('[SettingsPage] resetOutputDir 失败：', err);
    outputPath.error = '重置失败，请重启应用后重试';
  } finally {
    outputPath.saving = false;
  }
}

async function openOutputDir() {
  const dir = outputPath.display || outputPath.defaultDir;
  if (!dir) return;
  try {
    await window.portraitbase.openFolder(dir);
  } catch (err) {
    console.error('[SettingsPage] openFolder 失败：', err);
  }
}

/* ---------- 通用设置初始化 ---------- */
onMounted(() => {
  // 初始化强调色：优先 localStorage 记录，无记录时按当前实际生效的 CSS 变量推断
  const savedAccent = localStorage.getItem(ACCENT_STORAGE_KEY);
  if (savedAccent === 'purple' || savedAccent === 'blue' || savedAccent === 'green'
      || savedAccent === 'orange' || savedAccent === 'rose') {
    accent.current = savedAccent;
    applyAccent(savedAccent);
  } else {
    // 无历史记录：检测当前主题色，匹配预设则选中对应色块，否则视为默认
    const detected = detectAccent();
    accent.current = detected;
    // 仅当检测到预设时才同步写入 localStorage，避免污染默认状态
    if (detected) {
      localStorage.setItem(ACCENT_STORAGE_KEY, detected);
    }
  }
  // 加载缓存统计与输出目录
  loadCacheStats();
  loadOutputPath();
});

function categoryLabel(value: ModelCategory): string {
  return CATEGORY_ITEMS.find((c) => c.value === value)?.label ?? value;
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

/** 格式化耗时：<1min 显示 ms；≥1min 显示「X分Y秒」 */
function formatLatency(ms: number): string {
  if (ms < 60_000) return `${ms}ms`;
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return s > 0 ? `${m}分${s}秒` : `${m}分钟`;
}

const models = ref<ModelConfig[]>([]);
const loading = ref(false);
const deletingId = ref<string | null>(null);
const defaultingId = ref<string | null>(null);

async function loadModels() {
  loading.value = true;
  try {
    models.value = await window.portraitbase.listModels();
  } finally {
    loading.value = false;
  }
}

onMounted(loadModels);

/* ---------- 测试结果目录 ---------- */
const outputsDirPath = ref('');
const hasTestImages = ref(false);

async function refreshTestImages() {
  try {
    const res = await window.portraitbase.listTestImages();
    outputsDirPath.value = res.dir || '';
    hasTestImages.value = res.files.length > 0;
  } catch {
    /* ignore */
  }
}
onMounted(refreshTestImages);

async function openOutputsDir() {
  // 路径可能尚未加载，实时拉取一次兜底
  let dir = outputsDirPath.value;
  if (!dir) {
    try {
      const res = await window.portraitbase.listTestImages();
      dir = res.dir || '';
      outputsDirPath.value = dir;
    } catch {
      /* ignore */
    }
  }
  if (!dir) {
    console.warn('[SettingsPage] openOutputsDir: outputsDir 为空');
    return;
  }
  try {
    const res = await window.portraitbase.openFolder(dir);
    if (!res.ok) {
      console.error('[SettingsPage] openFolder 失败：', res.error);
    }
  } catch (err) {
    console.error('[SettingsPage] openFolder 异常：', err);
  }
}

/* ---------- 表单 / 弹窗 ---------- */
const modalOpen = ref(false);
const submitting = ref(false);
const editingId = ref<string | null>(null);
const formError = ref<string | null>(null);

const form = reactive({
  name: '',
  baseUrl: '',
  apiKey: '',
  modelId: '',
  category: '' as ModelCategory | '',
  remark: '',
  isDefault: false
});

const errors = reactive<Record<string, string>>({
  name: '',
  baseUrl: '',
  apiKey: '',
  modelId: '',
  category: ''
});

function resetForm() {
  form.name = '';
  form.baseUrl = '';
  form.apiKey = '';
  form.modelId = '';
  form.category = '';
  form.remark = '';
  form.isDefault = false;
  editingId.value = null;
  formError.value = null;
  Object.keys(errors).forEach((k) => (errors[k] = ''));
}

function openCreate() {
  resetForm();
  modalOpen.value = true;
}

function openEdit(m: ModelConfig) {
  resetForm();
  editingId.value = m.id;
  form.name = m.name;
  form.baseUrl = m.baseUrl;
  form.apiKey = m.apiKey;
  form.modelId = m.modelId;
  form.category = m.category;
  form.remark = m.remark ?? '';
  form.isDefault = !!m.isDefault;
  modalOpen.value = true;
}

function validate(): boolean {
  errors.name = form.name.trim() ? '' : '请输入名称';
  errors.baseUrl = form.baseUrl.trim() ? '' : '请输入 BaseUrl';
  errors.apiKey = form.apiKey.trim() ? '' : '请输入 APIKey';
  errors.modelId = form.modelId.trim() ? '' : '请输入模型ID';
  errors.category = form.category ? '' : '请选择分类';
  return !errors.name && !errors.baseUrl && !errors.apiKey && !errors.modelId && !errors.category;
}

function genId(): string {
  // 简单的唯一 id：时间戳 + 随机
  return `mc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function onSubmit() {
  if (submitting.value) return;
  formError.value = null;
  if (!validate()) return;

  submitting.value = true;
  try {
    const existing = editingId.value
      ? models.value.find((m) => m.id === editingId.value)
      : undefined;
    const res = await window.portraitbase.saveModel({
      id: editingId.value || genId(),
      name: form.name.trim(),
      baseUrl: form.baseUrl.trim(),
      apiKey: form.apiKey.trim(),
      modelId: form.modelId.trim(),
      category: form.category as ModelCategory,
      remark: form.remark.trim() || undefined,
      isDefault: form.isDefault,
      createdAt: existing?.createdAt
    });
    if (!res.ok) {
      formError.value = res.error || '保存失败';
      return;
    }
    modalOpen.value = false;
    await loadModels();
  } catch (err) {
    console.error('[SettingsPage] saveModel 失败：', err);
    formError.value =
      '保存失败：主进程通道未就绪，请完全重启应用（npm run dev）后再试。';
  } finally {
    submitting.value = false;
  }
}

async function onDelete(m: ModelConfig) {
  if (deletingId.value) return;
  if (!window.confirm(`确认删除模型「${m.name}」？`)) return;
  deletingId.value = m.id;
  try {
    await window.portraitbase.deleteModel(m.id);
    await loadModels();
  } finally {
    deletingId.value = null;
  }
}

/* ---------- 默认模型切换 ---------- */
async function toggleDefault(m: ModelConfig) {
  if (defaultingId.value) return;
  defaultingId.value = m.id;
  try {
    if (m.isDefault) {
      // 已是默认 → 取消（直接复用 saveModel，置 isDefault=false）
      await window.portraitbase.saveModel({
        id: m.id,
        name: m.name,
        baseUrl: m.baseUrl,
        apiKey: m.apiKey,
        modelId: m.modelId,
        category: m.category,
        remark: m.remark ?? undefined,
        isDefault: false,
        createdAt: m.createdAt
      });
    } else {
      await window.portraitbase.setDefaultModel({ id: m.id, category: m.category });
    }
    await loadModels();
  } finally {
    defaultingId.value = null;
  }
}

/* ---------- 模型测试 ---------- */
import { compressImage, validateImage } from '../utils/imageCompress';

type TestOkResult = {
  ok: true;
  kind: 'text' | 'image';
  content: string;
  savedPath?: string;
  mimeType?: string;
  latencyMs: number;
};
type TestState = {
  selectedModelId: string;
  prompt: string;
  running: boolean;
  uploading: boolean;
  uploadError: string | null;
  imagePath: string | null;
  imageName: string | null;
  result: TestOkResult | { ok: false; error: string } | null;
};

const test = reactive<TestState>({
  selectedModelId: '',
  prompt: '',
  running: false,
  uploading: false,
  uploadError: null,
  imagePath: null,
  imageName: null,
  result: null
});

const imageInputRef = ref<HTMLInputElement | null>(null);

const testModelItems = computed(() =>
  models.value.map((m) => ({
    label: `${m.name}（${m.modelId}）`,
    value: m.id
  }))
);

const groupedModels = computed(() => {
  return CATEGORY_ITEMS.map((c) => ({
    label: c.label,
    value: c.value,
    items: models.value.filter((m) => m.category === c.value)
  })).filter((g) => g.items.length > 0);
});

const selectedTestModel = computed(
  () => models.value.find((m) => m.id === test.selectedModelId) || null
);

/** 该分类是否必须上传图片（文本对话必填；图片生成可选，作图生图参考） */
function needsImage(category: ModelCategory): boolean {
  return category === 'image-recognition';
}

/** 选中的模型是否必须有图片 */
const imageRequired = computed(
  () => !!selectedTestModel.value && needsImage(selectedTestModel.value.category)
);

/* ---------- 图片生成参数 ---------- */
const QUALITY_ITEMS = ['low', 'medium', 'high'] as const;
type GenQuality = (typeof QUALITY_ITEMS)[number];
const QUALITY_LABEL: Record<GenQuality, string> = {
  low: '低',
  medium: '中',
  high: '高'
};
const RESOLUTION_ITEMS = ['1k', '2k', '4k'] as const;
type GenResolution = (typeof RESOLUTION_ITEMS)[number];
const ASPECT_RATIO_ITEMS = [
  '1:1', '16:9', '9:16', '4:3', '3:4', '3:2', '2:3', '4:5', '5:4'
] as const;
type GenAspectRatio = (typeof ASPECT_RATIO_ITEMS)[number];

const RESOLUTION_LONG_EDGE: Record<GenResolution, number> = {
  '1k': 1024,
  '2k': 2048,
  '4k': 4096
};

const gen = reactive<{
  quality: GenQuality;
  resolution: GenResolution;
  aspectRatio: GenAspectRatio;
}>({
  quality: 'medium',
  resolution: '2k',
  aspectRatio: '1:1'
});

const aspectRatioItems = ASPECT_RATIO_ITEMS.map((r) => ({ label: r, value: r }));

const isImageGeneration = computed(
  () => selectedTestModel.value?.category === 'image-generation'
);

const computedSize = computed(() => {
  if (!gen.resolution || !gen.aspectRatio) return '';
  const longEdge = RESOLUTION_LONG_EDGE[gen.resolution];
  const [w, h] = gen.aspectRatio.split(':').map(Number);
  let width: number;
  let height: number;
  if (w >= h) {
    width = longEdge;
    height = Math.round((longEdge * h) / w);
  } else {
    height = longEdge;
    width = Math.round((longEdge * w) / h);
  }
  if (width % 2 !== 0) width += 1;
  if (height % 2 !== 0) height += 1;
  return `${width} × ${height}`;
});

const promptPlaceholder = computed(() => {
  const m = selectedTestModel.value;
  if (!m) return '请先选择模型';
  switch (m.category) {
    case 'image-recognition':
      return '例如：请描述这张图片的内容，或告诉我图中的职业';
    case 'image-generation':
    default:
      return '例如：一只在月光下奔跑的猫，赛博朋克风格';
  }
});

const canRunTest = computed(() => {
  if (test.running || !test.selectedModelId || !test.prompt.trim()) return false;
  if (imageRequired.value && !test.imagePath) return false;
  return true;
});

function pickImage() {
  imageInputRef.value?.click();
}

async function onImageChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = ''; // 允许重复选择同一文件
  if (!f) return;

  // 清理上一张
  test.uploadError = null;
  if (test.imagePath) {
    await window.portraitbase.deleteUpload(test.imagePath);
  }
  test.imagePath = null;
  test.imageName = null;

  // 校验
  const validate = await validateImage(f);
  if (!validate.ok) {
    test.uploadError = validate.error;
    return;
  }

  // 压缩
  test.uploading = true;
  let compressed;
  try {
    compressed = await compressImage(f);
  } catch {
    test.uploading = false;
    test.uploadError = '图片处理失败，请重试';
    return;
  }
  if (!compressed.ok) {
    test.uploading = false;
    test.uploadError = compressed.error;
    return;
  }

  // 落盘
  window.portraitbase.log('info', 'compress', `图片压缩 ${f.name}`, {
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
    fileName: f.name,
    mimeType: 'image/jpeg',
    width: compressed.width,
    height: compressed.height
  });
  test.uploading = false;

  if (!result.ok) {
    test.uploadError = result.error;
    return;
  }
  test.imagePath = result.path;
  test.imageName = f.name;
}

async function clearImage() {
  if (test.imagePath) {
    await window.portraitbase.deleteUpload(test.imagePath);
  }
  test.imagePath = null;
  test.imageName = null;
  test.uploadError = null;
}

async function runTest() {
  if (test.running) return;
  const model = selectedTestModel.value;
  if (!model) {
    test.result = { ok: false, error: '请选择要测试的模型' };
    return;
  }
  const prompt = test.prompt.trim();
  if (!prompt) {
    test.result = { ok: false, error: '请输入测试 Prompt' };
    return;
  }
  if (imageRequired.value && !test.imagePath) {
    test.result = { ok: false, error: '请上传测试图片' };
    return;
  }

  test.running = true;
  test.result = null;
  try {
    test.result = await window.portraitbase.testModel({
      category: model.category,
      baseUrl: model.baseUrl,
      apiKey: model.apiKey,
      modelId: model.modelId,
      prompt,
      imagePath: test.imagePath || undefined,
      imageGen: model.category === 'image-generation'
        ? {
            quality: gen.quality,
            resolution: gen.resolution,
            aspectRatio: gen.aspectRatio
          }
        : undefined
    });
    // 刷新测试图片列表（更新「打开文件夹」入口可见性）
    if (test.result?.ok && test.result.kind === 'image' && test.result.savedPath) {
      await refreshTestImages();
    }
  } catch (err) {
    console.error('[SettingsPage] testModel 失败：', err);
    test.result = {
      ok: false,
      error: '测试失败：主进程通道未就绪，请完全重启应用（npm run dev）后再试。'
    };
  } finally {
    test.running = false;
  }
}

async function revealImage(filePath: string) {
  try {
    await window.portraitbase.revealFile(filePath);
  } catch (err) {
    console.error('[SettingsPage] revealFile 失败：', err);
  }
}
</script>

<style scoped>
.settings {
  /* 占满父级 content 高度，自身不滚动，滚动交给内容区 */
  width: 100%;
  max-width: 100%;
  height: 100%;
  margin: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* 设置页采用两栏布局：左 sidebar 菜单 + 右内容区 */
.settings-body {
  flex: 1;
  min-height: 0;
  display: grid;
  /* 左侧导航收窄为固定 160px，右侧内容自适应剩余空间 */
  grid-template-columns: 160px minmax(0, 1fr);
  gap: var(--space-lg);
  padding: var(--space-lg) var(--content-padding-right) var(--space-lg);
  padding-left: var(--content-padding-left);
  align-items: stretch;
}

/* 左侧导航 */
.settings-nav {
  /* 独立滚动，避免导航项过多时撑高容器 */
  min-height: 0;
  max-height: 100%;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--space-sm);
  background: transparent;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-sm);
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  text-align: left;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.nav-item:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.nav-item.active {
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
}

.nav-icon {
  flex: none;
  width: 16px;
  height: 16px;
}

/* 右侧内容区：仅此处滚动，整页不滚动 */
.settings-content {
  min-width: 0;
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  /* 右内边距留出滚动条空间，避免内容被遮挡 */
  padding-right: var(--space-sm);
}

.content-pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
}

.pane-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-lg);
}

.pane-head-left {
  min-width: 0;
}

.pane-title {
  margin: 0;
  font-size: var(--font-size-lg);
  line-height: var(--line-height-lg);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.pane-desc {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.placeholder-pane {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-xl) var(--space-lg);
  border: 1px dashed var(--color-border-default);
  border-radius: var(--radius-lg);
  color: var(--color-text-hint);
}

.placeholder-icon {
  width: 36px;
  height: 36px;
  color: var(--color-text-hint);
}

.placeholder-text {
  margin: 0;
  font-size: var(--font-size-sm);
}

.about-pane {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  padding: var(--space-lg);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
}

.about-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--space-lg);
  font-size: var(--font-size-sm);
}

.about-label {
  color: var(--color-text-label);
}

.about-value {
  color: var(--color-text-primary);
}

/* ============ 通用设置卡片（紧凑单行） ============ */
.setting-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  padding: var(--space-md) var(--space-lg);
}

.setting-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-lg);
  min-width: 0;
}

.setting-row-info {
  display: flex;
  align-items: center;
  gap: var(--space-md);
  min-width: 0;
  flex: 1 1 auto;
}

.setting-row-text {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.setting-row-title {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  line-height: 1.3;
}

.setting-row-desc {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  display: flex;
  align-items: center;
  gap: 4px;
}

.setting-row-actions {
  flex: none;
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  flex-wrap: wrap;
  justify-content: flex-end;
}

.inline-spin {
  width: 11px;
  height: 11px;
  color: var(--color-accent-primary);
}

.row-error {
  margin: var(--space-sm) 0 0;
  font-size: var(--font-size-xs);
  color: var(--color-error);
}

/* 主题模式分段控件：等宽三段 */
.theme-seg {
  display: flex;
  gap: 4px;
  background: var(--color-bg-input);
  padding: 3px;
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  flex-wrap: nowrap;
}

.theme-seg .seg-btn {
  flex: 1 1 0;
  height: 28px;
  border: 0;
  background: transparent;
  font-size: var(--font-size-xs);
  white-space: nowrap;
}

.theme-seg .seg-btn:hover {
  background: var(--color-bg-card);
  color: var(--color-text-primary);
}

.theme-seg .seg-btn.active {
  background: var(--color-bg-card);
  color: var(--color-accent-light);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12);
}

/* 紧凑动作按钮 */
.act-btn {
  height: 30px;
  padding: 0 var(--space-md);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}

/* 仅图标的紧凑按钮（无文字） */
.act-btn :deep(svg),
.act-btn :deep(.iconify) {
  width: 14px;
  height: 14px;
}

.act-btn:hover:not(:disabled) {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.act-btn.danger {
  color: var(--color-error);
}

.act-btn.danger:hover:not(:disabled) {
  border-color: var(--color-error);
  background: rgba(239, 68, 68, 0.1);
}

.act-btn.ghost {
  background: transparent;
  width: 30px;
  padding: 0;
  justify-content: center;
}

.act-btn.ghost:hover:not(:disabled) {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.act-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 主题颜色色块（紧凑） */
.color-chip {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  border: 2px solid transparent;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.12s, border-color 0.12s;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
}

.color-chip:hover {
  transform: scale(1.08);
}

.color-chip.active {
  border-color: var(--color-text-primary);
}

.color-check {
  width: 12px;
  height: 12px;
  color: #fff;
}

.color-reset {
  width: 26px;
  height: 26px;
  border-radius: var(--radius-full);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.color-reset :deep(svg),
.color-reset :deep(.iconify) {
  width: 12px;
  height: 12px;
}

.color-reset:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.color-reset.active {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.primary-btn {
  flex: none;
  height: 36px;
  padding: 0 var(--space-lg);
  border-radius: var(--radius-md);
  border: 0;
  background: var(--color-accent-primary);
  color: #fff;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
  cursor: pointer;
  box-shadow: 0 8px 20px var(--color-accent-bg-hover);
  transition: opacity 0.15s;
}

.primary-btn:hover {
  opacity: 0.92;
}

.primary-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.btn-icon {
  width: 16px;
  height: 16px;
}

/* 状态 */
.state-tip {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-sm);
  padding: var(--space-xl);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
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

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--space-xl) 0;
  color: var(--color-text-secondary);
}

.empty-icon {
  width: 40px;
  height: 40px;
  color: var(--color-text-hint);
  margin-bottom: var(--space-md);
}

.empty-text {
  margin: 0;
  font-size: var(--font-size-base);
  color: var(--color-text-primary);
}

.empty-hint {
  margin-top: 4px;
  font-size: var(--font-size-sm);
  color: var(--color-text-hint);
}

/* 列表 */
.category-group {
  margin-bottom: var(--space-xl);
}

.category-group:last-of-type {
  margin-bottom: var(--space-lg);
}

.group-head {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  margin-bottom: var(--space-md);
}

.group-tag {
  height: 24px;
  padding: 0 var(--space-md);
  border-radius: var(--radius-full);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  display: inline-flex;
  align-items: center;
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
}

.group-tag.cat-image-recognition {
  background: rgba(59, 130, 246, 0.15);
  color: #60a5fa;
}

.group-tag.cat-image-generation {
  background: rgba(16, 185, 129, 0.15);
  color: var(--color-success);
}

.group-count {
  font-size: var(--font-size-sm);
  color: var(--color-text-hint);
}

.model-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--space-md);
}

.model-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  padding: var(--space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.model-card.is-default {
  border-color: rgba(16, 185, 129, 0.45);
  box-shadow: 0 0 0 1px rgba(16, 185, 129, 0.2);
}

.default-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 22px;
  padding: 0 var(--space-sm);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  background: rgba(16, 185, 129, 0.15);
  color: var(--color-success);
}

.default-badge :deep(svg),
.default-badge :deep(.iconify) {
  width: 12px;
  height: 12px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-md);
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

.model-name {
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.card-actions {
  display: flex;
  gap: 4px;
  flex: none;
}

.icon-btn {
  width: 28px;
  height: 28px;
  border-radius: var(--radius-sm);
  border: 0;
  background: transparent;
  color: var(--color-text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.icon-btn :deep(svg),
.icon-btn :deep(.iconify) {
  width: 15px;
  height: 15px;
}

.icon-btn:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.icon-btn.danger:hover {
  background: rgba(239, 68, 68, 0.15);
  color: var(--color-error);
}

.icon-btn.active {
  color: var(--color-success);
}

.icon-btn.active:hover {
  background: rgba(16, 185, 129, 0.15);
  color: var(--color-success);
}

.icon-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.spin {
  animation: spin 0.7s linear infinite;
}

/* 字段明细 */
.card-body {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.field-line {
  display: flex;
  align-items: baseline;
  gap: var(--space-md);
  font-size: var(--font-size-sm);
  min-width: 0;
}

.field-line dt {
  flex: none;
  width: 56px;
  color: var(--color-text-label);
}

.field-line dd {
  margin: 0;
  color: var(--color-text-primary);
  min-width: 0;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--font-size-sm);
}

.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.remark {
  color: var(--color-text-secondary);
  white-space: pre-wrap;
  word-break: break-word;
}

/* 表单 */
.model-form {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-sm) 0;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
}

.field-hint {
  margin-left: var(--space-sm);
  font-weight: var(--font-weight-regular);
  color: var(--color-text-hint);
}

.field-error {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-error);
}

.form-error {
  margin: 0;
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-sm);
  background: rgba(239, 68, 68, 0.12);
  color: var(--color-error);
  font-size: var(--font-size-sm);
}

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-sm);
}

/* 表单：默认开关 */
.field-switch {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  flex-wrap: wrap;
}

.field-switch .field-label {
  flex: none;
}

.field-switch-hint {
  flex: 1 1 100%;
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.required-mark {
  color: var(--color-error);
  margin-left: 2px;
}

/* 模型测试面板 */
.test-panel {
  margin-top: var(--space-xl);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.test-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-md);
  padding: var(--space-md) var(--space-lg);
  border-bottom: 1px solid var(--color-border-default);
}

.test-title-row {
  display: flex;
  align-items: flex-start;
  gap: var(--space-md);
  min-width: 0;
}

.test-icon {
  flex: none;
  width: 22px;
  height: 22px;
  color: var(--color-accent-primary);
  margin-top: 2px;
}

.test-title {
  margin: 0;
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.test-desc {
  margin: 2px 0 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-secondary);
}

.test-body {
  padding: var(--space-lg);
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
}

.test-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.test-label {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
}

.test-select,
.test-textarea {
  width: 100%;
}

/* 图片生成参数 */
.gen-opts {
  display: flex;
  flex-direction: column;
  gap: var(--space-md);
  padding: var(--space-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-input);
}

.gen-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.seg-row {
  display: flex;
  gap: 6px;
}

.seg-btn {
  flex: 1;
  height: 32px;
  padding: 0 var(--space-sm);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}

.seg-btn :deep(svg),
.seg-btn :deep(.iconify) {
  width: 14px;
  height: 14px;
}

.seg-btn:hover {
  color: var(--color-text-primary);
}

.seg-btn.active {
  border-color: var(--color-accent-primary);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
  font-weight: var(--font-weight-medium);
}

.gen-size-preview {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.test-actions {
  display: flex;
  justify-content: flex-end;
  align-items: center;
  gap: var(--space-sm);
}

/* 打开结果文件夹按钮（位于「开始测试」左侧） */
.folder-open-btn {
  flex: none;
  height: 30px;
  padding: 0 var(--space-md);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s, background 0.15s;
}

.folder-open-btn:hover {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.folder-open-btn :deep(svg),
.folder-open-btn :deep(.iconify) {
  width: 14px;
  height: 14px;
}

.test-btn {
  height: 34px;
  padding: 0 var(--space-lg);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-accent-primary);
  background: var(--color-accent-bg);
  color: var(--color-accent-light);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
  cursor: pointer;
  transition: opacity 0.15s, background 0.15s;
}

.test-btn:hover:not(:disabled) {
  background: var(--color-accent-bg-hover);
}

.test-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.test-btn :deep(svg),
.test-btn :deep(.iconify) {
  width: 15px;
  height: 15px;
}

/* 图片输入 */
.test-hint {
  margin: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.test-required {
  color: var(--color-error);
  margin-left: 2px;
}

.test-optional {
  margin-left: 4px;
  font-weight: var(--font-weight-regular);
  color: var(--color-text-hint);
}

.image-input-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

.image-pick-btn {
  flex: none;
  height: 32px;
  padding: 0 var(--space-md);
  border-radius: var(--radius-sm);
  border: 1px dashed var(--color-border-default);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.image-pick-btn:hover:not(:disabled) {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.image-pick-btn :deep(svg),
.image-pick-btn :deep(.iconify) {
  width: 15px;
  height: 15px;
}

.image-pick-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.hidden-input {
  display: none;
}

.image-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.image-clear-btn {
  flex: none;
  width: 26px;
  height: 26px;
  border-radius: var(--radius-sm);
  border: 0;
  background: transparent;
  color: var(--color-text-hint);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.image-clear-btn:hover {
  background: rgba(239, 68, 68, 0.15);
  color: var(--color-error);
}

.image-clear-btn :deep(svg),
.image-clear-btn :deep(.iconify) {
  width: 14px;
  height: 14px;
}

.test-result {
  margin-top: var(--space-sm);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  overflow: hidden;
}

.test-result.result-ok {
  border-color: rgba(16, 185, 129, 0.4);
  background: rgba(16, 185, 129, 0.08);
}

.test-result.result-fail {
  border-color: rgba(239, 68, 68, 0.4);
  background: rgba(239, 68, 68, 0.08);
}

.result-meta {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
}

.result-ok .result-state-icon {
  color: var(--color-success);
}

.result-fail .result-state-icon {
  color: var(--color-error);
}

.result-ok .result-state-text {
  color: var(--color-success);
}

.result-fail .result-state-text {
  color: var(--color-error);
}

.result-content {
  margin: 0;
  padding: var(--space-sm) var(--space-md) var(--space-md);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 320px;
  overflow-y: auto;
}

.result-download {
  margin-left: auto;
  flex: none;
  height: 26px;
  padding: 0 var(--space-sm);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: var(--font-size-xs);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.result-download:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.result-download :deep(svg),
.result-download :deep(.iconify) {
  width: 13px;
  height: 13px;
}

.result-image-wrap {
  padding: var(--space-md);
  display: flex;
  justify-content: center;
  background: var(--color-bg-page);
}

.result-image {
  max-width: 100%;
  max-height: 420px;
  border-radius: var(--radius-sm);
  object-fit: contain;
}
</style>
