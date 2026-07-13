import { DatabaseService } from './database.js';
import { FileService } from './files.js';
import { AiService } from './ai.js';
import { LoggerService } from './logger.js';
import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export class TaskService {
  constructor(
    private db: DatabaseService,
    private files: FileService,
    private ai: AiService,
    private logger: LoggerService
  ) {}

  private resolveOutputsDir(): string {
    const defaultDir = this.files.getPaths().outputsDir;
    try {
      const row = this.db.raw().prepare(`SELECT value FROM settings WHERE key = ?`).get('outputsDir') as { value?: string } | undefined;
      const dir = row?.value?.trim() ? path.resolve(row.value.trim()) : defaultDir;
      this.files.ensureDir(dir);
      return dir;
    } catch {
      return defaultDir;
    }
  }

  async createTask(input: {
    category: string;
    templateId: string;
    inputPath: string;
    params: Record<string, unknown>;
  }) {
    const id = `task_${randomUUID().slice(0, 8)}`;
    const now = new Date().toISOString();
    const promptSnapshot = typeof input.params.prompt === 'string' ? input.params.prompt : JSON.stringify(input.params);
    this.db.raw().prepare(`
      INSERT INTO tasks (id, category, templateId, inputPath, status, params, promptSnapshot, cost, createdAt)
      VALUES (@id, @category, @templateId, @inputPath, 'pending', @params, @promptSnapshot, 0, @createdAt)
    `).run({
      id,
      category: input.category,
      templateId: input.templateId,
      inputPath: input.inputPath,
      params: JSON.stringify(input.params),
      promptSnapshot,
      createdAt: now
    });

    queueMicrotask(async () => {
      const startedAt = Date.now();
      try {
        const start = new Date().toISOString();
        this.db.raw().prepare(`UPDATE tasks SET status = 'running', startedAt = ? WHERE id = ?`).run(start, id);
        const result = await this.ai.generate(input);
        if (!result.ok) {
          this.db.raw().prepare(`UPDATE tasks SET status = 'failed', finishedAt = ?, errorCode = ?, errorMessage = ? WHERE id = ?`)
            .run(new Date().toISOString(), 'AI_FAILED', result.error || 'generate failed', id);
          this.logger.warn('tasks', `任务失败 · ${id} · ${Date.now() - startedAt}ms`, { category: input.category, error: result.error });
          return;
        }

        const outputName = `${id}.png`;
        const filePath = this.files.saveBuffer(this.resolveOutputsDir(), outputName, result.buffer);
        this.db.raw().prepare(`
          INSERT INTO assets (id, taskId, kind, filePath, width, height, mimeType, createdAt)
          VALUES (?, ?, 'output', ?, ?, ?, ?, ?)
        `).run(`asset_${randomUUID().slice(0, 8)}`, id, filePath, result.width, result.height, result.mimeType, new Date().toISOString());

        this.db.raw().prepare(`UPDATE tasks SET status = 'succeeded', outputPath = ?, finishedAt = ?, cost = ? WHERE id = ?`)
          .run(filePath, new Date().toISOString(), 0.02, id);
        this.db.raw().prepare(`INSERT INTO history (id, taskId, title, createdAt) VALUES (?, ?, ?, ?)`)
          .run(`hist_${randomUUID().slice(0, 8)}`, id, `${input.category} - ${input.templateId}`, new Date().toISOString());
        this.logger.info('tasks', `任务完成 · ${id} · ${Date.now() - startedAt}ms`, { category: input.category, outputPath: filePath });
      } catch (err) {
        this.db.raw().prepare(`UPDATE tasks SET status = 'failed', finishedAt = ?, errorCode = ?, errorMessage = ? WHERE id = ?`)
          .run(new Date().toISOString(), 'TASK_FAILED', err instanceof Error ? err.message : String(err), id);
        this.logger.error('tasks', `任务异常 · ${id} · ${Date.now() - startedAt}ms · ${err instanceof Error ? err.message : String(err)}`);
      }
    });

    return { id, status: 'pending' as const };
  }
}
