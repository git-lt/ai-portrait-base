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
    // 数据迁移：按模型原 name 自动归组创建供应商（幂等）
    this.migrateProviders();
    // 数据迁移：为历史供应商补 category（从所属模型推导）
    this.migrateProviderCategories();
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
