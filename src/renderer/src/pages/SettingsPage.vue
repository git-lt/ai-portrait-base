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
              <p class="pane-desc">按供应商分组管理，同一供应商下可添加多个模型。</p>
            </div>
            <div class="pane-head-actions">
              <button class="ghost-btn" :disabled="providerUsageLoading || loading" @click="loadProviderUsage">
                <UIcon name="i-lucide-refresh-cw" class="btn-icon" :class="{ spin: providerUsageLoading }" />
                <span>刷新余额</span>
              </button>
              <button class="primary-btn" :disabled="loading" @click="openProviderModal()">
                <UIcon name="i-lucide-plus" class="btn-icon" />
                <span>添加供应商</span>
              </button>
            </div>
          </div>

          <!-- 加载中 -->
          <div v-if="loading && !models.length" class="state-tip">
            <span class="spinner" />
            <span>加载中…</span>
          </div>

          <!-- 空态 -->
          <div v-else-if="!models.length && !providers.length" class="empty-state">
            <UIcon name="i-lucide-cpu" class="empty-icon" />
            <p class="empty-text">还没有配置任何供应商</p>
            <p class="empty-hint">添加一个供应商，即可在其下添加多个模型</p>
            <button class="primary-btn" @click="openProviderModal()">
              <UIcon name="i-lucide-plus" class="btn-icon" />
              <span>添加供应商</span>
            </button>
          </div>

          <!-- 模型列表（按供应商分类 → 供应商 → 模型分组） -->
          <template v-else>
            <section v-for="group in categoryGroups" :key="group.category" class="category-section">
              <div class="category-section-head">
                <div class="category-title-row">
                  <UIcon :name="group.icon" class="category-section-icon" />
                  <span class="category-section-title">{{ group.label }}</span>
                  <span class="category-section-count">{{ group.providerCount }} 个供应商 · {{ group.modelCount }} 个模型</span>
                </div>
              </div>

              <div class="provider-table-wrap">
                <table class="provider-table">
                  <thead>
                    <tr>
                      <th>供应商</th>
                      <th>类型</th>
                      <th>BaseUrl</th>
                      <th>模型</th>
                      <th>今日费用</th>
                      <th>余额</th>
                      <th>状态</th>
                      <th class="action-col">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="p in group.providers" :key="p.id">
                      <td>
                        <div class="provider-cell">
                          <span class="provider-name">{{ p.name }}</span>
                        </div>
                      </td>
                      <td>
                        <span class="provider-type mono ellipsis">{{ p.provider?.type || '—' }}</span>
                      </td>
                      <td>
                        <span class="provider-host mono ellipsis">{{ p.apiBaseUrl }}</span>
                      </td>
                      <td>
                        <div class="provider-models-cell">
                          <div v-if="p.items.length" class="provider-models-preview mono">
                            <span v-for="m in p.items" :key="m.id" class="model-inline" :class="{ 'is-default': m.isDefault }">
                              <span class="ellipsis">{{ m.modelId }}</span>
                              <button
                                type="button"
                                class="icon-btn model-default-btn"
                                :class="{ active: m.isDefault }"
                                :title="m.isDefault ? '已是默认模型' : '设置为默认模型'"
                                :disabled="m.isDefault || !!defaultingId"
                                @click.stop="toggleDefault(m)"
                              >
                                <UIcon v-if="defaultingId === m.id" name="i-lucide-loader-circle" class="spin" />
                                <UIcon v-else name="i-lucide-star" />
                              </button>
                              <span v-if="m.isDefault" class="default-badge mini">默认</span>
                            </span>
                          </div>
                          <span v-else class="muted-text">未添加模型</span>
                        </div>
                      </td>
                      <td>
                        <span class="money-text" :class="{ error: providerUsageOf(p.id)?.ok === false }">
                          {{ formatProviderTodayCost(p.id) }}
                        </span>
                      </td>
                      <td>
                        <span class="money-text" :class="{ error: providerUsageOf(p.id)?.ok === false }">
                          {{ formatProviderBalance(p.id) }}
                        </span>
                      </td>
                      <td>
                        <span v-if="p.provider?.enabled" class="status-badge status-on">启用</span>
                        <span v-else-if="p.provider" class="status-badge status-off">停用</span>
                        <span v-else class="muted-text">未归属</span>
                      </td>
                      <td>
                        <div class="card-actions">
                          <button v-if="p.provider" class="icon-btn" title="编辑供应商" @click="openProviderModal(p.provider)">
                            <UIcon name="i-lucide-pencil" />
                          </button>
                          <button
                            v-if="p.provider"
                            class="icon-btn danger"
                            title="删除供应商"
                            :disabled="deletingProviderId === p.id"
                            @click="onDeleteProvider(p.provider)"
                          >
                            <UIcon v-if="deletingProviderId === p.id" name="i-lucide-loader-circle" class="spin" />
                            <UIcon v-else name="i-lucide-trash-2" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          </template>

        </div><!-- /content-pane models -->

        <!-- ============ 模型测试 ============ -->
        <div v-show="activeSection === 'model-test'" class="content-pane">
          <section class="model-test-mock">
            <div class="mock-card-fill mock-workbench-panel">
              <div class="mock-section">
                <div class="mock-section-head">
                  <label class="mock-section-title">参考图</label>
                  <div class="mock-head-actions">
                    <UButton
                      icon="i-lucide-upload"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      :loading="test.uploading"
                      @click="pickImage"
                    >
                      上传
                    </UButton>
                    <UButton
                      v-if="test.imagePath"
                      icon="i-lucide-x"
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      square
                      title="移除参考图"
                      @click="clearImage"
                    />
                  </div>
                </div>
                <input
                  ref="imageInputRef"
                  type="file"
                  :accept="ACCEPTED_IMAGE_TYPES"
                  class="hidden-input"
                  @change="onImageChange"
                />
                <div v-if="referencePreviewUrl" class="mock-reference-preview">
                  <img :src="referencePreviewUrl" alt="参考图" />
                  <span v-if="test.imageName" class="mock-reference-name ellipsis">{{ test.imageName }}</span>
                </div>
                <div v-else class="mock-empty-box mock-reference-empty">
                  <UIcon name="i-lucide-image" class="mock-empty-icon" />
                  <span>{{ test.uploading ? '图片处理中…' : `暂无参考图，可上传或粘贴 ${IMAGE_FORMAT_LABEL}` }}</span>
                </div>
                <p v-if="test.uploadError" class="field-error">{{ test.uploadError }}</p>
              </div>

              <div class="mock-section">
                <div class="mock-section-head">
                  <label class="mock-section-title">提示词</label>
                </div>
                <UTextarea
                  v-model="mockPrompt"
                  color="neutral"
                  :rows="7"
                  placeholder="描述画面主体、风格、构图、光线和用途"
                  class="mock-textarea"
                />
              </div>

              <div class="mock-form-grid mock-form-grid-two">
                <div class="mock-section">
                  <label class="mock-section-title">模型</label>
                  <div class="mock-model-row">
                    <USelect
                      v-model="mockModelId"
                      color="neutral"
                      :items="mockModelItems"
                      placeholder="请选择模型"
                      class="mock-model-select"
                    />
                    <UButton
                      icon="i-lucide-refresh-cw"
                      color="neutral"
                      variant="outline"
                      :loading="loading"
                      square
                      title="刷新模型列表"
                      @click="loadModels"
                    />
                  </div>
                </div>

                <div class="mock-section">
                  <label class="mock-section-title">生成张数</label>
                  <UInput
                    v-model="mockCount"
                    color="neutral"
                    type="number"
                    :min="1"
                    :max="10"
                    class="mock-number-input"
                  />
                </div>
              </div>

              <div class="mock-form-grid">
                <div class="mock-section">
                  <label class="mock-section-title">宽高比</label>
                  <USelect
                    v-model="mockAspectRatio"
                    color="neutral"
                    :items="mockAspectItems"
                    class="mock-model-select"
                  />
                </div>

                <div class="mock-section">
                  <label class="mock-section-title">生成质量</label>
                  <USelect
                    v-model="mockQuality"
                    color="neutral"
                    :items="mockQualityItems"
                    class="mock-model-select"
                  />
                </div>

                <div class="mock-section">
                  <label class="mock-section-title">分辨率</label>
                  <USelect
                    v-model="mockResolution"
                    color="neutral"
                    :items="mockResolutionItems"
                    class="mock-model-select"
                  />
                </div>
              </div>

              <div class="mock-footer-action">
                <UButton
                  icon="i-lucide-sparkles"
                  color="primary"
                  size="lg"
                  block
                  :loading="test.running"
                  :disabled="!canRunWorkbench"
                  class="mock-primary-button"
                  @click="runWorkbenchGenerate"
                >
                  {{ test.running ? '生成中…' : '开始生成' }}
                </UButton>
              </div>
            </div>

            <div class="mock-card-fill mock-result-panel">
              <div v-if="test.running" class="mock-empty-box mock-result-empty">
                <UIcon name="i-lucide-loader-circle" class="mock-result-main-icon spin" />
                <span>正在生成图片…</span>
                <span class="mock-result-timer">已耗时 {{ formatLatency(testElapsedMs) }}</span>
              </div>
              <div v-else-if="test.result?.ok && test.result.kind === 'text'" class="mock-result-text">
                <pre>{{ test.result.content }}</pre>
              </div>
              <div v-else-if="test.result && !test.result.ok" class="mock-empty-box mock-result-empty mock-result-error">
                <UIcon name="i-lucide-circle-alert" class="mock-result-main-icon" />
                <span>{{ test.result.error }}</span>
              </div>
              <div v-else-if="previewingImage" class="mock-result-preview">
                <button
                  type="button"
                  class="mock-result-image-btn"
                  title="点击放大预览（支持缩放/旋转）"
                  @click="openImageViewer(previewingImage.dataUrl, previewingImageSize)"
                >
                  <img
                    :src="previewingImage.dataUrl"
                    alt="生成结果"
                    @load="onPreviewImageLoad"
                  />
                  <span class="mock-result-zoom-hint">
                    <UIcon name="i-lucide-zoom-in" />
                    点击放大
                  </span>
                  <span v-if="previewingImageSize" class="mock-result-size-tag">
                    {{ previewingImageSize }}
                  </span>
                  <span
                    v-if="latestLatencyText"
                    class="mock-result-latency-tag"
                  >
                    <UIcon name="i-lucide-timer" />
                    耗时 {{ latestLatencyText }}
                  </span>
                </button>
              </div>
              <div v-else class="mock-empty-box mock-result-empty">
                <div class="mock-result-icons">
                  <UIcon name="i-lucide-inbox" class="mock-result-sub-icon" />
                </div>
                <span>还没有生成图片</span>
              </div>

              <div class="mock-history-strip">
                <div class="mock-card-head">
                  <div class="mock-history-title-group">
                    <h3 class="mock-section-title">生成记录</h3>
                    <UBadge color="neutral" variant="soft">{{ testImages.length }}</UBadge>
                  </div>
                  <UButton
                    icon="i-lucide-folder-open"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    title="在系统文件管理器中打开测试图目录"
                    @click="openOutputsDir"
                  >
                    打开目录
                  </UButton>
                </div>
                <div class="mock-history-scroll">
                  <div
                    v-for="image in testImages"
                    :key="image.path"
                    class="mock-history-tile"
                    :class="{ active: selectedTestImage?.path === image.path }"
                    :title="image.prompt"
                    tabindex="0"
                    role="button"
                    @click="selectedTestImage = image"
                    @keydown.enter="selectedTestImage = image"
                  >
                    <img :src="image.dataUrl" :alt="image.name" />
                    <div class="mock-history-tile-overlay">
                      <button
                        type="button"
                        class="mock-tile-action mock-tile-action-preview"
                        title="放大预览"
                        @click.stop="openImageViewer(image.dataUrl)"
                      >
                        <UIcon name="i-lucide-eye" />
                      </button>
                      <button
                        type="button"
                        class="mock-tile-action mock-tile-action-template"
                        title="添加到模板库"
                        @click.stop="openAddTemplateModal(image)"
                      >
                        <UIcon name="i-lucide-book-plus" />
                      </button>
                      <button
                        type="button"
                        class="mock-tile-action mock-tile-action-delete"
                        :disabled="deletingTestImageId === image.path"
                        title="删除"
                        @click.stop="onDeleteTestImage(image)"
                      >
                        <UIcon v-if="deletingTestImageId !== image.path" name="i-lucide-trash-2" />
                        <UIcon v-else name="i-lucide-loader-circle" class="spin" />
                      </button>
                    </div>
                  </div>
                  <div v-if="!testImages.length" class="mock-history-tile mock-history-tile-empty">
                    <UIcon name="i-lucide-history" class="mock-empty-icon" />
                    <span>暂无生成记录</span>
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div><!-- /content-pane model-test -->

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

          <!-- 异步生图 -->
          <section class="setting-card">
            <div class="setting-row">
              <div class="setting-row-info">
                <div class="setting-row-text">
                  <h3 class="setting-row-title">异步生图</h3>
                  <p class="setting-row-desc">
                    默认关闭：调用模型生图接口，直接返回生成图片（base64）。开启后改为走异步接口提交任务并轮询生成状态。
                  </p>
                </div>
              </div>
              <div class="setting-row-actions">
                <USwitch
                  :model-value="asyncGen.enabled"
                  :disabled="asyncGen.saving"
                  @update:model-value="onAsyncGenChange"
                />
              </div>
            </div>
            <p v-if="asyncGen.error" class="row-error">{{ asyncGen.error }}</p>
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

    <!-- 供应商弹窗（添加/编辑供应商共用，内含模型管理） -->
    <UModal v-model:open="providerModalOpen" :title="editingProviderId ? '编辑供应商' : '添加供应商'" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <form class="model-form" @submit.prevent="onProviderSubmit">
          <div class="field">
            <label class="field-label">名称 <span class="required-mark">*</span></label>
            <UInput v-model="providerForm.name" color="neutral" placeholder="例如：OpenAI" class="w-full" />
            <p v-if="providerErrors.name" class="field-error">{{ providerErrors.name }}</p>
          </div>

          <div class="field">
            <label class="field-label">BaseUrl <span class="required-mark">*</span></label>
            <UInput v-model="providerForm.apiBaseUrl" color="neutral" placeholder="https://api.example.com/v1" class="w-full" />
            <p v-if="providerErrors.apiBaseUrl" class="field-error">{{ providerErrors.apiBaseUrl }}</p>
          </div>

          <div class="field">
            <label class="field-label">协议类型 <span class="required-mark">*</span></label>
            <USelect
              v-model="providerForm.protocol"
              color="neutral"
              :items="protocolItems"
              placeholder="选择协议类型"
              class="w-full"
            />
            <p v-if="providerErrors.protocol" class="field-error">{{ providerErrors.protocol }}</p>
          </div>

          <div class="field">
            <label class="field-label">供应商类型</label>
            <UInput v-model="providerForm.type" color="neutral" placeholder="例如：sub2api" class="w-full" />
          </div>

          <div class="field">
            <label class="field-label">APIKey <span class="required-mark">*</span></label>
            <div class="secret-input-wrap">
              <UInput
                v-model="providerForm.apiKey"
                color="neutral"
                :type="showProviderApiKey ? 'text' : 'password'"
                placeholder="sk-..."
                class="w-full secret-input"
              />
              <button
                type="button"
                class="secret-toggle"
                :title="showProviderApiKey ? '隐藏 APIKey' : '查看 APIKey'"
                @click="showProviderApiKey = !showProviderApiKey"
              >
                <UIcon :name="showProviderApiKey ? 'i-lucide-eye-off' : 'i-lucide-eye'" />
              </button>
            </div>
            <p v-if="providerErrors.apiKey" class="field-error">{{ providerErrors.apiKey }}</p>
          </div>

          <div class="field">
            <label class="field-label">分类 <span class="required-mark">*</span></label>
            <USelect
              v-model="providerForm.category"
              color="neutral"
              :items="categoryItems"
              placeholder="选择供应商分类"
              class="w-full"
            />
            <p v-if="providerErrors.category" class="field-error">{{ providerErrors.category }}</p>
          </div>

          <p v-if="providerFormError" class="form-error">{{ providerFormError }}</p>

          <!-- 当前供应商下的模型管理（草稿，随供应商一次性提交） -->
          <div class="provider-models-in-modal">
            <div class="provider-list-title">
              该供应商下的模型
              <span class="provider-models-count">{{ providerDraftModels.length }}</span>
            </div>

            <!-- 添加模型行 -->
            <div class="add-model-row">
              <UInput
                v-model="quickModel.modelId"
                color="neutral"
                placeholder="模型ID，如 gpt-4o"
                class="add-model-input"
                @keyup.enter.prevent="addQuickModel"
              />
              <UButton
                type="button"
                icon="i-lucide-plus"
                color="primary"
                variant="soft"
                size="md"
                square
                title="添加模型"
                :disabled="!quickModel.modelId.trim()"
                @click="addQuickModel"
              />
            </div>

            <!-- 模型列表 -->
            <div v-for="m in providerDraftModels" :key="m.id" class="provider-model-item">
              <span class="pmi-model mono ellipsis">{{ m.modelId }}</span>
              <span v-if="m.isDefault" class="default-badge small"><UIcon name="i-lucide-star" /><span>默认</span></span>
              <button
                type="button"
                class="icon-btn"
                :class="{ active: !!m.isDefault }"
                :title="m.isDefault ? '已是默认模型' : '设为默认模型'"
                @click.stop="setDraftDefaultModel(m.id)"
              >
                <UIcon name="i-lucide-star" />
              </button>
              <button
                type="button"
                class="icon-btn danger"
                title="移除模型"
                @click.stop="removeDraftModel(m.id)"
              >
                <UIcon name="i-lucide-trash-2" />
              </button>
            </div>
            <p v-if="!providerDraftModels.length" class="empty-mini">还没有模型，在上方添加</p>
          </div>

        </form>
      </template>

      <template #footer>
        <div class="modal-footer">
          <UButton color="neutral" variant="ghost" :disabled="providerSubmitting" @click="providerModalOpen = false">关闭</UButton>
          <UButton color="primary" :loading="providerSubmitting" @click="onProviderSubmit">
            {{ editingProviderId ? '保存修改' : '添加' }}
          </UButton>
        </div>
      </template>
    </UModal>

    <!-- 添加测试生成图到模板库 -->
    <UModal v-model:open="addTemplateModalOpen" title="添加到模板库" :ui="{ content: 'max-w-lg' }">
      <template #body>
        <form class="model-form" @submit.prevent="onSubmitTemplateFromTestImage">
          <div v-if="templateSourceImage" class="template-source-card">
            <img :src="templateSourceImage.dataUrl" :alt="templateSourceImage.name" />
            <div class="template-source-info">
              <span class="template-source-label">生成提示词</span>
              <p>{{ templateSourceImage.prompt || '无提示词' }}</p>
              <span class="template-source-model">模型：{{ templateSourceImage.modelId || DEFAULT_TEMPLATE_MODEL_ID }}</span>
            </div>
          </div>

          <div class="field">
            <label class="field-label">分类 <span class="required-mark">*</span></label>
            <USelect
              v-model="addTemplateForm.category"
              color="neutral"
              :items="templateCategoryItems"
              placeholder="选择模板分类"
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
          <UButton color="primary" :loading="addTemplateSubmitting" @click="onSubmitTemplateFromTestImage">确认添加</UButton>
        </div>
      </template>
    </UModal>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue';
