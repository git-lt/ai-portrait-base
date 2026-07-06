import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';

/**
 * 日志级别
 */
export type LogLevel = 'info' | 'warn' | 'error';

/**
 * 单条日志条目（前端 / 内存缓冲共用结构）
 */
export interface LogEntry {
  /** 毫秒时间戳 */
  ts: number;
  level: LogLevel;
  /** 来源标识，如 ipc 通道名或服务名 */
  source: string;
  message: string;
  /** 可选附加信息（任意可序列化值） */
  meta?: unknown;
}

/**
 * 系统临时目录下的日志根目录：os.tmpdir()/portraitbase-logs/
 * 当天日志文件名：portraitbase-YYYY-MM-DD.log
 */
const LOG_DIR_NAME = 'portraitbase-logs';
const LOG_FILE_PREFIX = 'portraitbase-';

/** 内存环形缓冲最大条数 */
const MAX_BUFFER = 1000;
/** getLogs 默认拉取条数 */
const DEFAULT_LIMIT = 500;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/** YYYY-MM-DD（本地时区） */
function todayDateString(d = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/**
 * LoggerService
 *
 * - 不依赖数据库，日志按当天日期追加写入系统临时目录下的 `.log` 文件。
 * - 同时在内存维护最近 MAX_BUFFER 条环形缓冲，供前端实时拉取。
 */
export class LoggerService {
  private readonly logDir: string;
  /** 环形缓冲，按时间升序 */
  private buffer: LogEntry[] = [];

  constructor() {
    this.logDir = path.join(os.tmpdir(), LOG_DIR_NAME);
    try {
      fs.mkdirSync(this.logDir, { recursive: true });
    } catch {
      // 目录创建失败不应阻断应用启动，仅打控制台
      // eslint-disable-next-line no-console
      console.error('[LoggerService] 创建日志目录失败:', this.logDir);
    }
  }

  /** 当前日志文件绝对路径 */
  getCurrentLogFile(): string {
    return path.join(this.logDir, `${LOG_FILE_PREFIX}${todayDateString()}.log`);
  }

  /**
   * 写入一条日志
   * @param level   级别
   * @param source  来源
   * @param message 文本
   * @param meta    可选附加信息
   */
  log(level: LogLevel, source: string, message: string, meta?: unknown): void {
    const entry: LogEntry = { ts: Date.now(), level, source, message, meta };
    this.pushBuffer(entry);
    this.appendToFile(entry);
  }

  info(source: string, message: string, meta?: unknown): void {
    this.log('info', source, message, meta);
  }
  warn(source: string, message: string, meta?: unknown): void {
    this.log('warn', source, message, meta);
  }
  error(source: string, message: string, meta?: unknown): void {
    this.log('error', source, message, meta);
  }

  /**
   * 查询日志（从内存缓冲）
   * @param opts.since  仅返回 ts > since 的条目（增量拉取）
   * @param opts.level  级别过滤，未传或 'all' 表示全部
   * @param opts.limit  最大返回条数，默认 500
   */
  getLogs(opts?: { since?: number; level?: string; limit?: number }): {
    entries: LogEntry[];
    serverTime: number;
  } {
    const since = opts?.since ?? 0;
    const level = opts?.level && opts.level !== 'all' ? (opts.level as LogLevel) : null;
    const limit = Math.max(0, opts?.limit ?? DEFAULT_LIMIT);

    let entries = this.buffer.filter((e) => e.ts > since);
    if (level) {
      entries = entries.filter((e) => e.level === level);
    }
    // 取最近 limit 条，保持时间升序
    if (entries.length > limit) {
      entries = entries.slice(entries.length - limit);
    }
    return { entries, serverTime: Date.now() };
  }

  // ---------- 内部 ----------
  private pushBuffer(entry: LogEntry): void {
    this.buffer.push(entry);
    if (this.buffer.length > MAX_BUFFER) {
      // 一次性裁剪到 MAX_BUFFER，避免频繁 splice
      this.buffer.splice(0, this.buffer.length - MAX_BUFFER);
    }
  }

  private appendToFile(entry: LogEntry): void {
    const line = this.formatLine(entry);
    try {
      fs.appendFileSync(this.getCurrentLogFile(), line + '\n', 'utf8');
    } catch {
      // 写盘失败忽略，不影响主流程
    }
  }

  /** 文件行格式：[ISO] [LEVEL] [source] message {meta-json} */
  private formatLine(entry: LogEntry): string {
    const iso = new Date(entry.ts).toISOString();
    const metaStr =
      entry.meta === undefined
        ? ''
        : ' ' + safeStringify(entry.meta);
    return `[${iso}] [${entry.level.toUpperCase()}] [${entry.source}] ${entry.message}${metaStr}`;
  }
}

function safeStringify(v: unknown): string {
  try {
    if (v instanceof Error) {
      return JSON.stringify({ message: v.message, stack: v.stack });
    }
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}
