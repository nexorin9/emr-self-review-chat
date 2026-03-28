/**
 * 性能优化与内存管理模块
 * 包含：大文本分块、内存监控、进程清理
 */

import * as zlib from 'zlib';
import { promisify } from 'util';

const gzipAsync = promisify(zlib.gzip);
const gunzipAsync = promisify(zlib.gunzip);

/**
 * 性能配置接口
 */
export interface PerformanceConfig {
  /** 大文本分块阈值（字符数），默认 10000 */
  chunkThreshold?: number;
  /** 每个分块的最大字符数，默认 8000 */
  chunkSize?: number;
  /** 内存监控间隔（毫秒），默认 30000 */
  monitorInterval?: number;
  /** 内存警告阈值（MB），默认 512 */
  memoryWarningThreshold?: number;
  /** 内存严重阈值（MB），默认 768 */
  memoryCriticalThreshold?: number;
}

/**
 * 内存状态
 */
export interface MemoryStatus {
  /** 当前内存使用量（字节） */
  heapUsed: number;
  /** 堆总大小（字节） */
  heapTotal: number;
  /** 内存使用率（%） */
  usageRate: number;
  /** 是否达到警告阈值 */
  isWarning: boolean;
  /** 是否达到严重阈值 */
  isCritical: boolean;
}

/**
 * 文本分块结果
 */
export interface ChunkResult {
  /** 分块后的文本数组 */
  chunks: string[];
  /** 是否进行了分块 */
  wasChunked: boolean;
  /** 原始文本长度 */
  originalLength: number;
}

/**
 * 压缩数据接口
 */
export interface CompressedData {
  /** 压缩后的数据（Base64编码） */
  data: string;
  /** 原始大小 */
  originalSize: number;
  /** 压缩后大小 */
  compressedSize: number;
}

/**
 * 性能监控器类
 */
export class PerformanceMonitor {
  private config: Required<PerformanceConfig>;
  private monitorTimer: NodeJS.Timeout | null = null;
  private listeners: Array<(status: MemoryStatus) => void> = [];

  constructor(config: PerformanceConfig = {}) {
    this.config = {
      chunkThreshold: config.chunkThreshold ?? 10000,
      chunkSize: config.chunkSize ?? 8000,
      monitorInterval: config.monitorInterval ?? 30000,
      memoryWarningThreshold: config.memoryWarningThreshold ?? 512,
      memoryCriticalThreshold: config.memoryCriticalThreshold ?? 768,
    };
  }

  /**
   * 获取当前内存状态
   */
  public getMemoryStatus(): MemoryStatus {
    const memUsage = process.memoryUsage();
    const heapUsedMB = memUsage.heapUsed / (1024 * 1024);
    const heapTotalMB = memUsage.heapTotal / (1024 * 1024);
    const usageRate = (memUsage.heapUsed / memUsage.heapTotal) * 100;

    return {
      heapUsed: memUsage.heapUsed,
      heapTotal: memUsage.heapTotal,
      usageRate,
      isWarning: heapUsedMB >= this.config.memoryWarningThreshold,
      isCritical: heapUsedMB >= this.config.memoryCriticalThreshold,
    };
  }

  /**
   * 启动内存监控
   */
  public startMonitoring(): void {
    if (this.monitorTimer) {
      return;
    }

    this.monitorTimer = setInterval(() => {
      const status = this.getMemoryStatus();

      if (status.isCritical) {
        console.error(`[PERF] 内存严重警告: ${(status.heapUsed / (1024 * 1024)).toFixed(2)}MB / ${(status.heapTotal / (1024 * 1024)).toFixed(2)}MB`);
      } else if (status.isWarning) {
        console.warn(`[PERF] 内存警告: ${(status.heapUsed / (1024 * 1024)).toFixed(2)}MB / ${(status.heapTotal / (1024 * 1024)).toFixed(2)}MB`);
      }

      this.notifyListeners(status);
    }, this.config.monitorInterval);
  }

