/**
 * 监控统计收集器
 * 收集请求计数、响应时间、错误率等指标
 */

import { SessionStats } from '../session/types';
import { CacheStats } from '../cache/types';

export interface RequestMetrics {
  totalRequests: number;
  errorCount: number;
  errorRate: number;
  averageResponseTime: number;
  maxResponseTime: number;
  minResponseTime: number;
  requestsPerMinute: number;
}

export interface MonitoringStats {
  requests: RequestMetrics;
  sessions: SessionStats;
  cache: CacheStats & { memoryOnly: boolean };
  uptime: number;
  timestamp: number;
}

/**
 * 响应时间记录条目
 */
interface ResponseTimeEntry {
  duration: number;
  timestamp: number;
  isError: boolean;
}

/**
 * 监控统计收集器类
 */
export class MonitoringCollector {
  private static instance: MonitoringCollector | null = null;
  private requestMetrics: ResponseTimeEntry[] = [];
  private startTime: number;
  private readonly maxMetricsSize: number = 1000;
  private readonly metricsWindowMs: number = 60 * 1000; // 1分钟窗口

  private constructor() {
    this.startTime = Date.now();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(): MonitoringCollector {
    if (!MonitoringCollector.instance) {
      MonitoringCollector.instance = new MonitoringCollector();
    }
    return MonitoringCollector.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    MonitoringCollector.instance = null;
  }

  /**
   * 记录响应时间
   */
  public recordResponse(duration: number, isError: boolean = false): void {
    const entry: ResponseTimeEntry = {
      duration,
      timestamp: Date.now(),
      isError,
    };

    this.requestMetrics.push(entry);

    // 保持数组大小在限制内
    if (this.requestMetrics.length > this.maxMetricsSize) {
      this.requestMetrics.shift();
    }
  }

  /**
   * 获取请求指标
   */
  public getRequestMetrics(): RequestMetrics {
    const now = Date.now();
    const windowStart = now - this.metricsWindowMs;

    // 清理过期的指标
    this.requestMetrics = this.requestMetrics.filter(e => e.timestamp > windowStart);

    const totalRequests = this.requestMetrics.length;
    const errorCount = this.requestMetrics.filter(e => e.isError).length;
    const errorRate = totalRequests > 0 ? errorCount / totalRequests : 0;

    const durations = this.requestMetrics.map(e => e.duration);
    const averageResponseTime = durations.length > 0
      ? durations.reduce((a, b) => a + b, 0) / durations.length
      : 0;
    const maxResponseTime = durations.length > 0 ? Math.max(...durations) : 0;
    const minResponseTime = durations.length > 0 ? Math.min(...durations) : 0;

    // 计算每分钟请求数
    const requestsInWindow = this.requestMetrics.filter(e => e.timestamp > windowStart).length;
    const requestsPerMinute = requestsInWindow;

    return {
      totalRequests,
      errorCount,
      errorRate,
      averageResponseTime,
      maxResponseTime,
      minResponseTime,
      requestsPerMinute,
    };
  }

  /**
   * 获取监控统计
   */
  public getStats(
    sessionStats: SessionStats,
    cacheStats: CacheStats & { memoryOnly: boolean }
  ): MonitoringStats {
    return {
      requests: this.getRequestMetrics(),
      sessions: sessionStats,
      cache: cacheStats,
      uptime: Date.now() - this.startTime,
      timestamp: Date.now(),
    };
  }

  /**
   * 获取运行时间（秒）
   */
  public getUptime(): number {
    return Math.floor((Date.now() - this.startTime) / 1000);
  }

  /**
   * 格式化运行时间
   */
  public formatUptime(): string {
    const seconds = this.getUptime();
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    const parts: string[] = [];
    if (days > 0) parts.push(`${days}天`);
    if (hours > 0) parts.push(`${hours}小时`);
    if (minutes > 0) parts.push(`${minutes}分钟`);
    if (secs > 0 || parts.length === 0) parts.push(`${secs}秒`);

    return parts.join('');
  }
}

/**
 * 获取监控收集器实例
 */
export function getMonitoringCollector(): MonitoringCollector {
  return MonitoringCollector.getInstance();
}

/**
 * 重置监控收集器实例
 */
export function resetMonitoringCollector(): void {
  MonitoringCollector.resetInstance();
}