import { api as viewerApi } from 'v-viewer';
import type { ModelCategory, ModelConfig, Provider, ProviderProtocol } from '../types/window';

type SelectItem<T extends string> = { label: string; value: T };

/**
 * 命令式弹出图片查看器（v-viewer）：支持滚轮缩放、拖拽平移、旋转、翻转、全屏。
 * 单图模式（无画廊翻页），深色背景。标题显示图片尺寸（如「1024 × 1024」），不显示文件名。
 * 优先用已缓存的尺寸；缺省时用 Image 预加载拿自然尺寸后再弹出（失败则无标题）。
 */
async function openImageViewer(src: string, cachedSize?: string) {
  let title: string | false = cachedSize || false;
  if (!title) {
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
  }
  viewerApi({
    images: [src],
    options: { title, navbar: false, initialViewIndex: 0 }
  });
}

/** 当前预览图的自然尺寸文本（如「1024 × 1024」），随预览图切换而更新 */
const previewingImageSize = ref<string | null>(null);

/** 预览图 <img> 加载完成时，记录其自然尺寸用于右下角标签与 viewer 标题 */
function onPreviewImageLoad(e: Event) {
  const img = e.target as HTMLImageElement;
  if (img.naturalWidth && img.naturalHeight) {
    previewingImageSize.value = `${img.naturalWidth} × ${img.naturalHeight}`;
  } else {
    previewingImageSize.value = null;
  }
}