  /**
   * 停止内存监控
   */
  public stopMonitoring(): void {
    if (this.monitorTimer) {
      clearInterval(this.monitorTimer);
      this.monitorTimer = null;
    }
  }

  /**
   * 添加内存状态监听器
   */
  public addListener(listener: (status: MemoryStatus) => void): void {
    this.listeners.push(listener);
  }

  /**
   * 移除内存状态监听器
   */
  public removeListener(listener: (status: MemoryStatus) => void): void {
    const index = this.listeners.indexOf(listener);
    if (index > -1) {
      this.listeners.splice(index, 1);
    }
  }

  /**
   * 通知所有监听器
   */
  private notifyListeners(status: MemoryStatus): void {
    for (const listener of this.listeners) {
      try {
        listener(status);
      } catch (error) {
        console.error('[PERF] 监听器执行失败:', error);
      }
    }
  }

  /**
   * 强制执行垃圾回收（如果可用）
   */
  public forceGC(): void {
    if (global.gc) {
      console.info('[PERF] 强制执行垃圾回收');
      global.gc();
    }
  }

  /**
   * 获取内存使用报告
   */
  public getMemoryReport(): string {
    const status = this.getMemoryStatus();
    const external = process.memoryUsage().external;
    const rss = process.memoryUsage().rss;

    return [
      `堆内存使用: ${(status.heapUsed / (1024 * 1024)).toFixed(2)}MB / ${(status.heapTotal / (1024 * 1024)).toFixed(2)}MB (${status.usageRate.toFixed(1)}%)`,
      `外部内存: ${(external / (1024 * 1024)).toFixed(2)}MB`,
      `进程常驻内存: ${(rss / (1024 * 1024)).toFixed(2)}MB`,
      `内存状态: ${status.isCritical ? '严重' : status.isWarning ? '警告' : '正常'}`,
    ].join('\n');
  }
}

/**
 * 文本分块器类
 */
export class TextChunker {
  private chunkSize: number;
  private chunkThreshold: number;

  constructor(config: PerformanceConfig = {}) {
    this.chunkSize = config.chunkSize ?? 8000;
    this.chunkThreshold = config.chunkThreshold ?? 10000;
  }

  /**
   * 检查文本是否需要分块
   */
  public needsChunking(text: string): boolean {
    return text.length > this.chunkThreshold;
  }

  /**
   * 将长文本分块
   * @param text 输入文本
   * @returns 分块结果
   */
  public chunkText(text: string): ChunkResult {
    if (!this.needsChunking(text)) {
      return {
        chunks: [text],
        wasChunked: false,
        originalLength: text.length,
      };
    }

    const chunks: string[] = [];

    // 按段落分割
    const paragraphs = text.split(/\n\n+/);

    let currentChunk = '';

    for (const paragraph of paragraphs) {
      // 如果单个段落就超过 chunkSize，进一步拆分
      if (paragraph.length > this.chunkSize) {
        // 先保存当前块
        if (currentChunk.length > 0) {
          chunks.push(currentChunk.trim());
          currentChunk = '';
        }

        // 按句子拆分
        const sentences = paragraph.split(/(?<=[。！？；])/);
        for (const sentence of sentences) {
          if (sentence.length > this.chunkSize) {
            // 超长句子直接拆分
            for (let i = 0; i < sentence.length; i += this.chunkSize) {
              chunks.push(sentence.slice(i, i + this.chunkSize));
            }
          } else if (currentChunk.length + sentence.length > this.chunkSize) {
            chunks.push(currentChunk.trim());
            currentChunk = sentence;
          } else {
            currentChunk += sentence;
          }
        }
      } else if (currentChunk.length + paragraph.length + 2 > this.chunkSize) {
        // 当前块加上新段落会超出限制，保存当前块
        if (currentChunk.length > 0) {
          chunks.push(currentChunk.trim());
        }
        currentChunk = paragraph;
      } else {
        // 添加到当前块
        if (currentChunk.length > 0) {
          currentChunk += '\n\n';
        }
        currentChunk += paragraph;
      }
    }

    // 添加最后一块
    if (currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
    }

    return {
      chunks,
      wasChunked: true,
      originalLength: text.length,
    };
  }

