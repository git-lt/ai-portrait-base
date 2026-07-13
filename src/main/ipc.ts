import { ipcMain, BrowserWindow } from 'electron';
import type { Dialog } from 'electron';
import { DatabaseService } from './services/database.js';
import { FileService } from './services/files.js';
import { TaskService } from './services/tasks.js';
import { AiService } from './services/ai.js';
import { StatsService } from './services/stats.js';
import { LoggerService } from './services/logger.js';
import type { LogLevel } from './services/logger.js';
import fs from 'node:fs';
import path from 'node:path';

export function registerIpcHandlers(deps: {
  db: DatabaseService;
  files: FileService;
  tasks: TaskService;
  ai: AiService;
  stats: StatsService;
  dialog: typeof import('electron').dialog;
  logger: LoggerService;
}) {
  const logger = deps.logger;

  /**
   * 解析当前生效的模板封面图存储目录：
   * 优先取 settings.templatesDir，无值或不可写则回退默认 ~/.portraitbase/data/templates。
   * 始终 ensureDir，避免落盘时缺目录。
   */
  function resolveTemplatesDir(): string {
    const defaultDir = deps.files.getPaths().templatesDir;
    let dir = defaultDir;
    try {
      const row = deps.db.raw().prepare(`SELECT value FROM settings WHERE key = ?`).get('templatesDir') as { value?: string } | undefined;
      if (row?.value && row.value.trim()) {
        dir = path.resolve(row.value.trim());
      }
    } catch {
      dir = defaultDir;
    }
    try {
      deps.files.ensureDir(dir);
    } catch {
      // 自定义目录不可创建时回退默认（不抛错，保证可用）
      dir = defaultDir;
      deps.files.ensureDir(dir);
    }
    return dir;
  }

  /**
   * 解析当前生效的生成图片输出目录：
   * 优先取 settings.outputsDir，无值或不可写则回退默认 ~/.portraitbase/data/outputs。
   * 模板目录实现的同款模式。
   */
  function resolveOutputsDir(): string {
    const defaultDir = deps.files.getPaths().outputsDir;
    let dir = defaultDir;
    try {
      const row = deps.db.raw().prepare(`SELECT value FROM settings WHERE key = ?`).get('outputsDir') as { value?: string } | undefined;
      if (row?.value && row.value.trim()) {
        dir = path.resolve(row.value.trim());
      }
    } catch {
      dir = defaultDir;
    }
    try {
      deps.files.ensureDir(dir);
    } catch {
      dir = defaultDir;
      deps.files.ensureDir(dir);
    }
    return dir;
  }

  /**
   * 计算指定目录下所有文件的总大小（递归，字节）。
   * 用于缓存统计。目录不存在返回 0。
   */
  function calcDirSize(targetDir: string): number {
    try {
      if (!fs.existsSync(targetDir)) return 0;
      const stat = fs.statSync(targetDir);
      if (stat.isFile()) return stat.size;
      let total = 0;
      for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
        const full = path.join(targetDir, entry.name);
        if (entry.isDirectory()) {
          total += calcDirSize(full);
        } else if (entry.isFile()) {
          total += fs.statSync(full).size;
        }
      }
      return total;
    } catch {
      return 0;
    }
  }

  /**
   * 统计指定目录下的文件数量（递归）。
   */
  function countDirFiles(targetDir: string): number {
    try {
      if (!fs.existsSync(targetDir)) return 0;
      const stat = fs.statSync(targetDir);
      if (stat.isFile()) return 1;
      let count = 0;
      for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
        const full = path.join(targetDir, entry.name);
        if (entry.isDirectory()) {
          count += countDirFiles(full);
        } else if (entry.isFile()) {
          count += 1;
        }
      }
      return count;
    } catch {
      return 0;
    }
  }

  /**
   * 递归清空目录内容（保留目录本身）。
   * 失败的条目收集到 skipped，不中断整体清理。
   */
  function emptyDir(targetDir: string): { cleared: number; skipped: string[] } {
    const skipped: string[] = [];
    let cleared = 0;
    try {
      if (!fs.existsSync(targetDir)) return { cleared, skipped };
      for (const entry of fs.readdirSync(targetDir, { withFileTypes: true })) {
        const full = path.join(targetDir, entry.name);
        try {
          fs.rmSync(full, { recursive: true, force: true });
          cleared += 1;
        } catch (err) {
          skipped.push(`${full}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
    } catch (err) {
      skipped.push(`${targetDir}: ${err instanceof Error ? err.message : String(err)}`);
    }
    return { cleared, skipped };
  }

  /** 判断 absPath 是否位于 baseDir 内（含），用于 readFileData 越权校验 */
  function isWithin(absPath: string, baseDir: string): boolean {
    const rel = path.relative(baseDir, absPath);
    return !(rel.startsWith('..') || path.isAbsolute(rel));
  }

  function normalizeProviderProtocol(protocol: unknown): 'openai' | 'gemini' {
    return protocol === 'gemini' ? 'gemini' : 'openai';
  }

  function normalizeTemplateTags(tags: unknown): string[] {
    if (Array.isArray(tags)) {
      return tags.map((tag) => String(tag).trim()).filter(Boolean);
    }
    if (typeof tags === 'string') {
      try {
        const parsed = JSON.parse(tags) as unknown;
        if (Array.isArray(parsed)) return normalizeTemplateTags(parsed);
      } catch {
        return tags.split(/[,，、\n]/).map((tag) => tag.trim()).filter(Boolean);
      }
      return [];
    }
    return [];
  }

  ipcMain.handle('app:get-paths', async () => deps.files.getPaths());
  ipcMain.handle('app:list-config', async () => {
    const raw = deps.db.raw();
    return {
      providers: raw.prepare(`SELECT * FROM providers ORDER BY priority ASC, createdAt ASC`).all(),
      models: raw.prepare(`SELECT * FROM models ORDER BY createdAt ASC`).all(),
      templates: raw.prepare(`SELECT * FROM templates ORDER BY createdAt ASC`).all()
    };
  });
  ipcMain.handle('app:save-provider', async (_e, provider) => {
    const now = new Date().toISOString();
    deps.db.raw().prepare(`
      INSERT INTO providers (id, name, protocol, apiBaseUrl, apiKey, category, type, enabled, priority, createdAt, updatedAt)
      VALUES (@id, @name, @protocol, @apiBaseUrl, @apiKey, @category, @type, @enabled, @priority, @createdAt, @updatedAt)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        protocol=excluded.protocol,
        apiBaseUrl=excluded.apiBaseUrl,
        apiKey=excluded.apiKey,
        category=excluded.category,
        type=excluded.type,
        enabled=excluded.enabled,
        priority=excluded.priority,
        updatedAt=excluded.updatedAt
    `).run({
      ...provider,
      protocol: normalizeProviderProtocol(provider.protocol),
      category: provider.category || 'image-generation',
      type: provider.type || '',
      createdAt: provider.createdAt || now,
      updatedAt: now
    });
    return { ok: true };
  });
  // 一次性保存供应商及其模型集合（前端弹窗统一提交）
  ipcMain.handle('app:save-provider-with-models', async (_e, payload: {
    provider: {
      id: string;
      name: string;
      protocol: string;
      apiBaseUrl: string;
      apiKey: string;
      category?: string;
      type?: string;
      enabled?: number;
      priority?: number;
      createdAt?: string;
    };
    models: Array<{
      id: string;
      modelId: string;
      remark?: string;
      isDefault?: boolean;
      createdAt?: string;
    }>;
  }) => {
    if (!payload?.provider?.id || !payload.provider.name || !payload.provider.apiBaseUrl || !payload.provider.apiKey) {
      return { ok: false as const, error: '缺少供应商必填字段' };
    }
    const now = new Date().toISOString();
    const providerCategory = payload.provider.category || 'image-generation';
    const db = deps.db.raw();
    const tx = db.transaction(() => {
      db.prepare(`
        INSERT INTO providers (id, name, protocol, apiBaseUrl, apiKey, category, type, enabled, priority, createdAt, updatedAt)
        VALUES (@id, @name, @protocol, @apiBaseUrl, @apiKey, @category, @type, @enabled, @priority, @createdAt, @updatedAt)
        ON CONFLICT(id) DO UPDATE SET
          name=excluded.name,
          protocol=excluded.protocol,
          apiBaseUrl=excluded.apiBaseUrl,
          apiKey=excluded.apiKey,
          category=excluded.category,
          type=excluded.type,
          enabled=excluded.enabled,
          priority=excluded.priority,
          updatedAt=excluded.updatedAt
      `).run({
        id: payload.provider.id,
        name: payload.provider.name,
        protocol: normalizeProviderProtocol(payload.provider.protocol),
        apiBaseUrl: payload.provider.apiBaseUrl,
        apiKey: payload.provider.apiKey,
        category: providerCategory,
        type: payload.provider.type || '',
        enabled: payload.provider.enabled ?? 1,
        priority: payload.provider.priority ?? 1,
        createdAt: payload.provider.createdAt || now,
        updatedAt: now
      });

      const keepIds = payload.models.map((m) => m.id);
      if (keepIds.length > 0) {
        const placeholders = keepIds.map(() => '?').join(',');
        db.prepare(`DELETE FROM model_configs WHERE providerId = ? AND id NOT IN (${placeholders})`)
          .run(payload.provider.id, ...keepIds);
      } else {
        db.prepare(`DELETE FROM model_configs WHERE providerId = ?`).run(payload.provider.id);
      }

      for (const m of payload.models) {
        if (!m.id || !m.modelId) continue;
        const wantDefault = m.isDefault ? 1 : 0;
        if (wantDefault) {
          db.prepare(`UPDATE model_configs SET isDefault = 0 WHERE category = ?`).run(providerCategory);
        }
        db.prepare(`
          INSERT INTO model_configs (id, name, baseUrl, apiKey, modelId, category, remark, enabled, isDefault, providerId, createdAt, updatedAt)
          VALUES (@id, @name, @baseUrl, @apiKey, @modelId, @category, @remark, @enabled, @isDefault, @providerId, @createdAt, @updatedAt)
          ON CONFLICT(id) DO UPDATE SET
            name=excluded.name,
            baseUrl=excluded.baseUrl,
            apiKey=excluded.apiKey,
            modelId=excluded.modelId,
            category=excluded.category,
            remark=excluded.remark,
            enabled=excluded.enabled,
            isDefault=excluded.isDefault,
            providerId=excluded.providerId,
            updatedAt=excluded.updatedAt
        `).run({
          id: m.id,
          name: m.modelId,
          baseUrl: payload.provider.apiBaseUrl,
          apiKey: payload.provider.apiKey,
          modelId: m.modelId,
          category: providerCategory,
          remark: m.remark ?? null,
          enabled: 1,
          isDefault: wantDefault,
          providerId: payload.provider.id,
          createdAt: m.createdAt || now,
          updatedAt: now
        });
      }
    });
    tx();
    return { ok: true as const };
  });
  // 供应商列表
  ipcMain.handle('app:list-providers', async () => {
    return deps.db.raw().prepare(`SELECT * FROM providers ORDER BY createdAt ASC`).all();
  });
  // 批量查询供应商用量：同 baseUrl 供应商串行，不同 baseUrl 可并发
  ipcMain.handle('app:list-provider-usage', async () => {
    const rows = deps.db.raw().prepare(`SELECT id, apiBaseUrl, apiKey FROM providers WHERE type = 'sub2api' ORDER BY createdAt ASC`).all() as Array<{
      id: string;
      apiBaseUrl: string;
      apiKey: string;
    }>;
    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      const baseKey = (row.apiBaseUrl || '').trim().replace(/\/+$/, '');
      const key = baseKey || row.id;
      groups.set(key, [...(groups.get(key) || []), row]);
    }

    const result: Record<string, Awaited<ReturnType<AiService['getProviderUsage']>>> = {};
    await Promise.all(Array.from(groups.values()).map(async (group) => {
      for (const provider of group) {
        result[provider.id] = await deps.ai.getProviderUsage(provider);
      }
    }));
    return result;
  });
  // 删除供应商：同时把其下模型的 providerId 置空（模型因有冗余快照仍可用）
  ipcMain.handle('app:delete-provider', async (_e, providerId: string) => {
    if (!providerId) return { ok: false as const, error: '缺少 id' };
    const db = deps.db.raw();
    const tx = db.transaction(() => {
      db.prepare(`UPDATE model_configs SET providerId = NULL WHERE providerId = ?`).run(providerId);
      db.prepare(`DELETE FROM providers WHERE id = ?`).run(providerId);
    });
    tx();
    return { ok: true as const };
  });
  ipcMain.handle('app:save-template', async (_e, template) => {
    const now = new Date().toISOString();
    deps.db.raw().prepare(`
      INSERT INTO templates (id, category, name, params, prompt, sampleImages, coverImage, modelId, tags, featureType, sortOrder, enabled, createdAt, updatedAt)
      VALUES (@id, @category, @name, @params, @prompt, @sampleImages, @coverImage, @modelId, @tags, @featureType, @sortOrder, @enabled, @createdAt, @updatedAt)
      ON CONFLICT(id) DO UPDATE SET
        category=excluded.category,
        name=excluded.name,
        params=excluded.params,
        prompt=excluded.prompt,
        sampleImages=excluded.sampleImages,
        coverImage=excluded.coverImage,
        modelId=excluded.modelId,
        tags=excluded.tags,
        featureType=excluded.featureType,
        sortOrder=excluded.sortOrder,
        enabled=excluded.enabled,
        updatedAt=excluded.updatedAt
    `).run({
      ...template,
      createdAt: template.createdAt || now,
      updatedAt: now,
      params: JSON.stringify(template.params || {}),
      sampleImages: JSON.stringify(template.sampleImages || []),
      modelId: typeof template.modelId === 'string' && template.modelId.trim() ? template.modelId.trim() : 'gpt-image-2',
      tags: JSON.stringify(normalizeTemplateTags(template.tags)),
      featureType: ['legacy', 'hairstyle', 'emoji-pack', 'avatar', 'outfit'].includes(template.featureType) ? template.featureType : 'legacy',
      sortOrder: Number.isFinite(Number(template.sortOrder)) ? Number(template.sortOrder) : 0
    });
    return { ok: true };
  });
  ipcMain.handle('app:import-image', async (_e, filePath: string) => {
    const buffer = fs.readFileSync(filePath);
    const savedPath = deps.files.saveBuffer(deps.files.getPaths().uploadsDir, filePath.split('/').pop() || 'image.png', buffer);
    return { ok: true, path: savedPath };
  });
  // 接收渲染进程压缩后的图片字节，二次校验后落盘到 uploads/
  ipcMain.handle('app:upload-image', async (_e, payload: {
    bytes: Uint8Array;
    fileName: string;
    mimeType: string;
    width?: number;
    height?: number;
  }) => {
    if (!payload || !(payload.bytes instanceof Uint8Array)) {
      logger.warn('upload-image', '无效的上传数据');
      return { ok: false as const, error: '无效的上传数据' };
    }
    // 大小校验（≤ 10MB）
    if (payload.bytes.byteLength > 10 * 1024 * 1024) {
      logger.warn('upload-image', '图片大小超过 10MB', { size: payload.bytes.byteLength });
      return { ok: false as const, error: '图片大小不能超过 10MB' };
    }
    // magic bytes 校验：仅接受 JPEG / PNG
    const head = payload.bytes.subarray(0, 8);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isPng =
      head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 &&
      head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a;
    if (!isJpeg && !isPng) {
      logger.warn('upload-image', '非 JPG/PNG 格式');
      return { ok: false as const, error: '仅支持 JPG / PNG 格式' };
    }

    // 落盘文件名：用 mimeType 决定后缀，避免使用渲染进程传入的扩展名
    const ext = isPng ? '.png' : '.jpg';
    const baseName = (payload.fileName || 'upload').replace(/\.[^.]+$/, '');
    const savedPath = deps.files.saveBuffer(
      deps.files.getPaths().uploadsDir,
      `${baseName}${ext}`,
      Buffer.from(payload.bytes)
    );
    logger.info('upload-image', '图片上传成功', { path: savedPath, size: payload.bytes.byteLength });
    return {
      ok: true as const,
      path: savedPath,
      originalName: payload.fileName,
      mimeType: isPng ? 'image/png' : 'image/jpeg',
      width: payload.width ?? 0,
      height: payload.height ?? 0,
      size: payload.bytes.byteLength
    };
  });
  // 删除 uploads/ 下的孤立文件（路径必须在 uploadsDir 内）
  ipcMain.handle('app:delete-upload', async (_e, filePath: string) => {
    const uploadsDir = deps.files.getPaths().uploadsDir;
    const resolved = path.resolve(filePath);
    const relative = path.relative(uploadsDir, resolved);
    // 不允许越界（含 .. 路径或绝对路径）
    if (!filePath || relative.startsWith('..') || path.isAbsolute(relative)) {
      logger.warn('delete-upload', '路径越权', { filePath });
      return { ok: false as const, error: '路径不在允许范围内' };
    }
    if (fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        logger.error('delete-upload', '删除文件失败', { resolved });
        return { ok: false as const, error: '删除文件失败' };
      }
    }
    logger.info('delete-upload', '上传文件已删除', { resolved });
    return { ok: true as const };
  });
  ipcMain.handle('app:extract-style', async (_e, payload: { imagePath?: string; mode?: string }) => {
    if (!payload?.imagePath || (payload.mode !== 'reconstruct' && payload.mode !== 'transfer')) {
      return { ok: false as const, error: '风格提取参数无效' };
    }
    return deps.ai.extractStyle(payload.imagePath, payload.mode);
  });
  ipcMain.handle('app:convert-prompt', async (_e, payload: { sourcePrompt?: string; mode?: string }) => {
    const sourcePrompt = payload?.sourcePrompt?.trim() || '';
    if ((payload?.mode !== 'general' && payload?.mode !== 'portrait') || sourcePrompt.length < 5 || sourcePrompt.length > 4000) {
      return { ok: false as const, error: '提示词长度应为 5 至 4000 个字符' };
    }
    return deps.ai.convertPrompt(sourcePrompt, payload.mode);
  });
  ipcMain.handle('app:create-task', async (_e, payload: {
    category?: string; templateId?: string; inputPath?: string; params?: Record<string, unknown>;
  }) => {
    const category = payload?.category || '';
    const params = payload?.params || {};
    const inputPath = typeof payload?.inputPath === 'string' ? path.resolve(payload.inputPath) : '';
    const featureMap: Record<string, { featureType: string; max: number; gridSpec: string }> = {
      'workshop-hairstyle-grid': { featureType: 'hairstyle', max: 6, gridSpec: '2x3' },
      'workshop-emoji-grid': { featureType: 'emoji-pack', max: 9, gridSpec: '3x3' },
      'workshop-avatar-grid': { featureType: 'avatar', max: 6, gridSpec: '2x3' }
    };
    const isUploadTask = category === 'workshop-photo-restoration' || category === 'workshop-outfit-change';
    const isGridTask = category in featureMap;

    if (isUploadTask && !isWithin(inputPath, deps.files.getPaths().uploadsDir)) {
      return { ok: false as const, error: '输入图片不在允许范围内' };
    }
    if (isGridTask) {
      const certificate = deps.db.raw().prepare(`SELECT id FROM tasks WHERE category = 'certificate' AND status = 'succeeded' AND outputPath = ?`).get(inputPath);
      if (!certificate) return { ok: false as const, error: '请选择已生成的人像底片' };
    }
    if (!inputPath || !fs.existsSync(inputPath)) return { ok: false as const, error: '输入图片文件不存在' };

    if (isGridTask || category === 'workshop-outfit-change') {
      const feature = isGridTask ? featureMap[category] : { featureType: 'outfit', max: 1, gridSpec: '' };
      const templateIds = Array.isArray(params.templateIds) ? params.templateIds.filter((id): id is string => typeof id === 'string') : [payload.templateId || ''];
      if (!templateIds.length || templateIds.length > feature.max || new Set(templateIds).size !== templateIds.length) {
        return { ok: false as const, error: `请选择 1 至 ${feature.max} 个有效模板` };
      }
      const placeholders = templateIds.map(() => '?').join(',');
      const rows = deps.db.raw().prepare(`SELECT id, name, prompt, params FROM templates WHERE id IN (${placeholders}) AND enabled = 1 AND featureType = ?`).all(...templateIds, feature.featureType) as Array<{ id: string; name: string; prompt: string; params: string }>;
      if (rows.length !== templateIds.length) return { ok: false as const, error: '包含不存在、已禁用或类型不匹配的模板' };
      const byId = new Map(rows.map((row) => [row.id, row]));
      const snapshots = templateIds.map((id) => {
        const row = byId.get(id)!;
        let templateParams: { defaultCaption?: string } = {};
        try { templateParams = JSON.parse(row.params || '{}'); } catch { /* ignore */ }
        return { id: row.id, name: row.name, prompt: row.prompt, defaultCaption: templateParams.defaultCaption || '' };
      });
      const supplement = typeof params.supplement === 'string' ? params.supplement.trim() : '';
      if (category === 'workshop-outfit-change' && supplement.length > 300) return { ok: false as const, error: '补充要求不能超过 300 个字符' };
      const prompt = category === 'workshop-outfit-change'
        ? ['严格保持输入人物的身份、面部、五官、脸型、肤色、发型、年龄感、姿态和背景。', `替换人物服装为：${snapshots[0].prompt}。`, supplement ? `补充要求：${supplement}` : '', '禁止换脸、额外人物、文字、水印、畸形肢体和不相关配饰。'].filter(Boolean).join('\n')
        : ['以输入人像底片为唯一人物身份来源，严格保持面部、五官、脸型、肤色、年龄感、身形与整体气质。', `生成一张 ${feature.gridSpec} 宫格图，从左到右、从上到下依次为：`, ...snapshots.map((item, index) => `第 ${index + 1} 格：${item.prompt}${item.defaultCaption ? `；默认短文案“${item.defaultCaption}”` : ''}`), '每格只使用对应模板，统一构图与背景，格位边界清晰。禁止跨格混合、重复未选模板、额外人物、文字错位和水印。'].join('\n');
      payload.templateId = isGridTask ? `${feature.featureType}-grid` : snapshots[0].id;
      payload.params = { ...params, templateIds, templateSnapshots: snapshots, gridSpec: feature.gridSpec, supplement, prompt };
    } else if (category === 'workshop-photo-restoration') {
      const mode = params.mode === 'old-photo-restoration' ? 'old-photo-restoration' : 'photo-enhancement';
      const lightPortraitEnhancement = mode === 'photo-enhancement' && params.lightPortraitEnhancement === true;
      const rawRepairModes = Array.isArray(params.repairModes) ? params.repairModes : [params.repairMode];
      const repairModes = mode === 'old-photo-restoration'
        ? rawRepairModes.filter((item): item is 'colorize' | 'scratch-denoise' => item === 'colorize' || item === 'scratch-denoise')
        : [];
      if (mode === 'old-photo-restoration' && repairModes.length === 0) repairModes.push('colorize');
      const denoiseLevel = mode === 'old-photo-restoration' && params.denoiseLevel === 'light'
        ? 'light'
        : mode === 'old-photo-restoration' && params.denoiseLevel === 'deep'
          ? 'deep'
          : 'medium';
      const oldPhotoRepairPrompt = [
        repairModes.includes('colorize')
          ? '对黑白或褪色老照片进行自然可信的彩色化，还原真实肤色、服装和场景色彩。'
          : '',
        repairModes.includes('scratch-denoise')
          ? '重点去除旧照片中的噪点、污点、轻中度划痕、折痕和压缩伪影，提升清晰度与细节。'
          : '',
        !repairModes.includes('colorize') ? '不主动改变原始色彩风格，不强制上色。' : ''
      ].filter(Boolean).join('');
      const denoisePrompt = denoiseLevel === 'light'
        ? '降噪等级：轻度降噪，保留原始颗粒和年代质感。'
        : denoiseLevel === 'deep'
          ? '降噪等级：深度降噪和划痕修复，但避免蜡像感、过度磨皮和虚构细节。'
          : '降噪等级：中度降噪，平衡清晰度与自然纹理。';
      payload.templateId = mode;
      payload.params = { ...params, mode, lightPortraitEnhancement, repairModes, denoiseLevel, prompt: mode === 'old-photo-restoration'
        ? `${oldPhotoRepairPrompt}${denoisePrompt}严格保持原始人物、面部身份、构图、服装、背景和内容，不要重绘成不同人物，不要添加额外人物、文字或水印。`
        : `提升照片清晰度、细节、自然降噪、曝光与色彩。${lightPortraitEnhancement ? '允许轻度皮肤美白、轻度磨皮，并自然优化肤色与面部观感。' : '不要进行任何美颜。'} 禁止瘦脸、改五官、改变年龄或过度磨皮。` };
    }
    if (!payload.templateId || !payload.inputPath || !payload.params) return { ok: false as const, error: '任务参数不完整' };
    logger.info('create-task', '任务创建', { category, templateId: payload.templateId });
    return deps.tasks.createTask({ category, templateId: payload.templateId, inputPath, params: payload.params });
  });
  ipcMain.handle('app:list-tasks', async () => {
    return deps.db.raw().prepare(`SELECT * FROM tasks ORDER BY createdAt DESC`).all();
  });
  ipcMain.handle('app:list-history', async () => {
    const rows = deps.db.raw().prepare(`
      SELECT
        t.id,
        t.category,
        t.templateId,
        t.outputPath,
        t.params,
        t.createdAt,
        t.finishedAt,
        h.title,
        tpl.name AS templateName,
        tpl.category AS templateCategory,
        tpl.featureType AS templateFeatureType
      FROM tasks t
      LEFT JOIN history h ON h.taskId = t.id
      LEFT JOIN templates tpl ON tpl.id = t.templateId
      WHERE t.status = 'succeeded'
        AND t.outputPath IS NOT NULL
        AND t.category != 'prefetch'
      ORDER BY COALESCE(t.finishedAt, t.createdAt) DESC
    `).all() as Array<{
      id: string;
      category: string;
      templateId: string;
      outputPath: string;
      params: string;
      createdAt: string;
      finishedAt: string | null;
      title: string | null;
      templateName: string | null;
      templateCategory: string | null;
      templateFeatureType: string | null;
    }>;

    return rows.map((row) => {
      let displayCategory = row.templateCategory || row.category || '未分类';
      let displayFeatureType = row.templateFeatureType || 'legacy';
      if (row.category === 'workshop-reference') displayCategory = '参考图生成';
      if (row.category === 'certificate' && !row.templateCategory) displayCategory = '证件照';
      if (row.category === 'workshop-template' && !row.templateCategory) displayCategory = '未分类模板';
      if (row.category === 'workshop-photo-restoration') displayCategory = '高清修复';
      if (row.category === 'workshop-hairstyle-grid') {
        displayCategory = '发型设计';
        displayFeatureType = 'hairstyle';
      }
      if (row.category === 'workshop-emoji-grid') {
        displayCategory = '表情包设计';
        displayFeatureType = 'emoji-pack';
      }
      if (row.category === 'workshop-avatar-grid') {
        displayCategory = '头像设计';
        displayFeatureType = 'avatar';
      }
      if (row.category === 'workshop-outfit-change') {
        displayCategory = row.templateCategory || '换装';
        displayFeatureType = 'outfit';
      }
      return { ...row, displayCategory, displayFeatureType };
    });
  });
  ipcMain.handle('app:list-assets', async () => {
    return deps.db.raw().prepare(`SELECT * FROM assets ORDER BY createdAt DESC`).all();
  });
  ipcMain.handle('app:delete-history-task', async (_e, taskId: string) => {
    if (!taskId) return { ok: false as const, error: '缺少任务 id' };
    const task = deps.db.raw().prepare(`SELECT * FROM tasks WHERE id = ?`).get(taskId) as { outputPath?: string | null } | undefined;
    if (!task) return { ok: false as const, error: '历史记录不存在' };

    const dataDir = deps.files.getPaths().dataDir;
    const outputsDir = resolveOutputsDir();
    const assets = deps.db.raw().prepare(`SELECT filePath, previewPath FROM assets WHERE taskId = ?`).all(taskId) as Array<{
      filePath?: string | null;
      previewPath?: string | null;
    }>;
    const pathsToDelete = new Set<string>();
    if (task.outputPath) pathsToDelete.add(task.outputPath);
    for (const asset of assets) {
      if (asset.filePath) pathsToDelete.add(asset.filePath);
      if (asset.previewPath) pathsToDelete.add(asset.previewPath);
    }

    for (const filePath of pathsToDelete) {
      const resolved = path.resolve(filePath);
      if (!isWithin(resolved, dataDir) && !isWithin(resolved, outputsDir)) {
        logger.warn('delete-history-task', '路径越权', { taskId, filePath });
        return { ok: false as const, error: '产物路径不在允许范围内' };
      }
    }

    for (const filePath of pathsToDelete) {
      const resolved = path.resolve(filePath);
      if (fs.existsSync(resolved)) {
        try {
          fs.unlinkSync(resolved);
        } catch {
          logger.warn('delete-history-task', '删除产物文件失败', { taskId, filePath });
        }
      }
    }

    const tx = deps.db.raw().transaction(() => {
      deps.db.raw().prepare(`DELETE FROM assets WHERE taskId = ?`).run(taskId);
      deps.db.raw().prepare(`DELETE FROM history WHERE taskId = ?`).run(taskId);
      deps.db.raw().prepare(`DELETE FROM tasks WHERE id = ?`).run(taskId);
    });
    tx();
    logger.info('delete-history-task', '历史记录已删除', { taskId });
    return { ok: true as const };
  });
  ipcMain.handle('app:delete-asset', async (_e, assetId: string) => {
    const asset = deps.db.raw().prepare(`SELECT * FROM assets WHERE id = ?`).get(assetId) as { filePath?: string } | undefined;
    if (asset?.filePath && fs.existsSync(asset.filePath)) {
      fs.unlinkSync(asset.filePath);
    }
    deps.db.raw().prepare(`DELETE FROM assets WHERE id = ?`).run(assetId);
    logger.info('delete-asset', '产物已删除', { assetId, filePath: asset?.filePath });
    return { ok: true };
  });
  // 保存模板封面图：字节落盘到 templates/，返回绝对路径（供 save-template.coverImage 使用）
  ipcMain.handle('app:save-template-image', async (_e, payload: {
    bytes: Uint8Array;
    fileName: string;
    mimeType: string;
  }) => {
    if (!payload || !(payload.bytes instanceof Uint8Array)) {
      return { ok: false as const, error: '无效的图片数据' };
    }
    // 大小校验（≤ 10MB）
    if (payload.bytes.byteLength > 10 * 1024 * 1024) {
      return { ok: false as const, error: '图片大小不能超过 10MB' };
    }
    // magic bytes 校验：仅接受 JPEG / PNG
    const head = payload.bytes.subarray(0, 8);
    const isJpeg = head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    const isPng =
      head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 &&
      head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a;
    if (!isJpeg && !isPng) {
      return { ok: false as const, error: '仅支持 JPG / PNG 格式' };
    }
    const ext = isPng ? '.png' : '.jpg';
    const baseName = (payload.fileName || 'template').replace(/\.[^.]+$/, '');
    const savedPath = deps.files.saveBuffer(
      resolveTemplatesDir(),
      `${baseName}${ext}`,
      Buffer.from(payload.bytes)
    );
    logger.info('save-template-image', '模板封面已保存', { path: savedPath });
    return {
      ok: true as const,
      path: savedPath,
      mimeType: isPng ? 'image/png' : 'image/jpeg',
      size: payload.bytes.byteLength
    };
  });
  ipcMain.handle('app:delete-template', async (_e, templateId: string) => {
    const template = deps.db.raw().prepare(`SELECT * FROM templates WHERE id = ?`).get(templateId) as { sampleImages?: string; coverImage?: string } | undefined;
    if (template) {
      const sampleImages = template.sampleImages ? JSON.parse(template.sampleImages) : [];
      for (const img of sampleImages) {
        if (typeof img === 'string' && fs.existsSync(img)) fs.unlinkSync(img);
      }
      if (template.coverImage && fs.existsSync(template.coverImage)) fs.unlinkSync(template.coverImage);
    }
    deps.db.raw().prepare(`DELETE FROM templates WHERE id = ?`).run(templateId);
    logger.info('delete-template', '模板已删除', { templateId });
    return { ok: true };
  });
  ipcMain.handle('app:open-dialog', async (_e, options) => deps.dialog.showOpenDialog(options));

  // 读取数据目录或自定义 templates 目录下的文件并返回 data URL（供渲染进程展示产物/封面图）
  ipcMain.handle('app:read-file-data', async (_e, filePath: string) => {
    if (!filePath) return { ok: false as const, error: '缺少文件路径' };
    const resolved = path.resolve(filePath);
    const dataDir = deps.files.getPaths().dataDir;
    const outputsDir = resolveOutputsDir();
    // 允许范围：默认 data 目录、自定义模板目录或自定义输出目录
    const allowed = isWithin(resolved, dataDir) || isWithin(resolved, resolveTemplatesDir()) || isWithin(resolved, outputsDir);
    if (!allowed) {
      logger.warn('read-file-data', '路径越权', { filePath });
      return { ok: false as const, error: '路径不在允许范围内' };
    }
    if (!fs.existsSync(resolved)) {
      return { ok: false as const, error: '文件不存在' };
    }
    try {
      const buffer = fs.readFileSync(resolved);
      const b64 = buffer.toString('base64');
      const lower = resolved.toLowerCase();
      const mimeType = lower.endsWith('.png') ? 'image/png'
        : lower.endsWith('.jpg') || lower.endsWith('.jpeg') ? 'image/jpeg'
        : lower.endsWith('.webp') ? 'image/webp'
        : 'image/png';
      return { ok: true as const, dataUrl: `data:${mimeType};base64,${b64}`, mimeType };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // 在系统文件管理器中显示文件（macOS: Finder，Windows: Explorer）
  ipcMain.handle('app:reveal-file', async (_e, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) {
      return { ok: false as const, error: '文件不存在' };
    }
    try {
      const { shell } = await import('electron');
      shell.showItemInFolder(path.resolve(filePath));
      return { ok: true as const };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // 模型配置（model_configs 表）：列表 / 保存(新增+编辑) / 删除
  ipcMain.handle('app:list-models', async () => {
    return deps.db.raw().prepare(`SELECT * FROM model_configs ORDER BY createdAt DESC`).all();
  });
  ipcMain.handle('app:save-model', async (_e, model: {
    id: string;
    name: string;
    baseUrl: string;
    apiKey: string;
    modelId: string;
    category: string;
    remark?: string;
    enabled?: number;
    isDefault?: boolean;
    providerId?: string | null;
    createdAt?: string;
  }) => {
    if (!model || !model.id || !model.name || !model.baseUrl || !model.apiKey || !model.modelId || !model.category) {
      logger.warn('save-model', '缺少必填字段');
      return { ok: false as const, error: '缺少必填字段' };
    }
    const now = new Date().toISOString();
    const wantDefault = model.isDefault ? 1 : 0;

    // 设为默认前，先清除该分类下其它模型的默认标记（互斥）
    if (wantDefault) {
      deps.db.raw()
        .prepare(`UPDATE model_configs SET isDefault = 0 WHERE category = ?`)
        .run(model.category);
    }

    deps.db.raw().prepare(`
      INSERT INTO model_configs (id, name, baseUrl, apiKey, modelId, category, remark, enabled, isDefault, providerId, createdAt, updatedAt)
      VALUES (@id, @name, @baseUrl, @apiKey, @modelId, @category, @remark, @enabled, @isDefault, @providerId, @createdAt, @updatedAt)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        baseUrl=excluded.baseUrl,
        apiKey=excluded.apiKey,
        modelId=excluded.modelId,
        category=excluded.category,
        remark=excluded.remark,
        enabled=excluded.enabled,
        isDefault=excluded.isDefault,
        providerId=excluded.providerId,
        updatedAt=excluded.updatedAt
    `).run({
      id: model.id,
      name: model.name,
      baseUrl: model.baseUrl,
      apiKey: model.apiKey,
      modelId: model.modelId,
      category: model.category,
      remark: model.remark ?? null,
      enabled: model.enabled ?? 1,
      isDefault: wantDefault,
      providerId: model.providerId ?? null,
      createdAt: model.createdAt || now,
      updatedAt: now
    });
    logger.info('save-model', '模型配置已保存', { id: model.id, category: model.category });
    return { ok: true as const };
  });
  // 切换某分类的默认模型（互斥：同分类仅一个默认）
  ipcMain.handle('app:set-default-model', async (_e, payload: { id: string; category: string }) => {
    if (!payload?.id || !payload?.category) {
      return { ok: false as const, error: '缺少 id 或 category' };
    }
    const now = new Date().toISOString();
    const db = deps.db.raw();
    const tx = db.transaction(() => {
      db.prepare(`UPDATE model_configs SET isDefault = 0 WHERE category = ?`).run(payload.category);
      db.prepare(
        `UPDATE model_configs SET isDefault = 1, updatedAt = ? WHERE id = ? AND category = ?`
      ).run(now, payload.id, payload.category);
    });
    tx();
    return { ok: true as const };
  });
  // 模型测试：用所选模型配置 + prompt 发起一次测试调用
  ipcMain.handle('app:test-model', async (_e, payload: {
    category: string;
    baseUrl: string;
    apiKey: string;
    modelId: string;
    modelConfigId?: string;
    prompt: string;
    imagePath?: string;
    imageGen?: {
      quality?: string;
      resolution?: string;
      aspectRatio?: string;
    };
  }) => {
    const modelRow = payload.modelConfigId
      ? deps.db.raw().prepare(`
          SELECT m.id, m.providerId, COALESCE(p.protocol, 'openai') AS protocol
          FROM model_configs m
          LEFT JOIN providers p ON p.id = m.providerId
          WHERE m.id = ?
        `).get(payload.modelConfigId) as { id: string; providerId?: string | null; protocol?: 'openai' | 'gemini' } | undefined
      : deps.db.raw().prepare(`
          SELECT m.id, m.providerId, COALESCE(p.protocol, 'openai') AS protocol
          FROM model_configs m
          LEFT JOIN providers p ON p.id = m.providerId
          WHERE m.modelId = ? AND m.baseUrl = ?
          LIMIT 1
        `).get(payload.modelId, payload.baseUrl) as { id: string; providerId?: string | null; protocol?: 'openai' | 'gemini' } | undefined;
    const protocol = modelRow?.protocol === 'gemini' ? 'gemini' : 'openai';

    logger.info('test-model', '发起模型测试', { category: payload?.category, modelId: payload?.modelId, protocol });
    const result = await deps.ai.testModel({
      category: payload?.category as any,
      protocol,
      baseUrl: payload?.baseUrl,
      apiKey: payload?.apiKey,
      modelId: payload?.modelId,
      prompt: payload?.prompt,
      imagePath: payload?.imagePath,
      imageGen: payload?.imageGen as any
    });
    if (result.ok && result.kind === 'image' && result.savedPath) {
      const now = new Date().toISOString();
      deps.db.raw().prepare(`
        INSERT INTO test_generations (id, filePath, prompt, modelConfigId, modelId, providerId, params, createdAt)
        VALUES (@id, @filePath, @prompt, @modelConfigId, @modelId, @providerId, @params, @createdAt)
      `).run({
        id: `test_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
        filePath: result.savedPath,
        prompt: payload.prompt || '',
        modelConfigId: modelRow?.id || payload.modelConfigId || null,
        modelId: payload.modelId || '',
        providerId: modelRow?.providerId || null,
        params: JSON.stringify({ imageGen: payload.imageGen || null, imagePath: payload.imagePath || null }),
        createdAt: now
      });
    }
    return result;
  });
  ipcMain.handle('app:delete-model', async (_e, modelId: string) => {
    if (!modelId) return { ok: false as const, error: '缺少 id' };
    deps.db.raw().prepare(`DELETE FROM model_configs WHERE id = ?`).run(modelId);
    logger.info('delete-model', '模型配置已删除', { modelId });
    return { ok: true as const };
  });

  // ---------- 日志相关 ----------
  // 渲染进程主动写日志（预留，便于前端打点）
  ipcMain.handle('app:log', async (_e, payload: { level: LogLevel; source: string; message: string; meta?: unknown }) => {
    if (payload && payload.level && payload.source && payload.message) {
      logger.log(payload.level, payload.source, payload.message, payload.meta);
    }
    return { ok: true };
  });
  // 查询日志（支持 since 增量 + 级别过滤）
  ipcMain.handle('app:get-logs', async (_e, opts?: { since?: number; level?: string; limit?: number }) => {
    return logger.getLogs(opts);
  });
  // 当前日志文件路径（供前端调用 revealFile）
  ipcMain.handle('app:get-log-file-path', async () => {
    return { path: logger.getCurrentLogFile() };
  });

  // 在系统文件管理器中打开文件夹（macOS Finder / Windows Explorer）
  ipcMain.handle('app:open-folder', async (_e, folderPath: string) => {
    console.log(`[ipc] app:open-folder 调用，path=${folderPath}`);
    if (!folderPath) return { ok: false as const, error: '缺少路径' };
    try {
      const { shell } = await import('electron');
      const result = await shell.openPath(folderPath);
      console.log(`[ipc] app:open-folder shell.openPath 返回：${JSON.stringify(result)}`);
      if (result) {
        return { ok: false as const, error: result };
      }
      return { ok: true as const };
    } catch (err) {
      console.error(`[ipc] app:open-folder 异常：`, err);
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  });

  // 列出测试图专用目录下的图片文件，返回目录路径供前端「打开目录」
  ipcMain.handle('app:list-test-images', async () => {
    const testOutputsDir = deps.files.getPaths().testOutputsDir;
    try {
      if (!fs.existsSync(testOutputsDir)) return { files: [] as string[], dir: testOutputsDir };
      const entries = fs.readdirSync(testOutputsDir);
      // 该目录为测试图专用，全量列出图片即可（saveBuffer 会给文件名加 <ts>_<uuid>_ 前缀，
      // 不再以 test_ 开头，故不按前缀过滤）
      const files = entries.filter((name) => /\.(png|jpe?g|webp)$/i.test(name));
      return { files, dir: testOutputsDir };
    } catch {
      return { files: [] as string[], dir: testOutputsDir };
    }
  });

  ipcMain.handle('app:list-test-generations', async () => {
    type TestGenerationRow = {
      id: string;
      filePath: string;
      prompt: string;
      modelConfigId?: string | null;
      modelId: string;
      providerId?: string | null;
      providerName?: string | null;
      params: string;
      createdAt: string;
    };
    const rows = deps.db.raw().prepare(`
      SELECT tg.id, tg.filePath, tg.prompt, tg.modelConfigId, tg.modelId, tg.providerId, tg.params, tg.createdAt,
             p.name AS providerName
      FROM test_generations tg
      LEFT JOIN providers p ON p.id = tg.providerId
      ORDER BY tg.createdAt DESC
      LIMIT 100
    `).all() as TestGenerationRow[];
    const existingRows = rows.filter((row) => fs.existsSync(row.filePath));
    const knownPaths = new Set(existingRows.map((row) => path.resolve(row.filePath)));
    // 兜底扫描测试图专用目录，补全未入库的文件（saveBuffer 加了 <ts>_<uuid>_ 前缀，
    // 文件名不以 test_ 开头，故该目录全量取图片）
    const testOutputsDir = deps.files.getPaths().testOutputsDir;
    const fallbackRows: TestGenerationRow[] = [];
    try {
      if (fs.existsSync(testOutputsDir)) {
        const entries = fs.readdirSync(testOutputsDir)
          .filter((name) => /\.(png|jpe?g|webp)$/i.test(name));
        for (const name of entries) {
          const filePath = path.join(testOutputsDir, name);
          if (knownPaths.has(path.resolve(filePath))) continue;
          const stat = fs.statSync(filePath);
          fallbackRows.push({
            id: `file_${name}`,
            filePath,
            prompt: '',
            modelConfigId: null,
            modelId: '未知模型',
            providerId: null,
            providerName: null,
            params: '{}',
            createdAt: stat.birthtime?.toISOString?.() || stat.mtime.toISOString()
          });
        }
      }
    } catch {
      /* ignore fallback scan errors */
    }
    return [...existingRows, ...fallbackRows]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100);
  });

  // 删除模型测试生成图：校验路径在测试图专用目录或默认 outputs 目录内（兼容历史落盘），
  // 删除文件并清理 test_generations 表对应记录。
  ipcMain.handle('app:delete-test-image', async (_e, filePath: string) => {
    if (!filePath) return { ok: false as const, error: '缺少路径' };
    const allowedDirs = [
      deps.files.getPaths().testOutputsDir,
      deps.files.getPaths().outputsDir
    ];
    const resolved = path.resolve(filePath);
    const safe = allowedDirs.some((dir) => {
      const rel = path.relative(dir, resolved);
      return rel && !rel.startsWith('..') && !path.isAbsolute(rel);
    });
    if (!safe) {
      logger.warn('delete-test-image', '路径越权', { filePath });
      return { ok: false as const, error: '路径不在允许范围内' };
    }
    if (fs.existsSync(resolved)) {
      try {
        fs.unlinkSync(resolved);
      } catch {
        logger.error('delete-test-image', '删除文件失败', { resolved });
        return { ok: false as const, error: '删除文件失败' };
      }
    }
    // 清理 test_generations 表中所有指向该文件的记录
    try {
      deps.db.raw().prepare(`DELETE FROM test_generations WHERE filePath = ?`).run(resolved);
    } catch {
      /* 即使 DB 清理失败，文件已删，不影响结果 */
    }
    logger.info('delete-test-image', '测试生成图已删除', { resolved });
    return { ok: true as const };
  });


  ipcMain.handle('app:get-setting', async (_e, key: string) => {
    if (!key) return null;
    const row = deps.db.raw().prepare(`SELECT value FROM settings WHERE key = ?`).get(key) as { value?: string } | undefined;
    return row?.value ?? null;
  });
  ipcMain.handle('app:set-setting', async (_e, payload: { key: string; value: string }) => {
    if (!payload?.key) return { ok: false as const, error: '缺少 key' };
    deps.db.raw().prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run(payload.key, String(payload.value ?? ''));
    return { ok: true as const };
  });

  // ---------- 模板图片存储目录（专用，封装 settings）----------
  // 返回当前生效目录（优先 settings，回退默认）
  ipcMain.handle('app:get-templates-dir', async () => {
    return { path: resolveTemplatesDir(), default: deps.files.getPaths().templatesDir };
  });
  // 设置新目录：写入 settings + ensureDir + 返回生效目录
  ipcMain.handle('app:set-templates-dir', async (_e, dir: string) => {
    if (!dir || !dir.trim()) {
      return { ok: false as const, error: '目录不能为空' };
    }
    const resolved = path.resolve(dir.trim());
    try {
      deps.files.ensureDir(resolved);
    } catch (err) {
      return { ok: false as const, error: `目录无法创建：${err instanceof Error ? err.message : String(err)}` };
    }
    deps.db.raw().prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run('templatesDir', resolved);
    logger.info('set-templates-dir', '模板目录已更新', { path: resolved });
    return { ok: true as const, path: resolved };
  });

  // ---------- 生成图片输出目录（专用，封装 settings）----------
  // 返回当前生效目录（优先 settings，回退默认）
  ipcMain.handle('app:get-outputs-dir', async () => {
    return { path: resolveOutputsDir(), default: deps.files.getPaths().outputsDir };
  });
  // 设置新目录：写入 settings + ensureDir + 返回生效目录
  ipcMain.handle('app:set-outputs-dir', async (_e, dir: string) => {
    if (!dir || !dir.trim()) {
      return { ok: false as const, error: '目录不能为空' };
    }
    const resolved = path.resolve(dir.trim());
    try {
      deps.files.ensureDir(resolved);
    } catch (err) {
      return { ok: false as const, error: `目录无法创建：${err instanceof Error ? err.message : String(err)}` };
    }
    deps.db.raw().prepare(`
      INSERT INTO settings (key, value) VALUES (?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value
    `).run('outputsDir', resolved);
    logger.info('set-outputs-dir', '输出目录已更新', { path: resolved });
    return { ok: true as const, path: resolved };
  });

  // ---------- 缓存统计与清理 ----------
  // 统计 uploads / outputs 目录的大小与文件数
  ipcMain.handle('app:get-cache-stats', async () => {
    const uploadsDir = deps.files.getPaths().uploadsDir;
    const outputsDir = deps.files.getPaths().outputsDir;
    const uploadSize = calcDirSize(uploadsDir);
    const outputSize = calcDirSize(outputsDir);
    const uploadFiles = countDirFiles(uploadsDir);
    const outputFiles = countDirFiles(outputsDir);
    return {
      uploads: { size: uploadSize, files: uploadFiles, dir: uploadsDir },
      outputs: { size: outputSize, files: outputFiles, dir: outputsDir },
      totalSize: uploadSize + outputSize,
      totalFiles: uploadFiles + outputFiles
    };
  });
  // 仪表盘统计：tasks 表全量聚合（KPI / 趋势 / 类目 / 模型），只读查询，委托 StatsService
  ipcMain.handle('app:get-dashboard-stats', async () => {
    return deps.stats.getDashboardStats();
  });
  // 清理缓存：清空指定目录集合（uploads / outputs），返回每个目录的清理结果
  ipcMain.handle('app:clear-cache', async (_e, target: 'uploads' | 'outputs' | 'all') => {
    const targets: string[] = [];
    if (target === 'uploads' || target === 'all') targets.push(deps.files.getPaths().uploadsDir);
    if (target === 'outputs' || target === 'all') targets.push(deps.files.getPaths().outputsDir);
    let cleared = 0;
    const skipped: string[] = [];
    for (const dir of targets) {
      const r = emptyDir(dir);
      cleared += r.cleared;
      skipped.push(...r.skipped);
    }
    logger.info('clear-cache', '缓存已清理', { target, cleared, skipped: skipped.length });
    return { ok: true as const, cleared, skipped };
  });

  // 窗口控制（自定义标题栏按钮使用）
  ipcMain.handle('window:minimize', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.minimize();
  });
  ipcMain.handle('window:toggle-maximize', (e) => {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) return { maximized: false };
    if (win.isMaximized()) {
      win.unmaximize();
      return { maximized: false };
    }
    win.maximize();
    return { maximized: true };
  });
  ipcMain.handle('window:is-maximized', (e) => {
    return { maximized: BrowserWindow.fromWebContents(e.sender)?.isMaximized() ?? false };
  });
  ipcMain.handle('window:close', (e) => {
    BrowserWindow.fromWebContents(e.sender)?.close();
  });
}