const CATEGORY_ITEMS: SelectItem<ModelCategory>[] = [
  { label: '文本对话', value: 'image-recognition' },
  { label: '图片生成', value: 'image-generation' }
];

const PROTOCOL_ITEMS: SelectItem<ProviderProtocol>[] = [
  { label: 'openai', value: 'openai' },
  { label: 'gemini', value: 'gemini' }
];

const categoryItems = CATEGORY_ITEMS;
const protocolItems = PROTOCOL_ITEMS;

const TEMPLATE_CATEGORY_ORDER = [
  '职业形象',
  '标准证件',
  '毕业记念',
  '宝宝写真',
  '生活写真',
  '动漫卡通',
  '国风古风'
] as const;
type TemplateCategory = (typeof TEMPLATE_CATEGORY_ORDER)[number] | (string & {});
type TemplateCategoryItem = { label: string; value: TemplateCategory };
type TemplateRow = { category?: string };
const DEFAULT_TEMPLATE_MODEL_ID = 'gpt-image-2';

/* ---------- 设置页分区 ---------- */
type SettingsSection = 'models' | 'model-test' | 'general' | 'about';
const SECTIONS: { value: SettingsSection; label: string; icon: string }[] = [
  { value: 'models', label: '模型管理', icon: 'i-lucide-cpu' },
  { value: 'model-test', label: '模型测试', icon: 'i-lucide-flask-conical' },
  { value: 'general', label: '通用设置', icon: 'i-lucide-settings-2' },
  { value: 'about', label: '关于', icon: 'i-lucide-info' }
];
const activeSection = ref<SettingsSection>('models');

// 预填一段用于测试模型图像生成能力的提示词
const DEFAULT_TEST_PROMPT = '一只可爱的橘猫坐在木质窗台上，午后阳光斜射，毛发细节清晰可见，电影级光影，浅景深背景虚化，8K 高清写实摄影，专业人像镜头质感';
const mockPrompt = ref(DEFAULT_TEST_PROMPT);
type MockAspectRatio = '1:1' | '3:2' | '2:3' | '4:3' | '3:4' | '16:9' | '9:16' | 'auto';
type MockQuality = 'low' | 'medium' | 'high';
type MockResolution = '1k' | '2k' | '4k';
const mockAspectRatio = ref<MockAspectRatio>('1:1');
const mockQuality = ref<MockQuality>('medium');
const mockResolution = ref<MockResolution>('2k');
const mockCount = ref(1);
const mockModelId = ref('');
const referencePreviewUrl = ref<string | null>(null);
type TestImageRecord = {
  id: string;
  name: string;
  path: string;
  dataUrl: string;
  prompt: string;
  modelId: string;
  providerName?: string | null;
  createdAt: string;
};
const testImages = ref<TestImageRecord[]>([]);
const selectedTestImage = ref<TestImageRecord | null>(null);
const deletingTestImageId = ref<string | null>(null);
const templateCategoryItems = ref<TemplateCategoryItem[]>(TEMPLATE_CATEGORY_ORDER.map((category) => ({ label: category, value: category })));
const addTemplateModalOpen = ref(false);
const templateSourceImage = ref<TestImageRecord | null>(null);
const addTemplateSubmitting = ref(false);
const addTemplateError = ref<string | null>(null);
const addTemplateForm = reactive({
  category: TEMPLATE_CATEGORY_ORDER[0] as TemplateCategory,
  name: '',
  tags: ''
});
const addTemplateErrors = reactive({
  category: '',
  name: ''
});
const mockAspectItems: { label: string; value: MockAspectRatio }[] = [
  { label: '1:1', value: '1:1' },
  { label: '3:2', value: '3:2' },
  { label: '2:3', value: '2:3' },
  { label: '4:3', value: '4:3' },
  { label: '3:4', value: '3:4' },
  { label: '16:9', value: '16:9' },
  { label: '9:16', value: '9:16' },
  { label: '自动', value: 'auto' }
];
const mockQualityItems: { label: string; value: MockQuality }[] = [
  { label: '低', value: 'low' },
  { label: '中', value: 'medium' },
  { label: '高', value: 'high' }
];
const mockResolutionItems: { label: string; value: MockResolution }[] = [
  { label: '1K', value: '1k' },
  { label: '2K', value: '2k' },
  { label: '4K', value: '4k' }
];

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

/* ---------- 异步生图开关 ---------- */
// 默认关闭：走同步模型生图接口（接口直接返回 base64 图片）
// 开启后：走异步接口提交生图任务并轮询状态（异步链路暂未实现）
const ASYNC_GEN_SETTING_KEY = 'async-image-generation';
const asyncGen = reactive<{ enabled: boolean; saving: boolean; error: string | null }>({
  enabled: false,
  saving: false,
  error: null
});

async function loadAsyncGen() {
  asyncGen.error = null;
  try {
    const raw = await window.portraitbase.getSetting(ASYNC_GEN_SETTING_KEY);
    asyncGen.enabled = raw === '1';
  } catch (err) {
    console.error('[SettingsPage] 读取异步生图开关失败：', err);
    asyncGen.error = '读取失败，请重启应用后重试';
  }
}

async function onAsyncGenChange(value: boolean) {
  if (asyncGen.saving) return;
  asyncGen.saving = true;
  asyncGen.error = null;
  try {
    const res = await window.portraitbase.setSetting({
      key: ASYNC_GEN_SETTING_KEY,
      value: value ? '1' : '0'
    });
    if (!res.ok) {
      asyncGen.error = res.error || '保存失败';
      return;
    }
    asyncGen.enabled = value;
  } catch (err) {
    console.error('[SettingsPage] 保存异步生图开关失败：', err);
    asyncGen.error = '保存失败，请重启应用后重试';
  } finally {
    asyncGen.saving = false;
  }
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
  // 加载缓存统计、输出目录与异步生图开关
  loadCacheStats();
  loadOutputPath();
  loadAsyncGen();
});

function categoryLabel(value: ModelCategory): string {
  return CATEGORY_ITEMS.find((c) => c.value === value)?.label ?? value;
}