  /**
   * 智能分块（保留句子完整性）
   */
  public smartChunk(text: string, maxChunks: number = 10): ChunkResult {
    if (!this.needsChunking(text) || text.length < this.chunkSize) {
      return {
        chunks: [text],
        wasChunked: false,
        originalLength: text.length,
      };
    }

    // 计算理想的块大小
    const idealChunkSize = Math.ceil(text.length / Math.min(maxChunks, Math.ceil(text.length / this.chunkSize)));

    const chunks: string[] = [];
    const sentences = text.split(/(?<=[。！？；\n])/);

    let currentChunk = '';

    for (const sentence of sentences) {
      if (sentence.length > idealChunkSize) {
        // 句子太长，先保存当前块
        if (currentChunk.length > 0) {
          chunks.push(currentChunk.trim());
          currentChunk = '';
        }

        // 按字符数进一步拆分，但尽量在标点处断开
        const parts = sentence.match(new RegExp(`.{1,${idealChunkSize}}[。！？；\\n]?|.{1,${idealChunkSize}}(?=[。！？；\\n])|.{1,${idealChunkSize}}`, 'g'));
        if (parts) {
          for (const part of parts) {
            if (part.length > 0) {
              chunks.push(part.trim());
            }
          }
        }
      } else if (currentChunk.length + sentence.length > idealChunkSize) {
        chunks.push(currentChunk.trim());
        currentChunk = sentence;
      } else {
        currentChunk += sentence;
      }
    }

    if (currentChunk.length > 0) {
      chunks.push(currentChunk.trim());
    }

    return {
      chunks,
      wasChunked: chunks.length > 1,
      originalLength: text.length,
    };
  }
}

/**
 * 压缩工具类
 */
export class CompressionUtils {
  /**
   * Gzip 压缩数据
   */
  public static async gzip(data: string): Promise<CompressedData> {
    const buffer = Buffer.from(data, 'utf8');
    const compressed = await gzipAsync(buffer);

    return {
      data: compressed.toString('base64'),
      originalSize: buffer.length,
      compressedSize: compressed.length,
    };
  }

  /**
   * Gzip 解压数据
   */
  public static async gunzip(compressedData: string): Promise<string> {
    const buffer = Buffer.from(compressedData, 'base64');
    const decompressed = await gunzipAsync(buffer);

    return decompressed.toString('utf8');
  }

  /**
   * 同步 Gzip 压缩（用于小数据）
   */
  public static gzipSync(data: string): CompressedData {
    const buffer = Buffer.from(data, 'utf8');
    const compressed = zlib.gzipSync(buffer);

    return {
      data: compressed.toString('base64'),
      originalSize: buffer.length,
      compressedSize: compressed.length,
    };
  }

  /**
   * 同步 Gzip 解压（用于小数据）
   */
  public static gunzipSync(compressedData: string): string {
    const buffer = Buffer.from(compressedData, 'base64');
    const decompressed = zlib.gunzipSync(buffer);

    return decompressed.toString('utf8');
  }

  /**
   * 计算压缩率
   */
  public static getCompressionRatio(compressedData: CompressedData): number {
    if (compressedData.originalSize === 0) {
      return 0;
    }
    return ((compressedData.originalSize - compressedData.compressedSize) / compressedData.originalSize) * 100;
  }
}

/**
 * 进程清理管理器
 */
export class ProcessCleanupManager {
  private cleanupHandlers: Array<() => void | Promise<void>> = [];
  private isShuttingDown: boolean = false;

