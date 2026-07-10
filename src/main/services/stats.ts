import type { DatabaseService } from './database.js';
import type { LoggerService } from './logger.js';

/**
 * 仪表盘统计返回结构。
 * 与 src/renderer/src/types/window.d.ts 中的 DashboardStats 类型保持一一对应，
 * 改字段时务必同步两处。
 */
export interface DashboardStats {
  range: string;
  totals: {
    generated: number;       // succeeded 数（有效产出）
    succeeded: number;
    failed: number;
    pending: number;         // pending + running
    successRate: number;     // 0~1
    totalCost: number;       // SUM(cost) where succeeded
    avgDurationSec: number | null; // 仅 succeeded，无样本时 null
    firstUsedAt: string | null;    // MIN(createdAt)
    lastUsedAt: string | null;     // MAX(createdAt)
  };
  // 近 30 天按日聚合（含所有状态的任务，cost 仅计 succeeded）
  daily: Array<{ date: string; count: number; cost: number }>;
  // 按生成类目分组（仅 succeeded），按数量降序，最多 10
  byCategory: Array<{ category: string; count: number }>;
  // 按 model_configs 分组（含失败统计）
  byModel: Array<{
    modelId: string;
    name: string | null;
    count: number;
    failed: number;
    cost: number;
  }>;
}

/** 零值结构：任何 SQL 失败时返回它，绝不向 IPC 抛错 */
function emptyStats(): DashboardStats {
  return {
    range: 'all',
    totals: {
      generated: 0,
      succeeded: 0,
      failed: 0,
      pending: 0,
      successRate: 0,
      totalCost: 0,
      avgDurationSec: null,
      firstUsedAt: null,
      lastUsedAt: null
    },
    daily: [],
    byCategory: [],
    byModel: []
  };
}

export class StatsService {
  constructor(private db: DatabaseService, private logger: LoggerService) {}

  /**
   * 一次性聚合所有面板所需统计。全部为 SELECT，无任何写入。
   * tasks 表为单机人级数据量，全表扫描毫秒级，故不建额外索引（零侵入）。
   */
  getDashboardStats(): DashboardStats {
    try {
      const raw = this.db.raw();
      const result = emptyStats();

      // 1. 各状态计数 + 成本汇总
      const statusRows = raw
        .prepare(`SELECT status AS status, COUNT(*) AS c, COALESCE(SUM(cost), 0) AS cost FROM tasks GROUP BY status`)
        .all() as Array<{ status: string; c: number; cost: number }>;
      for (const row of statusRows) {
        if (row.status === 'succeeded') {
          result.totals.succeeded = row.c;
          result.totals.generated = row.c;
          result.totals.totalCost = row.cost;
        } else if (row.status === 'failed') {
          result.totals.failed = row.c;
        } else {
          // pending / running 等都计入"在途"
          result.totals.pending += row.c;
        }
      }
      const finished = result.totals.succeeded + result.totals.failed;
      result.totals.successRate = finished > 0 ? result.totals.succeeded / finished : 0;

      // 2. 平均耗时（秒），仅 succeeded 且 startedAt/finishedAt 齐全
      const latencyRow = raw
        .prepare(`
          SELECT AVG((julianday(finishedAt) - julianday(startedAt)) * 86400) AS avg
          FROM tasks
          WHERE status = 'succeeded' AND finishedAt IS NOT NULL AND startedAt IS NOT NULL
        `)
        .get() as { avg: number | null } | undefined;
      result.totals.avgDurationSec = latencyRow?.avg != null ? latencyRow.avg : null;

      // 3. 首末使用时间
      const timeRow = raw
        .prepare(`SELECT MIN(createdAt) AS min, MAX(createdAt) AS max FROM tasks`)
        .get() as { min: string | null; max: string | null } | undefined;
      result.totals.firstUsedAt = timeRow?.min ?? null;
      result.totals.lastUsedAt = timeRow?.max ?? null;

      // 4. 近 30 天按日聚合（用 ISO 字符串前缀分组，规避 strftime 版本差异）
      const since = this.isoDaysAgo(30);
      const dailyRows = raw
        .prepare(`
          SELECT substr(createdAt, 1, 10) AS d, COUNT(*) AS c,
                 COALESCE(SUM(CASE WHEN status = 'succeeded' THEN cost ELSE 0 END), 0) AS cost
          FROM tasks
          WHERE createdAt >= ?
          GROUP BY d
          ORDER BY d ASC
        `)
        .all(since) as Array<{ d: string; c: number; cost: number }>;
      result.daily = dailyRows.map((row) => ({ date: row.d, count: row.c, cost: row.cost }));

      // 5. 按类目分组（仅 succeeded），Top 10。
      // 口径与 list-history 对齐：优先取 templates.category（模板自身分类），
      // 回退 tasks.category 并映射为中文标签（参考图生成 / 证件照 / 未分类模板）。
      const categoryRows = raw
        .prepare(`
          SELECT t.category AS taskCategory, tpl.category AS templateCategory, COUNT(*) AS c
          FROM tasks t
          LEFT JOIN templates tpl ON tpl.id = t.templateId
          WHERE t.status = 'succeeded'
          GROUP BY COALESCE(NULLIF(tpl.category, ''), t.category)
          ORDER BY c DESC
          LIMIT 10
        `)
        .all() as Array<{ taskCategory: string; templateCategory: string | null; c: number }>;
      result.byCategory = categoryRows.map((row) => {
        let display = row.templateCategory || row.taskCategory || '未分类';
        if (row.taskCategory === 'workshop-reference') display = '参考图生成';
        else if (row.taskCategory === 'certificate' && !row.templateCategory) display = '证件照';
        else if (row.taskCategory === 'workshop-template' && !row.templateCategory) display = '未分类模板';
        else if (row.taskCategory === 'workshop-photo-restoration') display = '高清修复';
        else if (row.taskCategory === 'workshop-hairstyle-grid') display = '发型设计';
        else if (row.taskCategory === 'workshop-emoji-grid') display = '表情包设计';
        else if (row.taskCategory === 'workshop-avatar-grid') display = '头像设计';
        else if (row.taskCategory === 'workshop-outfit-change') display = '换装';
        return { category: display, count: row.c };
      });

      // 6. 按模型分组（JOIN model_configs），含失败数
      const modelRows = raw
        .prepare(`
          SELECT t.modelId AS modelId, mc.name AS name, COUNT(*) AS c,
                 SUM(CASE WHEN t.status = 'failed' THEN 1 ELSE 0 END) AS f,
                 COALESCE(SUM(t.cost), 0) AS cost
          FROM tasks t
          LEFT JOIN model_configs mc ON mc.id = t.modelId
          WHERE t.modelId IS NOT NULL
          GROUP BY t.modelId
          ORDER BY c DESC
        `)
        .all() as Array<{ modelId: string; name: string | null; c: number; f: number; cost: number }>;
      result.byModel = modelRows.map((row) => ({
        modelId: row.modelId,
        name: row.name,
        count: row.c,
        failed: row.f,
        cost: row.cost
      }));

      return result;
    } catch (err) {
      this.logger.error('stats', '聚合仪表盘统计失败', { error: err instanceof Error ? err.message : String(err) });
      return emptyStats();
    }
  }

  /** 当前时间往前推 days 天的 ISO 字符串（用于 SQL 比较） */
  private isoDaysAgo(days: number): string {
    const d = new Date();
    d.setDate(d.getDate() - days);
    return d.toISOString();
  }
}