function maskKey(key: string): string {
  if (!key) return '';
  if (key.length <= 8) return '••••';
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

/** 格式化耗时：统一显示为分钟 */
/** 把单次生成的耗时格式化为「12.3s」或「1m05s」 */
function formatLatency(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '-';
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  const totalSec = Math.round(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m${s.toString().padStart(2, '0')}s`;
}

/** 生成进行中的累计耗时（毫秒），用于「已耗时」实时显示 */
const testStartTime = ref<number | null>(null);
const testElapsedMs = ref(0);
let testTimerId: ReturnType<typeof setInterval> | null = null;

function startTestTimer() {
  stopTestTimer();
  testStartTime.value = Date.now();
  testElapsedMs.value = 0;
  testTimerId = setInterval(() => {
    if (testStartTime.value != null) testElapsedMs.value = Date.now() - testStartTime.value;
  }, 100);
}

function stopTestTimer() {
  if (testTimerId != null) {
    clearInterval(testTimerId);
    testTimerId = null;
  }
  testStartTime.value = null;
}

const models = ref<ModelConfig[]>([]);
const providers = ref<Provider[]>([]);
type ProviderUsage = Awaited<ReturnType<typeof window.portraitbase.listProviderUsage>>[string];
const providerUsageMap = ref<Record<string, ProviderUsage>>({});
const providerUsageLoading = ref(false);
const loading = ref(false);
const deletingId = ref<string | null>(null);
const defaultingId = ref<string | null>(null);
const collapsedProviders = ref<Set<string>>(new Set());

async function loadProviderUsage() {
  providerUsageLoading.value = true;
  providerUsageMap.value = {};
  try {
    providerUsageMap.value = await window.portraitbase.listProviderUsage();
  } catch (err) {
    console.error('[SettingsPage] listProviderUsage 失败：', err);
  } finally {
    providerUsageLoading.value = false;
  }
}

async function loadModels() {
  loading.value = true;
  try {
    const [list, provs] = await Promise.all([
      window.portraitbase.listModels(),
      window.portraitbase.listProviders()
    ]);
    models.value = list;
    providers.value = provs;
    if (!mockModelId.value || !list.some((m) => m.id === mockModelId.value)) {
      mockModelId.value = list.find((m) => m.category === 'image-generation' && m.enabled !== 0)?.id || '';
    }
  } finally {
    loading.value = false;
  }
}

function providerUsageOf(providerId: string): ProviderUsage | undefined {
  return providerUsageMap.value[providerId];
}

function formatMoney(value: number, unit: string): string {
  const symbol = unit === 'USD' ? '$' : `${unit} `;
  return `${symbol}${value.toFixed(4)}`;
}

function isSub2ApiProvider(providerId: string): boolean {
  return providers.value.find((p) => p.id === providerId)?.type === 'sub2api';
}

function formatProviderTodayCost(providerId: string): string {
  if (!isSub2ApiProvider(providerId)) return '—';
  const usage = providerUsageOf(providerId);
  if (!usage) return providerUsageLoading.value ? '查询中…' : '—';
  if (!usage.ok) return '查询失败';
  return formatMoney(usage.todayCost, usage.unit);
}

function formatProviderBalance(providerId: string): string {
  if (!isSub2ApiProvider(providerId)) return '—';
  const usage = providerUsageOf(providerId);
  if (!usage) return providerUsageLoading.value ? '查询中…' : '—';
  if (!usage.ok) return '查询失败';
  return formatMoney(usage.balance, usage.unit);
}

onMounted(loadModels);

/* ---------- 供应商分类分组 ---------- */
type ProviderGroup = {
  id: string;
  name: string;
  apiBaseUrl: string;
  category: ModelCategory;
  items: ModelConfig[];
  isVirtual: boolean;
  provider?: Provider;
};

type CategoryGroup = {
  category: ModelCategory;
  label: string;
  icon: string;
  providers: ProviderGroup[];
  providerCount: number;
  modelCount: number;
};

const CATEGORY_ICON: Record<ModelCategory, string> = {
  'image-generation': 'i-lucide-image-plus',
  'image-recognition': 'i-lucide-message-square-text'
};

const categoryGroups = computed<CategoryGroup[]>(() => {
  const providerIds = new Set(providers.value.map((p) => p.id));
  const providerGroups: ProviderGroup[] = providers.value.map((p) => ({
    id: p.id,
    name: p.name,
    apiBaseUrl: p.apiBaseUrl,
    category: p.category,
    items: models.value.filter((m) => m.providerId === p.id),
    isVirtual: false,
    provider: p
  }));

  const ungroupedByCategory = new Map<ModelCategory, ModelConfig[]>();
  for (const m of models.value.filter((m) => !m.providerId || !providerIds.has(m.providerId))) {
    const list = ungroupedByCategory.get(m.category) ?? [];
    list.push(m);
    ungroupedByCategory.set(m.category, list);
  }
  for (const [category, items] of ungroupedByCategory) {
    providerGroups.push({
      id: `__ungrouped_${category}__`,
      name: '未归属供应商',
      apiBaseUrl: '旧版模型配置或供应商已删除',
      category,
      items,
      isVirtual: true
    });
  }

  return CATEGORY_ITEMS.map((categoryItem) => {
    const groupedProviders = providerGroups.filter((p) => p.category === categoryItem.value);
    return {
      category: categoryItem.value,
      label: categoryItem.label,
      icon: CATEGORY_ICON[categoryItem.value],
      providers: groupedProviders,
      providerCount: groupedProviders.filter((p) => !p.isVirtual).length,
      modelCount: groupedProviders.reduce((sum, p) => sum + p.items.length, 0)
    };
  }).filter((group) => group.providers.length > 0);
});

function toggleProvider(id: string) {
  const next = new Set(collapsedProviders.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  collapsedProviders.value = next;
}

/* ---------- 供应商管理 ---------- */
const providerModalOpen = ref(false);
const providerSubmitting = ref(false);
const showProviderApiKey = ref(false);
const editingProviderId = ref<string | null>(null);
const deletingProviderId = ref<string | null>(null);
const providerFormError = ref<string | null>(null);

const providerForm = reactive({
  name: '',
  apiBaseUrl: '',
  protocol: 'openai' as ProviderProtocol,
  type: '',
  apiKey: '',
  category: 'image-generation' as ModelCategory
});
const providerErrors = reactive<Record<string, string>>({
  name: '',
  apiBaseUrl: '',
  protocol: '',
  apiKey: '',
  category: ''
});

type ProviderModelDraft = {
  id: string;
  modelId: string;
  remark?: string;
  isDefault?: boolean;
  createdAt?: string;
};

const providerDraftModels = ref<ProviderModelDraft[]>([]);

function resetProviderForm() {
  providerForm.name = '';
  providerForm.apiBaseUrl = '';
  providerForm.protocol = 'openai';
  providerForm.type = '';
  providerForm.apiKey = '';
  providerForm.category = 'image-generation';
  providerDraftModels.value = [];
  showProviderApiKey.value = false;
  editingProviderId.value = null;
  providerFormError.value = null;
  quickModel.modelId = '';
  Object.keys(providerErrors).forEach((k) => (providerErrors[k] = ''));
}

function openProviderModal(p?: Provider) {
  resetProviderForm();
  if (p) {
    editingProviderId.value = p.id;
    providerForm.name = p.name;
    providerForm.apiBaseUrl = p.apiBaseUrl;
    providerForm.protocol = p.protocol || 'openai';
    providerForm.type = p.type || '';
    providerForm.apiKey = p.apiKey;
    providerForm.category = p.category;
    providerDraftModels.value = models.value
      .filter((m) => m.providerId === p.id)
      .map((m) => ({
        id: m.id,
        modelId: m.modelId,
        remark: m.remark ?? undefined,
        isDefault: !!m.isDefault,
        createdAt: m.createdAt
      }));
  }
  providerModalOpen.value = true;
}

/** 供应商弹窗内快速添加模型（草稿，不立即落库） */
const quickModel = reactive<{ modelId: string }>({
  modelId: ''
});

function addQuickModel() {
  const modelId = quickModel.modelId.trim();
  if (!modelId) return;
  if (providerDraftModels.value.some((m) => m.modelId === modelId)) {
    providerFormError.value = '该模型已在列表中';
    return;
  }
  providerDraftModels.value = [
    ...providerDraftModels.value,
    {
      id: `mc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      modelId
    }
  ];
  quickModel.modelId = '';
  providerFormError.value = null;
}

