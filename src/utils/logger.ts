/**
 * 结构化日志系统
 * 支持多级别、多输出、请求追踪
 */

import * as fs from 'fs';
import * as path from 'path';

export enum LogLevel {
  DEBUG = 0,
  INFO = 1,
  WARN = 2,
  ERROR = 3,
}

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  levelName: string;
  message: string;
  traceId?: string;
  requestId?: string;
  data?: Record<string, unknown>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
}

export interface LoggerConfig {
  level: LogLevel;
  console: boolean;
  file: boolean;
  filePath: string;
  maxFileSize: number;
  maxFiles: number;
  jsonFormat: boolean;
  traceIdHeader?: string;
}

const DEFAULT_CONFIG: LoggerConfig = {
  level: LogLevel.INFO,
  console: true,
  file: true,
  filePath: 'logs',
  maxFileSize: 10 * 1024 * 1024, // 10MB
  maxFiles: 7,
  jsonFormat: false,
};

/**
 * 生成 UUID v4
 */
function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

/**
 * 获取当天日期字符串
 */
function getDateString(): string {
  return new Date().toISOString().split('T')[0];
}

/**
 * 获取日志文件名
 */
function getLogFileName(date: string): string {
  return `app-${date}.log`;
}

export class Logger {
  private config: LoggerConfig;
  private currentDate: string;
  private fileStream: fs.WriteStream | null = null;
  private traceId: string | null = null;
  private requestId: string | null = null;
  private static instance: Logger | null = null;

  private constructor(config: Partial<LoggerConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    this.currentDate = getDateString();
    // 确保日志目录存在后再初始化文件流
    if (this.config.file) {
      this.ensureLogDirectory();
      this.initFileStream();
    }
  }

  /**
   * 获取 Logger 单例
   */
  public static getLogger(config?: Partial<LoggerConfig>): Logger {
    if (!Logger.instance) {
      Logger.instance = new Logger(config);
    }
    return Logger.instance;
  }

  /**
   * 重置 Logger 单例
   */
  public static resetLogger(): void {
    if (Logger.instance?.fileStream) {
      Logger.instance.fileStream.end();
      Logger.instance.fileStream = null;
    }
    Logger.instance = null;
  }

  /**
   * 设置请求追踪 ID
   */
  public setTraceId(traceId: string): void {
    this.traceId = traceId;
  }

  /**
   * 设置请求 ID
   */
  public setRequestId(requestId: string): void {
    this.requestId = requestId;
  }

  /**
   * 清除追踪上下文
   */
  public clearContext(): void {
    this.traceId = null;
    this.requestId = null;
  }

  /**
   * 生成新的追踪 ID
   */
  public generateTraceId(): string {
    this.traceId = generateUUID();
    return this.traceId;
  }

  /**
   * 创建子日志器（带父子追踪上下文）
   */
  public child(data: Record<string, unknown>): ChildLogger {
    return new ChildLogger(this, data);
  }

  /**
   * 确保日志目录存在
   */
  private ensureLogDirectory(): void {
    if (!this.config.file) return;

    const logDir = path.resolve(process.cwd(), this.config.filePath);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
  }

  /**
   * 初始化文件流
   */
  private initFileStream(): void {
    if (!this.config.file) return;

    // 检查日期是否变化
    const today = getDateString();
    if (this.currentDate !== today) {
      this.currentDate = today;
      if (this.fileStream) {
        this.fileStream.end();
        this.fileStream = null;
      }
    }

    const logFile = path.resolve(
      process.cwd(),
      this.config.filePath,
      getLogFileName(this.currentDate)
    );

    // 检查文件大小
    try {
      if (fs.existsSync(logFile)) {
        const stats = fs.statSync(logFile);
        if (stats.size >= this.config.maxFileSize) {
          this.rotateLog();
          return; // rotateLog 已经创建了新流
        }
      }
    } catch {
      // 文件不存在或其他错误，忽略
    }

    // 如果流不存在（被 rotateLog 清空或首次创建），创建新流
    if (!this.fileStream) {
      this.fileStream = fs.createWriteStream(logFile, { flags: 'a' });
    }
  }

  /**
   * 轮转日志文件
   */
  private rotateLog(): void {
    const today = getDateString();
    const logDir = path.resolve(process.cwd(), this.config.filePath);

    // 关闭旧流并清空引用
    if (this.fileStream) {
      this.fileStream.end();
      this.fileStream = null;
    }

    // 移动当前文件到带日期的备份
    const currentFile = path.join(logDir, getLogFileName(this.currentDate));
    const backupFile = path.join(
      logDir,
      `app-${this.currentDate}-${Date.now()}.log`
    );

    try {
      if (fs.existsSync(currentFile)) {
        fs.renameSync(currentFile, backupFile);
      }
    } catch {
      // 忽略重命名错误
    }

    // 清理旧文件
    this.cleanOldLogs();

    // 重新创建流
    this.currentDate = today;
    this.fileStream = fs.createWriteStream(
      path.join(logDir, getLogFileName(today)),
      { flags: 'a' }
    );
  }

  /**
   * 清理旧日志文件
   */
  private cleanOldLogs(): void {
    const logDir = path.resolve(process.cwd(), this.config.filePath);

    try {
      const files = fs.readdirSync(logDir);
      const logFiles = files
        .filter((f) => f.startsWith('app-') && f.endsWith('.log'))
        .map((f) => ({
          name: f,
          path: path.join(logDir, f),
          time: fs.statSync(path.join(logDir, f)).mtime.getTime(),
        }))
        .sort((a, b) => b.time - a.time);

      // 删除超出数量的文件
      if (logFiles.length > this.config.maxFiles) {
        const toDelete = logFiles.slice(this.config.maxFiles);
        for (const file of toDelete) {
          try {
            fs.unlinkSync(file.path);
          } catch {
            // 忽略删除错误
          }
        }
      }
    } catch {
      // 忽略错误
    }
  }