  constructor() {
    // 注册进程事件
    process.on('SIGINT', this.handleShutdown.bind(this, 'SIGINT'));
    process.on('SIGTERM', this.handleShutdown.bind(this, 'SIGTERM'));
    process.on('exit', this.handleExit.bind(this));
    process.on('beforeExit', this.handleBeforeExit.bind(this));

    // 捕获未处理的Promise拒绝
    process.on('unhandledRejection', (reason, promise) => {
      console.error('[CLEANUP] 未处理的Promise拒绝:', reason);
    });

    // 捕获未捕获的异常
    process.on('uncaughtException', (error) => {
      console.error('[CLEANUP] 未捕获的异常:', error);
    });
  }

  /**
   * 注册清理处理器
   */
  public register(cleanupFn: () => void | Promise<void>): void {
    this.cleanupHandlers.push(cleanupFn);
  }

  /**
   * 处理关闭信号
   */
  private async handleShutdown(signal: string): Promise<void> {
    if (this.isShuttingDown) {
      return;
    }
    this.isShuttingDown = true;

    console.info(`[CLEANUP] 收到 ${signal} 信号，开始清理...`);

    try {
      await this.runCleanup();
    } catch (error) {
      console.error('[CLEANUP] 清理失败:', error);
    }

    // 允许默认行为
    process.exit(0);
  }

  /**
   * 处理进程退出
   */
  private handleExit(code: number): void {
    if (!this.isShuttingDown) {
      console.info(`[CLEANUP] 进程退出，代码: ${code}`);
    }
  }

  /**
   * 处理进程退出前
   */
  private async handleBeforeExit(code: number): Promise<void> {
    console.info(`[CLEANUP] 进程即将退出，代码: ${code}`);
    await this.runCleanup();
  }

  /**
   * 执行所有清理
   */
  private async runCleanup(): Promise<void> {
    console.info(`[CLEANUP] 执行 ${this.cleanupHandlers.length} 个清理处理器...`);

    for (let i = 0; i < this.cleanupHandlers.length; i++) {
      try {
        const handler = this.cleanupHandlers[i];
        const result = handler();

        if (result instanceof Promise) {
          await result;
        }

        console.info(`[CLEANUP] 处理器 ${i + 1}/${this.cleanupHandlers.length} 完成`);
      } catch (error) {
        console.error(`[CLEANUP] 处理器 ${i + 1} 失败:`, error);
      }
    }
  }

  /**
   * 获取是否正在关闭
   */
  public isClosing(): boolean {
    return this.isShuttingDown;
  }
}

// 全局单例
let performanceMonitorInstance: PerformanceMonitor | null = null;
let textChunkerInstance: TextChunker | null = null;
let cleanupManagerInstance: ProcessCleanupManager | null = null;

/**
 * 获取性能监控器单例
 */
export function getPerformanceMonitor(config?: PerformanceConfig): PerformanceMonitor {
  if (!performanceMonitorInstance) {
    performanceMonitorInstance = new PerformanceMonitor(config);
  }
  return performanceMonitorInstance;
}

/**
 * 获取文本分块器单例
 */
export function getTextChunker(config?: PerformanceConfig): TextChunker {
  if (!textChunkerInstance) {
    textChunkerInstance = new TextChunker(config);
  }
  return textChunkerInstance;
}

/**
 * 获取进程清理管理器单例
 */
export function getCleanupManager(): ProcessCleanupManager {
  if (!cleanupManagerInstance) {
    cleanupManagerInstance = new ProcessCleanupManager();
  }
  return cleanupManagerInstance;
}

/**
 * 重置所有单例（用于测试）
 */
export function resetPerformanceModules(): void {
  if (performanceMonitorInstance) {
    performanceMonitorInstance.stopMonitoring();
    performanceMonitorInstance = null;
  }
  textChunkerInstance = null;
  cleanupManagerInstance = null;
}