function normalizedProviderDraftModels(): ProviderModelDraft[] {
  const drafts = providerDraftModels.value
    .map((m) => ({ ...m, modelId: m.modelId.trim() }))
    .filter((m) => !!m.modelId);
  const pendingModelId = quickModel.modelId.trim();
  if (pendingModelId && !drafts.some((m) => m.modelId === pendingModelId)) {
    drafts.push({
      id: `mc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
      modelId: pendingModelId
    });
  }
  return drafts;
}

function removeDraftModel(id: string) {
  providerDraftModels.value = providerDraftModels.value.filter((m) => m.id !== id);
}

function setDraftDefaultModel(id: string) {
  providerDraftModels.value = providerDraftModels.value.map((m) => ({
    ...m,
    isDefault: m.id === id
  }));
}

function genProviderId(): string {
  return `prov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

async function saveProviderWithFallback(payload: {
  provider: {
    id: string;
    name: string;
    protocol: ProviderProtocol;
    apiBaseUrl: string;
    apiKey: string;
    category: ModelCategory;
    type: string;
    enabled: number;
    priority: number;
    createdAt?: string;
  };
  models: ProviderModelDraft[];
}) {
  const api = window.portraitbase;
  if (typeof api.saveProviderWithModels === 'function') {
    try {
      return await api.saveProviderWithModels(payload);
    } catch (err) {
      console.warn('[SettingsPage] saveProviderWithModels 不可用，降级为分步保存：', err);
    }
  }

  const providerRes = await api.saveProvider(payload.provider);
  if (!providerRes.ok) return { ok: false, error: '供应商保存失败' };

  const keepIds = new Set(payload.models.map((m) => m.id));
  const staleModels = models.value.filter((m) => m.providerId === payload.provider.id && !keepIds.has(m.id));
  for (const m of staleModels) {
    const res = await api.deleteModel(m.id);
    if (!res.ok) return { ok: false, error: res.error || `删除旧模型「${m.modelId}」失败` };
  }

  for (const m of payload.models) {
    if (!m.modelId.trim()) continue;
    const res = await api.saveModel({
      id: m.id,
      name: m.modelId,
      baseUrl: payload.provider.apiBaseUrl,
      apiKey: payload.provider.apiKey,
      modelId: m.modelId,
      category: payload.provider.category,
      remark: m.remark,
      enabled: 1,
      isDefault: !!m.isDefault,
      providerId: payload.provider.id,
      createdAt: m.createdAt
    });
    if (!res.ok) return res;
  }

  return { ok: true };
}

async function onProviderSubmit() {
  if (providerSubmitting.value) return;
  providerFormError.value = null;
  providerErrors.name = providerForm.name.trim() ? '' : '请输入名称';
  providerErrors.apiBaseUrl = providerForm.apiBaseUrl.trim() ? '' : '请输入 BaseUrl';
  providerErrors.protocol = providerForm.protocol ? '' : '请选择协议类型';
  providerErrors.apiKey = providerForm.apiKey.trim() ? '' : '请输入 APIKey';
  providerErrors.category = providerForm.category ? '' : '请选择分类';
  if (
    providerErrors.name ||
    providerErrors.apiBaseUrl ||
    providerErrors.protocol ||
    providerErrors.apiKey ||
    providerErrors.category
  ) return;

  providerSubmitting.value = true;
  try {
    const existing = editingProviderId.value
      ? providers.value.find((p) => p.id === editingProviderId.value)
      : undefined;
    const submittedId = editingProviderId.value || genProviderId();
    const submittedModels = normalizedProviderDraftModels();
    const res = await saveProviderWithFallback({
      provider: {
        id: submittedId,
        name: providerForm.name.trim(),
        protocol: providerForm.protocol,
        apiBaseUrl: providerForm.apiBaseUrl.trim(),
        apiKey: providerForm.apiKey.trim(),
        category: providerForm.category,
        type: providerForm.type.trim(),
        enabled: 1,
        priority: 1,
        createdAt: existing?.createdAt
      },
      models: submittedModels
    });
    if (!res.ok) {
      providerFormError.value = res.error || '保存失败';
      return;
    }
    providerModalOpen.value = false;
    resetProviderForm();
    await loadModels();
  } catch (err) {
    console.error('[SettingsPage] 供应商保存失败：', err);
    providerFormError.value = err instanceof Error ? `保存失败：${err.message}` : '保存失败，请重试。';
  } finally {
    providerSubmitting.value = false;
  }
}

async function onDeleteProvider(p: Provider) {
  if (deletingProviderId.value) return;
  const cnt = models.value.filter((m) => m.providerId === p.id).length;
  const msg = cnt > 0
    ? `供应商「${p.name}」下有 ${cnt} 个模型，删除后这些模型将变为未归属（仍可用）。确认删除？`
    : `确认删除供应商「${p.name}」？`;
  if (!window.confirm(msg)) return;
  deletingProviderId.value = p.id;
  try {
    await window.portraitbase.deleteProvider(p.id);
    await loadModels();
    if (editingProviderId.value === p.id) resetProviderForm();
  } finally {
    deletingProviderId.value = null;
  }
}

/* ---------- 测试结果目录 ---------- */
const outputsDirPath = ref('');
const hasTestImages = ref(false);

async function loadTemplateCategoryItems() {
  try {
    const config = (await window.portraitbase.listConfig()) as { templates?: TemplateRow[] };
    const customCategories = Array.from(new Set(
      (config.templates ?? [])
        .map((row) => row.category?.trim())
        .filter((category): category is string => Boolean(category) && !TEMPLATE_CATEGORY_ORDER.includes(category as (typeof TEMPLATE_CATEGORY_ORDER)[number]))
    )).sort((a, b) => a.localeCompare(b, 'zh'));
    templateCategoryItems.value = [
      ...TEMPLATE_CATEGORY_ORDER.map((category) => ({ label: category, value: category })),
      ...customCategories.map((category) => ({ label: category, value: category as TemplateCategory }))
    ];
  } catch (err) {
    console.error('[SettingsPage] 加载模板分类失败：', err);
  }
}

async function refreshTestImages() {
  try {
    const [dirRes, rows] = await Promise.all([
      window.portraitbase.listTestImages(),
      window.portraitbase.listTestGenerations()
    ]);
    outputsDirPath.value = dirRes.dir || '';
    hasTestImages.value = rows.length > 0;
    const records = await Promise.all(
      rows.map(async (row) => {
        const data = await window.portraitbase.readFileData(row.filePath);
        if (!data.ok) return null;
        return {
          id: row.id,
          name: row.filePath.split(/[\\/]/).pop() || row.filePath,
          path: row.filePath,
          dataUrl: data.dataUrl,
          prompt: row.prompt,
          modelId: row.modelId,
          providerName: row.providerName,
          createdAt: row.createdAt
        } satisfies TestImageRecord;
      })
    );
    testImages.value = records.filter((item): item is TestImageRecord => !!item);
    if (!selectedTestImage.value && testImages.value.length) {
      selectedTestImage.value = testImages.value[0];
    }
  } catch (err) {
    console.error('[SettingsPage] 加载测试生成记录失败：', err);
  }
}
onMounted(() => {
  document.addEventListener('paste', onPaste);
  refreshTestImages();
  loadTemplateCategoryItems();
});
onUnmounted(() => {
  document.removeEventListener('paste', onPaste);
  // 离开页面时清理计时器，避免内存泄漏
  stopTestTimer();
});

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

/* ---------- 模型卡片：编辑入口（打开所属供应商弹窗） ---------- */
/** 点模型卡片的「编辑」：定位其所属供应商并打开供应商弹窗 */
function openProviderModalForModel(m: ModelConfig) {
  const p = providers.value.find((x) => x.id === m.providerId);
  if (p) openProviderModal(p);
  else openProviderModal();
}

async function onDelete(m: ModelConfig) {
  if (deletingId.value) return;
  if (!window.confirm(`确认删除模型「${m.modelId}」？`)) return;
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
  const provider = providers.value.find((p) => p.id === m.providerId);
  const category = provider?.category || m.category;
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
        category,
        remark: m.remark ?? undefined,
        isDefault: false,
        providerId: m.providerId ?? null,
        createdAt: m.createdAt
      });
    } else {
      await window.portraitbase.setDefaultModel({ id: m.id, category });
    }
    await loadModels();
  } finally {
    defaultingId.value = null;
  }
}

/* ---------- 模型测试 ---------- */
import { compressImage, validateImage } from '../utils/imageCompress';
import { ACCEPTED_IMAGE_TYPES, IMAGE_FORMAT_LABEL, getImageFileFromPaste, isEditablePasteTarget } from '../utils/imageUpload';

