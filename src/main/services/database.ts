import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

export class DatabaseService {
  private db: any;

  constructor(dbPath: string) {
    fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    const require = createRequire(import.meta.url);
    const Database = require('better-sqlite3');
    this.db = new Database(dbPath);
    this.db.pragma('journal_mode = WAL');
    this.bootstrap();
  }

  private bootstrap() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        protocol TEXT NOT NULL,
        apiBaseUrl TEXT NOT NULL,
        apiKey TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'image-generation',
        type TEXT NOT NULL DEFAULT '',
        enabled INTEGER NOT NULL DEFAULT 1,
        priority INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        name TEXT NOT NULL,
        params TEXT NOT NULL,
        prompt TEXT NOT NULL,
        sampleImages TEXT NOT NULL,
        coverImage TEXT,
        modelId TEXT NOT NULL DEFAULT 'gpt-image-2',
        tags TEXT NOT NULL DEFAULT '[]',
        featureType TEXT NOT NULL DEFAULT 'legacy',
        sortOrder INTEGER NOT NULL DEFAULT 0,
        enabled INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS tasks (
        id TEXT PRIMARY KEY,
        category TEXT NOT NULL,
        templateId TEXT NOT NULL,
        inputPath TEXT NOT NULL,
        outputPath TEXT,
        status TEXT NOT NULL,
        params TEXT NOT NULL,
        providerId TEXT,
        modelId TEXT,
        promptSnapshot TEXT NOT NULL,
        cost REAL NOT NULL DEFAULT 0,
        errorCode TEXT,
        errorMessage TEXT,
        createdAt TEXT NOT NULL,
        startedAt TEXT,
        finishedAt TEXT
      );
      CREATE TABLE IF NOT EXISTS assets (
        id TEXT PRIMARY KEY,
        taskId TEXT NOT NULL,
        kind TEXT NOT NULL,
        filePath TEXT NOT NULL,
        previewPath TEXT,
        width INTEGER NOT NULL DEFAULT 0,
        height INTEGER NOT NULL DEFAULT 0,
        mimeType TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS history (
        id TEXT PRIMARY KEY,
        taskId TEXT NOT NULL,
        title TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS model_configs (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        baseUrl TEXT NOT NULL,
        apiKey TEXT NOT NULL,
        modelId TEXT NOT NULL,
        category TEXT NOT NULL,
        remark TEXT,
        enabled INTEGER NOT NULL DEFAULT 1,
        isDefault INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS test_generations (
        id TEXT PRIMARY KEY,
        filePath TEXT NOT NULL,
        prompt TEXT NOT NULL,
        modelConfigId TEXT,
        modelId TEXT NOT NULL,
        providerId TEXT,
        params TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );
    `);
    // 兼容已有库：补 isDefault 列（历史库无此列）
    const cols = this.db.prepare(`PRAGMA table_info(model_configs)`).all() as { name: string }[];
    if (!cols.some((c) => c.name === 'isDefault')) {
      this.db.exec(`ALTER TABLE model_configs ADD COLUMN isDefault INTEGER NOT NULL DEFAULT 0`);
    }
    // 补 providerId 列（供应商关联）
    if (!cols.some((c) => c.name === 'providerId')) {
      this.db.exec(`ALTER TABLE model_configs ADD COLUMN providerId TEXT`);
    }
    // 补 providers.category 列（供应商分类，权威分类来源）
    const providerCols = this.db.prepare(`PRAGMA table_info(providers)`).all() as { name: string }[];
    if (!providerCols.some((c) => c.name === 'category')) {
      this.db.exec(`ALTER TABLE providers ADD COLUMN category TEXT NOT NULL DEFAULT 'image-generation'`);
    }
    if (!providerCols.some((c) => c.name === 'type')) {
      this.db.exec(`ALTER TABLE providers ADD COLUMN type TEXT NOT NULL DEFAULT ''`);
    }
    const templateCols = this.db.prepare(`PRAGMA table_info(templates)`).all() as { name: string }[];
    if (!templateCols.some((c) => c.name === 'modelId')) {
      this.db.exec(`ALTER TABLE templates ADD COLUMN modelId TEXT NOT NULL DEFAULT 'gpt-image-2'`);
    }
    if (!templateCols.some((c) => c.name === 'tags')) {
      this.db.exec(`ALTER TABLE templates ADD COLUMN tags TEXT NOT NULL DEFAULT '[]'`);
    }
    if (!templateCols.some((c) => c.name === 'featureType')) {
      this.db.exec(`ALTER TABLE templates ADD COLUMN featureType TEXT NOT NULL DEFAULT 'legacy'`);
    }
    if (!templateCols.some((c) => c.name === 'sortOrder')) {
      this.db.exec(`ALTER TABLE templates ADD COLUMN sortOrder INTEGER NOT NULL DEFAULT 0`);
    }
    this.db.exec(`CREATE INDEX IF NOT EXISTS idx_templates_feature ON templates (featureType, enabled, category, sortOrder, createdAt)`);
    this.seedWorkshopTemplates();
    // 数据迁移：按模型原 name 自动归组创建供应商（幂等）
    this.migrateProviders();
    // 数据迁移：为历史供应商补 category（从所属模型推导）
    this.migrateProviderCategories();
  }

  private seedWorkshopTemplates() {
    const now = new Date().toISOString();
    const templates = [
      ['builtin_hairstyle_short', 'hairstyle', '短发', '短发', '利落自然短发，层次清晰，适合人物脸型', '短发'],
      ['builtin_hairstyle_long_straight', 'hairstyle', '长直发', '长直发', '自然长直发，柔顺有光泽，中分或自然侧分', '长直发'],
      ['builtin_hairstyle_curl', 'hairstyle', '自然卷', '卷发', '自然蓬松卷发，卷度柔和，发丝真实', '卷发'],
      ['builtin_hairstyle_wave', 'hairstyle', '中长波浪', '卷发', '中长发波浪卷，优雅自然，发量适中', '波浪'],
      ['builtin_hairstyle_updo', 'hairstyle', '利落盘发', '盘发', '干净利落的低盘发，发丝整理自然', '盘发'],
      ['builtin_hairstyle_dye', 'hairstyle', '轻染发', '染发', '自然低饱和棕色染发，发色均匀真实', '染发'],
      ['builtin_emoji_happy', 'emoji-pack', '开心', '情绪', '开心大笑，明亮友好的表情，轻度卡通化', '开心|好耶'],
      ['builtin_emoji_angry', 'emoji-pack', '生气', '情绪', '鼓起脸颊的生气表情，轻度夸张，保持可爱', '生气'],
      ['builtin_emoji_surprised', 'emoji-pack', '震惊', '情绪', '睁大眼睛的震惊表情，轻度夸张', '震惊'],
      ['builtin_emoji_aggrieved', 'emoji-pack', '委屈', '情绪', '委屈但可爱的表情，眼神湿润', '委屈'],
      ['builtin_emoji_proud', 'emoji-pack', '得意', '情绪', '自信得意的表情，微微扬眉', '得意'],
      ['builtin_emoji_cry', 'emoji-pack', '流泪', '情绪', '轻度流泪表情，情绪清晰但不过度夸张', '呜呜'],
      ['builtin_emoji_heart', 'emoji-pack', '比心', '手势', '微笑比心手势，半身构图', '比心'],
      ['builtin_emoji_cheer', 'emoji-pack', '加油', '手势', '握拳加油动作，积极有活力', '加油'],
      ['builtin_emoji_like', 'emoji-pack', '点赞', '手势', '竖起大拇指点赞，友好表情', '点赞'],
      ['builtin_avatar_business', 'avatar', '商务头像', '写实', '专业商务头像，简洁纯色背景，头肩构图，柔和棚拍光线', '商务'],
      ['builtin_avatar_id', 'avatar', '证件感头像', '写实', '干净证件感头像，正面半身，简洁背景，光线均匀', '证件'],
      ['builtin_avatar_illustration', 'avatar', '插画头像', '插画', '精致现代插画头像，线条干净，色彩克制', '插画'],
      ['builtin_avatar_3d', 'avatar', '3D头像', '3D', '高质感 3D 卡通头像，柔和材质和光影', '3D'],
      ['builtin_avatar_anime', 'avatar', '动漫头像', '动漫', '清新动漫风头像，脸部清晰，构图适合头像裁切', '动漫'],
      ['builtin_avatar_chinese', 'avatar', '国风头像', '国风', '雅致国风头像，传统配色与细腻光影', '国风'],
      ['builtin_outfit_business', 'outfit', '商务正装', '职场', '剪裁合体的商务西装与衬衫，正式专业', '正装'],
      ['builtin_outfit_commute', 'outfit', '通勤简约', '职场', '简约通勤服装，干净利落，低饱和配色', '通勤'],
      ['builtin_outfit_casual', 'outfit', '休闲日常', '日常', '舒适自然的休闲日常穿搭，材质真实', '休闲'],
      ['builtin_outfit_evening', 'outfit', '优雅礼服', '礼服', '优雅正式礼服，细节克制，质感高级', '礼服'],
      ['builtin_outfit_chinese', 'outfit', '国风服饰', '国风', '简约雅致的国风服饰，传统元素自然融入', '国风'],
      ['builtin_outfit_sport', 'outfit', '运动装', '运动', '轻便运动服装，面料透气，风格有活力', '运动']
    ] as const;
    const insert = this.db.prepare(`
      INSERT OR IGNORE INTO templates (id, category, name, params, prompt, sampleImages, coverImage, modelId, tags, featureType, sortOrder, enabled, createdAt, updatedAt)
      VALUES (?, ?, ?, ?, ?, '[]', NULL, 'gpt-image-2', ?, ?, ?, 1, ?, ?)
    `);
    const tx = this.db.transaction(() => {
      templates.forEach(([id, featureType, name, category, prompt, meta], index) => {
        const [tags, defaultCaption] = meta.split('|');
        insert.run(id, category, name, JSON.stringify(defaultCaption ? { defaultCaption } : {}), prompt, JSON.stringify([tags]), featureType, index + 1, now, now);
      });
    });
    tx();
  }

  /**
   * 按模型原 name 自动归组迁移：
   * 1. 查 providerId IS NULL 的模型，按 name 去重分组；
   * 2. 每个唯一 name 创建一条同名供应商（name 即供应商名，baseUrl/apiKey 取该组首个模型）；
   * 3. 同 name 的模型关联到该 provider。
   * 幂等：providerId 已有值的模型不处理。
   */
  private migrateProviders() {
    const now = new Date().toISOString();
    const orphans = this.db
      .prepare(`SELECT id, name, baseUrl, apiKey, category FROM model_configs WHERE providerId IS NULL`)
      .all() as { id: string; name: string; baseUrl: string; apiKey: string; category: string }[];
    if (orphans.length === 0) return;

    // name → providerId 映射（本次迁移内新建的）
    const created = new Map<string, string>();
    const insertProvider = this.db.prepare(`
      INSERT INTO providers (id, name, protocol, apiBaseUrl, apiKey, category, type, enabled, priority, createdAt, updatedAt)
      VALUES (@id, @name, @protocol, @apiBaseUrl, @apiKey, @category, @type, @enabled, @priority, @createdAt, @updatedAt)
    `);
    const updateModel = this.db.prepare(`UPDATE model_configs SET providerId = ? WHERE id = ?`);

    const tx = this.db.transaction(() => {
      for (const m of orphans) {
        let providerId = created.get(m.name);
        if (!providerId) {
          providerId = `prov_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
          insertProvider.run({
            id: providerId,
            name: m.name,
            protocol: 'openai',
            apiBaseUrl: m.baseUrl,
            apiKey: m.apiKey,
            category: m.category || 'image-generation',
            type: '',
            enabled: 1,
            priority: 1,
            createdAt: now,
            updatedAt: now
          });
          created.set(m.name, providerId);
        }
        updateModel.run(providerId, m.id);
      }
    });
    tx();
  }

  /** 为历史供应商补 category：优先取其下第一个模型的 category，否则默认 image-generation */
  private migrateProviderCategories() {
    const providers = this.db
      .prepare(`SELECT id, category FROM providers`)
      .all() as { id: string; category?: string | null }[];
    if (providers.length === 0) return;

    const findCategory = this.db.prepare(
      `SELECT category FROM model_configs WHERE providerId = ? LIMIT 1`
    );
    const updateProvider = this.db.prepare(
      `UPDATE providers SET category = ? WHERE id = ?`
    );

    const tx = this.db.transaction(() => {
      for (const p of providers) {
        if (p.category) continue;
        const row = findCategory.get(p.id) as { category?: string } | undefined;
        updateProvider.run(row?.category || 'image-generation', p.id);
      }
    });
    tx();
  }

  raw() {
    return this.db;
  }
}
