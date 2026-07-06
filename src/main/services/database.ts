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
        enabled INTEGER NOT NULL DEFAULT 1,
        priority INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS models (
        id TEXT PRIMARY KEY,
        providerId TEXT NOT NULL,
        name TEXT NOT NULL,
        capabilities TEXT NOT NULL,
        qualityTier TEXT NOT NULL,
        pricingRules TEXT NOT NULL,
        enabled INTEGER NOT NULL DEFAULT 1,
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
    `);
    // 兼容已有库：补 isDefault 列（历史库无此列）
    const cols = this.db.prepare(`PRAGMA table_info(model_configs)`).all() as { name: string }[];
    if (!cols.some((c) => c.name === 'isDefault')) {
      this.db.exec(`ALTER TABLE model_configs ADD COLUMN isDefault INTEGER NOT NULL DEFAULT 0`);
    }
  }

  raw() {
    return this.db;
  }
}