type TestOkResult = {
  ok: true;
  kind: 'text' | 'image';
  content: string;
  savedPath?: string;
  mimeType?: string;
  latencyMs: number;
};
type TestState = {
  selectedProviderId: string;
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
  selectedProviderId: '',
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

/** 测试面板：供应商下拉选项 */
const providerSelectItems = computed(() =>
  providers.value
    .filter((p) => models.value.some((m) => m.providerId === p.id))
    .map((p) => ({ label: p.name, value: p.id }))
);

/** 测试面板：选中供应商下的模型下拉选项（级联） */
const testModelItems = computed(() => {
  if (!test.selectedProviderId) return [];
  return models.value
    .filter((m) => m.providerId === test.selectedProviderId)
    .map((m) => ({ label: `${m.name}（${m.modelId}）`, value: m.id }));
});

const mockModelItems = computed(() => {
  const imageModels = models.value
    .filter((m) => m.category === 'image-generation' && m.enabled !== 0)
    .map((m) => {
      const providerName = providers.value.find((p) => p.id === m.providerId)?.name || '未归属供应商';
      return { label: `${m.modelId}（${providerName}）`, value: m.id };
    });
  if (imageModels.length) return imageModels;
  return [{ label: '请选择模型', value: 'placeholder', disabled: true }];
});

const selectedWorkbenchModel = computed(
  () => models.value.find((m) => m.id === mockModelId.value) || null
);

const canRunWorkbench = computed(() => {
  const count = Number(mockCount.value);
  return !test.running && !test.uploading && !!selectedWorkbenchModel.value && !!mockPrompt.value.trim() && count >= 1;
});

/**
 * 结果展示区当前要显示的图片记录。
 * 优先级：用户从历史记录中主动选中的项 > 刚生成成功的 test.result（回退）。
 * 这样点击「预览」切换历史图时，结果区会真正跟随切换，
 * 而不会被 test.result 这个「最后一次生成」分支长期占住。
 */
const previewingImage = computed<TestImageRecord | null>(() => {
  if (selectedTestImage.value) return selectedTestImage.value;
  if (test.result?.ok && test.result.kind === 'image') {
    return {
      id: 'latest',
      name: '生成结果',
      path: test.result.savedPath || '',
      dataUrl: `data:${test.result.mimeType || 'image/png'};base64,${test.result.content}`,
      prompt: mockPrompt.value,
      modelId: selectedWorkbenchModel.value?.modelId || '',
      providerName: '',
      createdAt: new Date().toISOString()
    };
  }
  return null;
});

/**
 * 结果区「生成耗时」文案：仅在显示刚生成成功的 test.result（而非用户选中的历史图）时才有意义。
 * 历史图没有耗时数据，故此时返回 null（不显示耗时标签）。
 */
const latestLatencyText = computed(() => {
  if (selectedTestImage.value) return null;
  if (test.result?.ok && test.result.kind === 'image' && typeof test.result.latencyMs === 'number') {
    return formatLatency(test.result.latencyMs);
  }
  return null;
});

/** 切换供应商时清空已选模型 */
function onTestProviderChange() {
  test.selectedModelId = '';
  test.result = null;
}

const selectedTestModel = computed(
  () => models.value.find((m) => m.id === test.selectedModelId) || null
);

const selectedTestProvider = computed(
  () => providers.value.find((p) => p.id === test.selectedProviderId) || null
);

const selectedTestCategory = computed<ModelCategory | null>(
  () => selectedTestProvider.value?.category ?? null
);

/** 该分类是否必须上传图片（文本对话必填；图片生成可选，作图生图参考） */
function needsImage(category: ModelCategory): boolean {
  return category === 'image-recognition';
}

/** 选中的供应商分类是否必须有图片 */
const imageRequired = computed(
  () => !!selectedTestCategory.value && needsImage(selectedTestCategory.value)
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
  () => selectedTestCategory.value === 'image-generation'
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
  const category = selectedTestCategory.value;
  if (!category) return '请先选择供应商和模型';
  switch (category) {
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

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function uploadTestImage(f: File) {
  // 清理上一张
  test.uploadError = null;
  if (test.imagePath) {
    await window.portraitbase.deleteUpload(test.imagePath);
  }
  test.imagePath = null;
  test.imageName = null;
  referencePreviewUrl.value = null;

  // 校验
  const validate = await validateImage(f);
  if (!validate.ok) {
    test.uploadError = validate.error;
    return;
  }
  try {
    referencePreviewUrl.value = await fileToDataUrl(f);
  } catch {
    referencePreviewUrl.value = null;
  }

  // 压缩
  test.uploading = true;
  let compressed;
  try {
    compressed = await compressImage(f, 1024);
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

async function onImageChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  input.value = ''; // 允许重复选择同一文件
  if (f) await uploadTestImage(f);
}

function onPaste(event: ClipboardEvent) {
  if (activeSection.value !== 'model-test' || test.uploading || test.running || isEditablePasteTarget(event.target)) return;
  const pasted = getImageFileFromPaste(event);
  if (!pasted) return;

  event.preventDefault();
  void uploadTestImage(pasted);
}

async function clearImage() {
  if (test.imagePath) {
    await window.portraitbase.deleteUpload(test.imagePath);
  }
  test.imagePath = null;
  test.imageName = null;
  test.uploadError = null;
  referencePreviewUrl.value = null;
}

async function runTest() {
  if (test.running) return;
  const model = selectedTestModel.value;
  if (!model) {
    test.result = { ok: false, error: '请选择要测试的模型' };
    return;
  }
  const category = selectedTestCategory.value;
  if (!category) {
    test.result = { ok: false, error: '请选择供应商' };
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
      category,
      baseUrl: model.baseUrl,
      apiKey: model.apiKey,
      modelId: model.modelId,
      modelConfigId: model.id,
      prompt,
      imagePath: test.imagePath || undefined,
      imageGen: category === 'image-generation'
        ? {
            quality: gen.quality,
            resolution: gen.resolution,
            aspectRatio: gen.aspectRatio
          }
        : undefined
    });
  } catch (err) {
    console.error('[SettingsPage] testModel 失败：', err);
    test.result = {
      ok: false,
      error: '测试失败：主进程通道未就绪，请完全重启应用（npm run dev）后再试。'
    };
  } finally {
    // 先解除「生成中」，让结果（test.result 已带 base64）立即渲染，
    // 历史列表刷新延后到后台异步执行，避免拖慢首屏。
    test.running = false;
  }
  if (test.result?.ok && test.result.kind === 'image' && test.result.savedPath) {
    await refreshTestImages();
  }
}

async function runWorkbenchGenerate() {
  if (test.running) return;
  const model = selectedWorkbenchModel.value;
  if (!model) {
    test.result = { ok: false, error: '请选择要测试的模型' };
    return;
  }
  const prompt = mockPrompt.value.trim();
  if (!prompt) {
    test.result = { ok: false, error: '请输入提示词' };
    return;
  }

  const count = Math.max(1, Math.min(10, Math.round(Number(mockCount.value) || 1)));
  mockCount.value = count;
  test.running = true;
  test.result = null;
  selectedTestImage.value = null;
  startTestTimer();

  try {
    for (let index = 0; index < count; index += 1) {
      const aspectRatio = mockAspectRatio.value === 'auto' ? undefined : mockAspectRatio.value;
      test.result = await window.portraitbase.testModel({
        category: 'image-generation',
        baseUrl: model.baseUrl,
        apiKey: model.apiKey,
        modelId: model.modelId,
        modelConfigId: model.id,
        prompt,
        imagePath: test.imagePath || undefined,
        imageGen: {
          quality: mockQuality.value,
          resolution: mockResolution.value,
          ...(aspectRatio ? { aspectRatio } : {})
        }
      });
      if (!test.result.ok) break;
    }
  } catch (err) {
    console.error('[SettingsPage] workbench generate 失败：', err);
    test.result = {
      ok: false,
      error: err instanceof Error ? `生成失败：${err.message}` : '生成失败，请重试。'
    };
  } finally {
    // 生成一结束就立刻解除「生成中」状态：
    // test.result 已携带 base64，结果区可马上渲染刚生成的图片，
    // 无需等待历史列表刷新（refreshTestImages 会重新读取所有测试图，较慢）。
    stopTestTimer();
    test.running = false;
  }

  // 历史记录刷新在后台异步进行，不阻塞结果首屏展示。
  // 完成后再把「选中项」指向刚生成的图，使历史条同步高亮。
  if (test.result?.ok && test.result.kind === 'image') {
    await refreshTestImages();
    if (test.result.savedPath) {
      selectedTestImage.value = testImages.value.find((item) => item.path === test.result?.savedPath) || null;
    }
  }
}

function parseTemplateTagInput(input: string): string[] {
  return Array.from(new Set(input.split(/[,，、\n]/).map((tag) => tag.trim()).filter(Boolean)));
}

function resetAddTemplateForm() {
  templateSourceImage.value = null;
  addTemplateForm.category = templateCategoryItems.value[0]?.value ?? TEMPLATE_CATEGORY_ORDER[0];
  addTemplateForm.name = '';
  addTemplateForm.tags = '';
  addTemplateErrors.category = '';
  addTemplateErrors.name = '';
  addTemplateError.value = null;
}

watch(addTemplateModalOpen, (open) => {
  if (!open && !addTemplateSubmitting.value) resetAddTemplateForm();
});

function getTemplateDefaultName(image: TestImageRecord) {
  return (image.name || '测试生成图').replace(/\.[^.]+$/, '');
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

function openAddTemplateModal(image: TestImageRecord) {
  templateSourceImage.value = image;
  addTemplateForm.category = templateCategoryItems.value[0]?.value ?? TEMPLATE_CATEGORY_ORDER[0];
  addTemplateForm.name = getTemplateDefaultName(image);
  addTemplateForm.tags = '';
  addTemplateErrors.category = '';
  addTemplateErrors.name = '';
  addTemplateError.value = null;
  addTemplateModalOpen.value = true;
  void loadTemplateCategoryItems();
}

function validateAddTemplateForm() {
  addTemplateErrors.category = addTemplateForm.category ? '' : '请选择分类';
  addTemplateErrors.name = addTemplateForm.name.trim() ? '' : '请输入图片名称';
  return !addTemplateErrors.category && !addTemplateErrors.name;
}

async function onSubmitTemplateFromTestImage() {
  if (addTemplateSubmitting.value) return;
  addTemplateError.value = null;
  if (!templateSourceImage.value) {
    addTemplateError.value = '请选择要添加的生成图';
    return;
  }
  if (!validateAddTemplateForm()) return;

  addTemplateSubmitting.value = true;
  try {
    const source = templateSourceImage.value;
    const name = addTemplateForm.name.trim();
    const { bytes, mimeType } = await dataUrlToImageBytes(source.dataUrl);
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
      category: addTemplateForm.category,
      name,
      params: {},
      prompt: source.prompt,
      sampleImages: [imageRes.path],
      coverImage: imageRes.path,
      modelId: source.modelId?.trim() || DEFAULT_TEMPLATE_MODEL_ID,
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
  } catch (err) {
    console.error('[SettingsPage] 添加到模板库失败：', err);
    addTemplateError.value = err instanceof Error ? err.message : '添加失败，请重试';
  } finally {
    addTemplateSubmitting.value = false;
  }
}

async function revealImage(filePath: string) {
  try {
    await window.portraitbase.revealFile(filePath);
  } catch (err) {
    console.error('[SettingsPage] revealFile 失败：', err);
  }
}

/** 删除一条测试生成图：确认后调用主进程删文件+DB，乐观更新列表与当前选中项 */
async function onDeleteTestImage(image: TestImageRecord) {
  if (deletingTestImageId.value) return;
  if (!window.confirm('确认删除这张测试生成图？删除后不可恢复。')) return;
  deletingTestImageId.value = image.path;
  const wasSelected = selectedTestImage.value?.path === image.path;
  // 乐观删除，体验更顺
  const prevIndex = testImages.value.findIndex((item) => item.path === image.path);
  testImages.value = testImages.value.filter((item) => item.path !== image.path);
  try {
    const res = await window.portraitbase.deleteTestImage(image.path);
    if (!res.ok) {
      console.error('[SettingsPage] 删除测试生成图失败：', res.error);
      // 失败则回滚列表
      await refreshTestImages();
      return;
    }
    // 修正选中项：被删的是当前选中 → 取相邻项；否则保持不变
    if (wasSelected) {
      const next = testImages.value[Math.min(prevIndex, testImages.value.length - 1)] || null;
      selectedTestImage.value = next;
    }
    hasTestImages.value = testImages.value.length > 0;
  } catch (err) {
    console.error('[SettingsPage] 删除测试生成图异常：', err);
    await refreshTestImages();
  } finally {
    deletingTestImageId.value = null;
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
.category-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.category-section + .category-section {
  margin-top: var(--space-lg);
}

.category-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 2px;
}

.category-title-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

.category-section-icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--color-accent-light);
}

.category-section-title {
  flex: none;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.category-section-count {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.provider-group {
  margin-bottom: var(--space-sm);
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  overflow: hidden;
}

.provider-head {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px var(--space-md);
  background: var(--color-bg-input);
  cursor: pointer;
  user-select: none;
  border-bottom: 1px solid var(--color-border-default);
  transition: background 0.15s;
}

.provider-head:hover {
  background: var(--color-bg-elevated, rgba(255, 255, 255, 0.06));
}

.provider-group.collapsed .provider-head {
  border-bottom: 0;
}

.provider-chev {
  flex: none;
  width: 14px;
  height: 14px;
  color: var(--color-text-hint);
  transition: transform 0.2s ease;
}

.provider-chev.rotated {
  transform: rotate(-90deg);
}

.provider-icon {
  flex: none;
  width: 15px;
  height: 15px;
  color: var(--color-accent-light);
}

.provider-name {
  flex: none;
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-semibold);
  color: var(--color-text-primary);
}

.provider-host {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.provider-edit {
  flex: none;
}

.provider-body {
  padding: var(--space-sm) var(--space-md);
}

.group-tag {
  height: 22px;
  padding: 0 var(--space-sm);
  border-radius: var(--radius-full);
  font-size: var(--font-size-xs);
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

/* 顶部操作按钮组 */
.pane-head-actions {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.ghost-btn {
  flex: none;
  height: 36px;
  padding: 0 var(--space-md);
  border-radius: var(--radius-md);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-card);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  display: inline-flex;
  align-items: center;
  gap: var(--space-sm);
  cursor: pointer;
  transition: border-color 0.15s, color 0.15s;
}

.ghost-btn:hover:not(:disabled) {
  border-color: var(--color-accent-primary);
  color: var(--color-accent-light);
}

.ghost-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

/* 供应商弹窗内已有列表 */
.provider-list-in-modal {
  margin-top: var(--space-md);
  border-top: 1px solid var(--color-border-default);
  padding-top: var(--space-md);
}

.provider-list-title {
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  margin-bottom: var(--space-sm);
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.provider-models-count {
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: var(--color-bg-input);
  color: var(--color-text-secondary);
  font-size: 10px;
}

/* 供应商弹窗内：当前供应商的模型管理 */
.provider-models-in-modal {
  margin-top: var(--space-md);
  border-top: 1px solid var(--color-border-default);
  padding-top: var(--space-md);
}

.add-model-row {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: var(--space-sm);
}

.add-model-input {
  flex: 1 1 auto;
  min-width: 0;
}



.provider-model-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-sm);
  background: var(--color-bg-input);
  margin-bottom: 4px;
}

.pmi-model {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.default-badge.small {
  height: 18px;
  padding: 0 6px;
  font-size: 10px;
}

.default-badge.small :deep(svg) {
  width: 10px;
  height: 10px;
}

.empty-mini {
  margin: 0;
  padding: var(--space-sm);
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
  text-align: center;
}

.provider-list-item {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  border-radius: var(--radius-sm);
  border: 1px solid var(--color-border-default);
  margin-bottom: 6px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}

.provider-list-item:hover {
  background: var(--color-bg-input);
}

.provider-list-item.active {
  border-color: var(--color-accent-primary);
  background: var(--color-accent-bg);
}

.pli-name {
  flex: none;
  font-size: var(--font-size-sm);
  color: var(--color-text-primary);
}

.pli-host {
  flex: 1 1 auto;
  min-width: 0;
  font-size: var(--font-size-xs);
  color: var(--color-text-hint);
}

.provider-table-wrap {
  overflow: hidden;
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
}

.provider-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
  font-size: var(--font-size-xs);
}

.provider-table th,
.provider-table td {
  min-height: 32px;
  padding: 6px var(--space-sm);
  border-bottom: 1px solid var(--color-border-subtle);
  vertical-align: middle;
  text-align: left;
}

.provider-table th {
  height: 28px;
  color: var(--color-text-label);
  font-size: var(--font-size-xs);
  font-weight: var(--font-weight-medium);
  background: rgba(255, 255, 255, 0.018);
}

.provider-table tbody tr:last-child td {
  border-bottom: 0;
}

.provider-table tbody tr:hover {
  background: var(--color-bg-input);
}

.provider-table th:nth-child(1),
.provider-table td:nth-child(1) {
  width: 13%;
}

.provider-table th:nth-child(2),
.provider-table td:nth-child(2) {
  width: 70px;
}

.provider-table th:nth-child(3),
.provider-table td:nth-child(3) {
  width: 22%;
}

.provider-table th:nth-child(4),
.provider-table td:nth-child(4) {
  width: 26%;
}

.provider-table th:nth-child(5),
.provider-table td:nth-child(5),
.provider-table th:nth-child(6),
.provider-table td:nth-child(6) {
  width: 82px;
}

.provider-table th:nth-child(7),
.provider-table td:nth-child(7) {
  width: 60px;
}

.provider-table .action-col,
.provider-table td:last-child {
  width: 64px;
  text-align: right;
}

.provider-table td:last-child .card-actions {
  justify-content: flex-end;
}

.provider-cell,
.provider-models-cell {
  display: flex;
  align-items: flex-start;
  gap: 6px;
  min-width: 0;
}

.provider-type {
  color: var(--color-text-secondary);
}

.provider-models-preview {
  min-width: 0;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 3px;
  color: var(--color-text-secondary);
}

.model-inline {
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 4px;
  line-height: 18px;
}

.model-inline.is-default {
  color: var(--color-text-primary);
}

.model-default-btn {
  flex: none;
}

.model-default-btn.active {
  color: var(--color-success);
}

.default-badge.mini {
  height: 16px;
  margin-left: 3px;
  padding: 0 5px;
  font-size: 10px;
  vertical-align: 1px;
}

.money-text {
  color: var(--color-text-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: var(--font-size-xs);
}

.money-text.error {
  color: var(--color-error);
}

.status-badge {
  display: inline-flex;
  align-items: center;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--radius-full);
  font-size: 10px;
  font-weight: var(--font-weight-medium);
}

.status-on {
  background: rgba(16, 185, 129, 0.15);
  color: var(--color-success);
}

.status-off {
  background: rgba(245, 158, 11, 0.14);
  color: var(--color-alert);
}

.default-badge {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  height: 18px;
  padding: 0 6px;
  border-radius: var(--radius-full);
  font-size: 10px;
  font-weight: var(--font-weight-medium);
  background: rgba(16, 185, 129, 0.15);
  color: var(--color-success);
}

.default-badge :deep(svg),
.default-badge :deep(.iconify) {
  width: 10px;
  height: 10px;
}

.model-name {
  font-size: var(--font-size-sm);
  font-weight: var(--font-weight-medium);
  color: var(--color-text-primary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.model-remark {
  display: inline-block;
  max-width: 100%;
  min-width: 0;
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  vertical-align: middle;
}

.muted-text {
  color: var(--color-text-disabled);
  font-size: var(--font-size-xs);
}

.card-actions {
  display: flex;
  gap: 2px;
  flex: none;
}

.icon-btn {
  width: 24px;
  height: 24px;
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
  width: 13px;
  height: 13px;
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

.secret-input-wrap {
  position: relative;
}

.secret-input :deep(input) {
  padding-right: 38px;
}

.secret-toggle {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: var(--radius-sm);
  background: transparent;
  color: var(--color-text-hint);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.secret-toggle:hover {
  background: var(--color-bg-input);
  color: var(--color-text-primary);
}

.secret-toggle :deep(svg),
.secret-toggle :deep(.iconify) {
  width: 14px;
  height: 14px;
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

.template-source-card {
  display: grid;
  grid-template-columns: calc(var(--space-xl) * 3) minmax(0, 1fr);
  gap: var(--space-md);
  align-items: stretch;
  padding: var(--space-sm);
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-bg-panel);
}

.template-source-card img {
  display: block;
  width: 100%;
  aspect-ratio: 3 / 4;
  object-fit: cover;
  border-radius: var(--radius-sm);
  background: var(--color-bg-input);
}

.template-source-info {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-xs);
}

.template-source-label {
  color: var(--color-text-label);
  font-size: var(--font-size-xs);
}

.template-source-info p {
  margin: 0;
  max-height: calc(var(--space-xl) * 4);
  overflow: auto;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
  white-space: pre-wrap;
  word-break: break-word;
}

.template-source-model {
  color: var(--color-text-hint);
  font-size: var(--font-size-xs);
  line-height: var(--line-height-xs);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.template-tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
}

.template-tag-chip {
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

.modal-footer {
  display: flex;
  justify-content: flex-end;
  gap: var(--space-sm);
}

.required-mark {
  color: var(--color-error);
  margin-left: 2px;
}

/* 模型测试静态工作台 */
.model-test-mock {
  display: grid;
  grid-template-columns: minmax(420px, 560px) minmax(420px, 1fr);
  gap: var(--space-lg);
  min-height: calc(100vh - var(--topbar-h) - var(--space-xl) * 2);
}

.mock-workbench-panel,
.mock-result-panel {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-lg);
}

.mock-card-fill {
  min-width: 0;
}

.mock-card-head,
.mock-section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-md);
  min-width: 0;
}

.mock-card-title,
.mock-page-title {
  margin: 0;
  color: var(--color-text-primary);
  font-weight: var(--font-weight-semibold);
}

.mock-card-title {
  font-size: var(--font-size-lg);
  line-height: var(--line-height-lg);
}

.mock-page-title {
  font-size: var(--font-size-2xl);
  line-height: var(--line-height-2xl);
}

.mock-card-desc {
  margin: var(--space-xs) 0 0;
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
}

.mock-toolbar,
.mock-head-actions {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  flex-wrap: wrap;
}

.mock-section {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
}

.mock-form-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--space-md);
}

.mock-form-grid-two {
  grid-template-columns: minmax(0, 3fr) minmax(120px, 2fr);
}

.mock-section-title {
  color: var(--color-text-primary);
  font-size: var(--font-size-base);
  font-weight: var(--font-weight-semibold);
  line-height: var(--line-height-base);
}

.mock-textarea,
.mock-model-select,
.mock-number-input {
  width: 100%;
}

.mock-model-row {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
}

.mock-model-row .mock-model-select {
  display: flex;
  flex: 1 1 auto;
  min-width: 0;
  width: 100%;
}

.mock-model-row .mock-model-select :deep(button) {
  width: 100%;
}

.mock-empty-box {
  border: 1px dashed var(--color-border-default);
  border-radius: var(--radius-lg);
  background: var(--color-bg-panel);
  color: var(--color-text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
}

.mock-history-empty {
  flex: 1 1 auto;
  min-height: 220px;
  flex-direction: column;
  gap: var(--space-sm);
}

.mock-reference-empty {
  min-height: 120px;
  gap: var(--space-sm);
}

.mock-reference-preview {
  position: relative;
  min-height: 160px;
  border: 1px solid var(--color-border-default);
  border-radius: var(--radius-lg);
  background: var(--color-bg-panel);
  overflow: hidden;
}

.mock-reference-preview img {
  display: block;
  width: 100%;
  max-height: 260px;
  object-fit: contain;
}

.mock-reference-name {
  position: absolute;
  left: var(--space-sm);
  right: var(--space-sm);
  bottom: var(--space-sm);
  padding: var(--space-xs) var(--space-sm);
  border-radius: var(--radius-sm);
  background: rgba(0, 0, 0, 0.45);
  color: #fff;
  font-size: var(--font-size-xs);
}

.mock-result-empty {
  flex: 1 1 auto;
  min-height: 380px;
  flex-direction: column;
  gap: var(--space-lg);
}

.mock-empty-icon {
  width: 24px;
  height: 24px;
  color: var(--color-text-hint);
}

.mock-result-icons {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--space-lg);
  color: var(--color-text-hint);
}

.mock-result-main-icon {
  width: 48px;
  height: 48px;
}

.mock-result-sub-icon {
  width: 56px;
  height: 56px;
  opacity: 0.45;
}

.mock-result-preview,
.mock-result-text {
  flex: 1 1 auto;
  min-height: 380px;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-default);
  background: var(--color-bg-panel);
  overflow: hidden;
}

.mock-result-preview {
  display: flex;
  flex-direction: column;
}

/* 点击放大预览的图片容器 */
.mock-result-image-btn {
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  margin: 0;
  border: 0;
  background: transparent;
  cursor: zoom-in;
  overflow: hidden;
}

.mock-result-image-btn img {
  max-width: 100%;
  max-height: 100%;
  width: auto;
  height: auto;
  object-fit: contain;
}

/* hover 时浮现的「点击放大」提示 */
.mock-result-zoom-hint {
  position: absolute;
  left: 50%;
  bottom: var(--space-md);
  transform: translateX(-50%);
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  padding: var(--space-xs) var(--space-md);
  border-radius: var(--radius-md);
  background: rgba(5, 0, 16, 0.7);
  color: #fff;
  font-size: var(--font-size-sm);
  opacity: 0;
  transition: opacity 0.15s ease;
  pointer-events: none;
}

.mock-result-image-btn:hover .mock-result-zoom-hint,
.mock-result-image-btn:focus-visible .mock-result-zoom-hint {
  opacity: 1;
}

/* 结果区图片右下角尺寸标签 */
.mock-result-size-tag {
  position: absolute;
  right: var(--space-sm);
  bottom: var(--space-sm);
  padding: 2px var(--space-sm);
  border-radius: var(--radius-sm);
  background: rgba(5, 0, 16, 0.7);
  color: #fff;
  font-size: var(--font-size-xs);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

/* 结果区图片左下角生成耗时标签 */
.mock-result-latency-tag {
  position: absolute;
  left: var(--space-sm);
  bottom: var(--space-sm);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px var(--space-sm);
  border-radius: var(--radius-sm);
  background: rgba(5, 0, 16, 0.7);
  color: #fff;
  font-size: var(--font-size-xs);
  font-variant-numeric: tabular-nums;
  pointer-events: none;
}

.mock-result-latency-tag [class*='i-lucide'] {
  width: 12px;
  height: 12px;
}

.mock-result-actions {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-sm);
  padding: var(--space-sm) var(--space-md);
  border-top: 1px solid var(--color-border-default);
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
}

.mock-result-meta {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mock-result-action-group {
  display: flex;
  align-items: center;
  gap: var(--space-xs);
  flex: none;
}

.mock-result-text pre {
  margin: 0;
  padding: var(--space-md);
  max-height: 380px;
  overflow: auto;
  color: var(--color-text-primary);
  font-size: var(--font-size-sm);
  white-space: pre-wrap;
  word-break: break-word;
}

.mock-result-error {
  border-color: rgba(239, 68, 68, 0.36);
  color: var(--color-error);
}

.mock-help-text {
  margin: 0;
  color: var(--color-text-hint);
  font-size: var(--font-size-sm);
  line-height: var(--line-height-sm);
}

.mock-history-strip {
  display: flex;
  flex-direction: column;
  gap: var(--space-sm);
  padding-top: var(--space-md);
  border-top: 1px solid var(--color-border-default);
}

.mock-history-scroll {
  display: flex;
  gap: var(--space-sm);
  overflow-x: auto;
  overflow-y: hidden;
  padding-bottom: var(--space-xs);
}

.mock-history-tile {
  position: relative;
  /* 3:4 竖向比例 */
  flex: 0 0 78px;
  width: 78px;
  height: 104px;
  border: 1px dashed var(--color-border-default);
  border-radius: var(--radius-md);
  background: var(--color-bg-panel);
  color: var(--color-text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: var(--space-xs);
  font-size: var(--font-size-sm);
  padding: 0;
  overflow: hidden;
  cursor: pointer;
}

.mock-history-tile.active {
  border-color: var(--color-accent-primary);
}

.mock-history-tile img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

/* hover 时在右上角浮现的操作按钮（预览 / 删除） */
.mock-history-tile-overlay {
  position: absolute;
  top: 4px;
  right: 4px;
  display: flex;
  flex-direction: column;
  gap: 4px;
  opacity: 0;
  transition: opacity 0.15s ease;
}

.mock-history-tile:hover .mock-history-tile-overlay,
.mock-history-tile:focus-within .mock-history-tile-overlay {
  opacity: 1;
}

/* 操作按钮：深底 + 白图标，保证在任意缩略图上都清晰可见 */
.mock-tile-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 0;
  border-radius: var(--radius-sm);
  color: #fff;
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.mock-tile-action .icon,
.mock-tile-action [class*='i-lucide'] {
  width: 14px;
  height: 14px;
}

.mock-tile-action-preview {
  background: rgba(16, 5, 27, 0.78);
}

.mock-tile-action-preview:hover {
  background: var(--color-accent-primary);
}

.mock-tile-action-template {
  background: rgba(16, 5, 27, 0.78);
}

.mock-tile-action-template:hover {
  background: var(--color-accent-primary);
}

.mock-tile-action-delete {
  background: rgba(16, 5, 27, 0.78);
}

.mock-tile-action-delete:hover {
  background: var(--color-error);
}

.mock-tile-action:disabled {
  cursor: progress;
  opacity: 0.85;
}

.mock-history-tile-empty {
  flex-direction: column;
}

.mock-history-title-group {
  display: flex;
  align-items: center;
  gap: var(--space-sm);
  min-width: 0;
}

/* 生成进行中「已耗时」文字 */
.mock-result-timer {
  color: var(--color-text-hint);
  font-size: var(--font-size-sm);
  font-variant-numeric: tabular-nums;
}

.mock-footer-action {
  margin-top: auto;
}

.mock-primary-button {
  min-height: 44px;
}

@media (max-width: 1120px) {
  .model-test-mock {
    grid-template-columns: 1fr;
  }

  .mock-result-empty {
    min-height: 360px;
  }
}

@media (max-width: 720px) {
  .mock-form-grid {
    grid-template-columns: 1fr;
  }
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