  /**
   * 格式化日志条目
   */
  private formatEntry(entry: LogEntry): string {
    if (this.config.jsonFormat) {
      return JSON.stringify(entry);
    }

    const base = `[${entry.timestamp}] [${entry.levelName}]`;
    const trace = entry.traceId ? ` [${entry.traceId}]` : '';
    const request = entry.requestId ? ` [req:${entry.requestId}]` : '';
    const dataStr = entry.data ? ` ${JSON.stringify(entry.data)}` : '';
    const errorStr = entry.error
      ? `\n  Error: ${entry.error.name}: ${entry.error.message}${
          entry.error.stack ? `\n  Stack: ${entry.error.stack}` : ''
        }`
      : '';

    return `${base}${trace}${request}: ${entry.message}${dataStr}${errorStr}`;
  }

  /**
   * 创建日志条目
   */
  private createEntry(
    level: LogLevel,
    levelName: string,
    message: string,
    data?: Record<string, unknown>,
    error?: Error
  ): LogEntry {
    const entry: LogEntry = {
      timestamp: new Date().toISOString(),
      level,
      levelName,
      message,
      traceId: this.traceId || undefined,
      requestId: this.requestId || undefined,
      data,
    };

    if (error) {
      entry.error = {
        name: error.name,
        message: error.message,
        stack: error.stack,
      };
    }

    return entry;
  }

  /**
   * 写入日志
   */
  private write(entry: LogEntry): void {
    const formatted = this.formatEntry(entry);

    if (this.config.console) {
      if (entry.level === LogLevel.ERROR) {
        console.error(formatted);
      } else if (entry.level === LogLevel.WARN) {
        console.warn(formatted);
      } else {
        console.log(formatted);
      }
    }

    if (this.config.file && this.fileStream) {
      this.fileStream.write(formatted + '\n');
    }
  }

  /**
   * 检查日志级别
   */
  private shouldLog(level: LogLevel): boolean {
    return level >= this.config.level;
  }

  /**
   * Debug 级别日志
   */
  public debug(message: string, data?: Record<string, unknown>): void {
    if (!this.shouldLog(LogLevel.DEBUG)) return;
    const entry = this.createEntry(
      LogLevel.DEBUG,
      'DEBUG',
      message,
      data
    );
    this.write(entry);
  }

  /**
   * Info 级别日志
   */
  public info(message: string, data?: Record<string, unknown>): void {
    if (!this.shouldLog(LogLevel.INFO)) return;
    const entry = this.createEntry(LogLevel.INFO, 'INFO', message, data);
    this.write(entry);
  }

  /**
   * Warn 级别日志
   */
  public warn(message: string, data?: Record<string, unknown>): void {
    if (!this.shouldLog(LogLevel.WARN)) return;
    const entry = this.createEntry(LogLevel.WARN, 'WARN', message, data);
    this.write(entry);
  }

  /**
   * Error 级别日志
   */
  public error(
    message: string,
    error?: Error,
    data?: Record<string, unknown>
  ): void {
    if (!this.shouldLog(LogLevel.ERROR)) return;
    const entry = this.createEntry(LogLevel.ERROR, 'ERROR', message, data, error);
    this.write(entry);
  }

  /**
   * 获取当前配置
   */
  public getConfig(): LoggerConfig {
    return { ...this.config };
  }

  /**
   * 更新配置
   */
  public updateConfig(config: Partial<LoggerConfig>): void {
    this.config = { ...this.config, ...config };
    if (config.filePath || config.maxFiles || config.maxFileSize) {
      this.ensureLogDirectory();
    }
  }

  /**
   * 刷新文件流
   */
  public flush(): void {
    if (this.fileStream) {
      // WriteStream 没有 TypeScript 类型定义的 flush 方法
      // 使用 fs.fsyncSync 确保数据写入磁盘
      const fd = (this.fileStream as unknown as { fd: number }).fd;
      if (fd) {
        fs.fsyncSync(fd);
      }
    }
  }

  /**
   * 关闭日志器
   */
  public close(): void {
    if (this.fileStream) {
      this.fileStream.end();
      this.fileStream = null;
    }
  }
}

/**
 * 子日志器
 */
class ChildLogger {
  private parent: Logger;
  private data: Record<string, unknown>;

  constructor(parent: Logger, data: Record<string, unknown>) {
    this.parent = parent;
    this.data = data;
  }

  public debug(message: string, data?: Record<string, unknown>): void {
    this.parent.debug(message, { ...this.data, ...data });
  }

  public info(message: string, data?: Record<string, unknown>): void {
    this.parent.info(message, { ...this.data, ...data });
  }

  public warn(message: string, data?: Record<string, unknown>): void {
    this.parent.warn(message, { ...this.data, ...data });
  }

  public error(message: string, error?: Error, data?: Record<string, unknown>): void {
    this.parent.error(message, error, { ...this.data, ...data });
  }
}

// 导出单例获取函数
export function getLogger(config?: Partial<LoggerConfig>): Logger {
  return Logger.getLogger(config);
}

export function resetLogger(): void {
  Logger.resetLogger();
}

export { generateUUID };
