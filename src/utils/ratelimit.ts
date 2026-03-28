/**
 * API 限流与配额管理模块
 * 实现 TokenBucket 算法、请求限流、Token 使用追踪、配额警告
 */

import { EventEmitter } from 'events';

// ==================== 类型定义 ====================

export interface RateLimitConfig {
  /** 每秒填充的 Token 数量 */
  tokensPerSecond: number;
  /** 桶的最大容量 */
  maxTokens: number;
  /** 初始 Token 数量 */
  initialTokens?: number;
  /** 每次请求消耗的 Token 数量 */
  tokensPerRequest: number;
}

export interface TokenUsageRecord {
  timestamp: number;
  tokens: number;
  requestId?: string;
}

export interface QuotaStatus {
  used: number;
  limit: number;
  remaining: number;
  resetAt: number;
  isExceeded: boolean;
}

export interface RateLimitStats {
  totalRequests: number;
  successfulRequests: number;
  rejectedRequests: number;
  totalTokensUsed: number;
  currentTokenUsage: number;
  quotaLimit: number;
  quotaRemaining: number;
  averageTokensPerRequest: number;
  requestsInQueue: number;
}

export interface QueuedRequest {
  id: string;
  resolve: (value: boolean) => void;
  reject: (error: Error) => void;
  timeout: NodeJS.Timeout;
}

// ==================== TokenBucket 实现 ====================

export class TokenBucket {
  private tokens: number;
  private lastRefillTime: number;
  private config: Required<RateLimitConfig>;

  constructor(config: RateLimitConfig) {
    this.config = {
      tokensPerSecond: config.tokensPerSecond,
      maxTokens: config.maxTokens,
      initialTokens: config.initialTokens ?? config.maxTokens,
      tokensPerRequest: config.tokensPerRequest,
    };
    this.tokens = this.config.initialTokens;
    this.lastRefillTime = Date.now();
  }

  /**
   * 尝试消耗 Token
   */
  tryConsume(tokens: number = this.config.tokensPerRequest): boolean {
    this.refill();

    if (this.tokens >= tokens) {
      this.tokens -= tokens;
      return true;
    }

    return false;
  }

  /**
   * 补充 Token（基于时间流逝）
   */
  private refill(): void {
    const now = Date.now();
    const elapsed = (now - this.lastRefillTime) / 1000;
    const tokensToAdd = elapsed * this.config.tokensPerSecond;

    this.tokens = Math.min(
      this.config.maxTokens,
      this.tokens + tokensToAdd
    );
    this.lastRefillTime = now;
  }

  /**
   * 获取当前可用 Token 数量
   */
  getAvailableTokens(): number {
    this.refill();
    return this.tokens;
  }

  /**
   * 获取桶的配置信息
   */
  getConfig(): Readonly<Required<RateLimitConfig>> {
    return { ...this.config };
  }

  /**
   * 重置桶的状态
   */
  reset(): void {
    this.tokens = this.config.initialTokens;
    this.lastRefillTime = Date.now();
  }

  /**
   * 手动设置 Token 数量（用于测试）
   */
  setTokens(tokens: number): void {
    this.tokens = tokens;
  }
}

// ==================== Token 使用追踪器 ====================

export class TokenUsageTracker {
  private usageRecords: TokenUsageRecord[] = [];
  private dailyLimit: number;
  private windowSizeMs: number;
  private dailyResetTime: number;

  constructor(dailyLimit: number = 100000, windowSizeMs: number = 24 * 60 * 60 * 1000) {
    this.dailyLimit = dailyLimit;
    this.windowSizeMs = windowSizeMs;
    this.dailyResetTime = this.getNextResetTime();
  }

  /**
   * 获取下次的每日重置时间
   */
  private getNextResetTime(): number {
    const now = Date.now();
    const tomorrow = new Date(now);
    tomorrow.setHours(0, 0, 0, 0);
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.getTime();
  }

  /**
   * 记录 Token 使用
   */
  recordUsage(tokens: number, requestId?: string): void {
    // 检查是否需要重置
    if (Date.now() >= this.dailyResetTime) {
      this.reset();
    }

    this.usageRecords.push({
      timestamp: Date.now(),
      tokens,
      requestId,
    });
  }

  /**
   * 获取当前配额状态
   */
  getQuotaStatus(): QuotaStatus {
    // 检查是否需要重置
    if (Date.now() >= this.dailyResetTime) {
      this.reset();
    }

    const used = this.getTotalUsageInWindow();
    const remaining = Math.max(0, this.dailyLimit - used);

    return {
      used,
      limit: this.dailyLimit,
      remaining,
      resetAt: this.dailyResetTime,
      isExceeded: used >= this.dailyLimit,
    };
  }

  /**
   * 获取时间窗口内的总使用量
   */
  private getTotalUsageInWindow(): number {
    const now = Date.now();
    const windowStart = now - this.windowSizeMs;

    return this.usageRecords
      .filter(record => record.timestamp >= windowStart)
      .reduce((sum, record) => sum + record.tokens, 0);
  }

  /**
   * 获取配额限制
   */
  getDailyLimit(): number {
    return this.dailyLimit;
  }

  /**
   * 设置配额限制
   */
  setDailyLimit(limit: number): void {
    this.dailyLimit = limit;
  }

  /**
   * 检查配额是否即将用尽（达到阈值）
   */
  isApproachingLimit(threshold: number = 0.8): boolean {
    const status = this.getQuotaStatus();
    return status.used / status.limit >= threshold;
  }

  /**
   * 获取使用统计
   */
  getStats(): {
    totalUsage: number;
    averageUsage: number;
    recordCount: number;
  } {
    const totalUsage = this.getTotalUsageInWindow();
    return {
      totalUsage,
      averageUsage: this.usageRecords.length > 0
        ? totalUsage / this.usageRecords.length
        : 0,
      recordCount: this.usageRecords.length,
    };
  }

  /**
   * 重置追踪器
   */
  reset(): void {
    this.usageRecords = [];
    this.dailyResetTime = this.getNextResetTime();
  }

  /**
   * 清理旧记录
   */
  cleanup(): void {
    const now = Date.now();
    const windowStart = now - this.windowSizeMs;
    this.usageRecords = this.usageRecords.filter(
      record => record.timestamp >= windowStart
    );
  }
}

// ==================== 请求队列管理器 ====================

export class RequestQueue extends EventEmitter {
  private queue: QueuedRequest[] = [];
  private isProcessing: boolean = false;
  private maxQueueSize: number;
  private maxWaitTimeMs: number;
  private processFn: (() => Promise<boolean>) | null = null;

  constructor(maxQueueSize: number = 100, maxWaitTimeMs: number = 30000) {
    super();
    this.maxQueueSize = maxQueueSize;
    this.maxWaitTimeMs = maxWaitTimeMs;
  }

  /**
   * 设置处理函数
   */
  setProcessFn(fn: () => Promise<boolean>): void {
    this.processFn = fn;
  }

  /**
   * 将请求加入队列
   */
  async enqueue(): Promise<boolean> {
    if (this.queue.length >= this.maxQueueSize) {
      throw new Error('请求队列已满');
    }

    return new Promise<boolean>((resolve, reject) => {
      const timeout = setTimeout(() => {
        this.removeFromQueue(id);
        reject(new Error('请求等待超时'));
      }, this.maxWaitTimeMs);

      const id = `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const request: QueuedRequest = { id, resolve, reject, timeout };

      this.queue.push(request);
      this.emit('enqueue', id, this.queue.length);

      if (!this.isProcessing) {
        this.processQueue();
      }
    });
  }

  /**
   * 从队列中移除请求
   */
  private removeFromQueue(id: string): void {
    const index = this.queue.findIndex(req => req.id === id);
    if (index !== -1) {
      const request = this.queue[index];
      clearTimeout(request.timeout);
      this.queue.splice(index, 1);
      this.emit('dequeue', id, this.queue.length);
    }
  }

  /**
   * 处理队列
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.queue.length === 0) {
      return;
    }

    this.isProcessing = true;

    while (this.queue.length > 0) {
      const request = this.queue[0];

      try {
        if (this.processFn) {
          const canProcess = await this.processFn();
          if (canProcess) {
            clearTimeout(request.timeout);
            this.queue.shift();
            request.resolve(true);
            this.emit('processed', request.id);
          } else {
            // 如果无法处理，等待一下再试
            await this.delay(100);
          }
        } else {
          clearTimeout(request.timeout);
          this.queue.shift();
          request.resolve(true);
          this.emit('processed', request.id);
        }
      } catch (error) {
        clearTimeout(request.timeout);
        this.queue.shift();
        request.reject(error as Error);
        this.emit('error', request.id, error);
      }
    }

    this.isProcessing = false;
  }

  /**
   * 获取队列长度
   */
  getQueueLength(): number {
    return this.queue.length;
  }

  /**
   * 清空队列
   */
  clear(): void {
    for (const request of this.queue) {
      clearTimeout(request.timeout);
      request.reject(new Error('队列已清空'));
    }
    this.queue = [];
    this.emit('clear');
  }

  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ==================== 限流管理器 ====================

export interface RateLimiterOptions {
  /** 每秒填充的 Token 数量 */
  tokensPerSecond?: number;
  /** 桶的最大容量 */
  maxTokens?: number;
  /** 每次请求消耗的 Token 数量 */
  tokensPerRequest?: number;
  /** 每日 Token 配额限制 */
  dailyTokenLimit?: number;
  /** 最大队列大小 */
  maxQueueSize?: number;
  /** 最大等待时间（毫秒） */
  maxWaitTimeMs?: number;
  /** 配额警告阈值 (0-1) */
  quotaWarningThreshold?: number;
}

export class RateLimiter extends EventEmitter {
  private tokenBucket: TokenBucket;
  private tokenTracker: TokenUsageTracker;
  private requestQueue: RequestQueue;
  private stats: RateLimitStats;
  private quotaWarningThreshold: number;
  private lastWarningTime: number = 0;
  private warningCooldownMs: number = 60000; // 警告冷却时间 1 分钟

  constructor(options: RateLimiterOptions = {}) {
    super();

    const tokensPerSecond = options.tokensPerSecond ?? 10;
    const maxTokens = options.maxTokens ?? 100;
    const tokensPerRequest = options.tokensPerRequest ?? 10;
    const dailyTokenLimit = options.dailyTokenLimit ?? 100000;

    this.tokenBucket = new TokenBucket({
      tokensPerSecond,
      maxTokens,
      tokensPerRequest,
    });

    this.tokenTracker = new TokenUsageTracker(dailyTokenLimit);
    this.requestQueue = new RequestQueue(
      options.maxQueueSize ?? 100,
      options.maxWaitTimeMs ?? 30000
    );
    this.quotaWarningThreshold = options.quotaWarningThreshold ?? 0.8;

    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      rejectedRequests: 0,
      totalTokensUsed: 0,
      currentTokenUsage: 0,
      quotaLimit: dailyTokenLimit,
      quotaRemaining: dailyTokenLimit,
      averageTokensPerRequest: 0,
      requestsInQueue: 0,
    };

    // 设置队列处理函数
    this.requestQueue.setProcessFn(async () => {
      return this.tokenBucket.tryConsume();
    });

    // 监听队列事件
    this.requestQueue.on('enqueue', (_id, length) => {
      this.stats.requestsInQueue = length;
    });

    this.requestQueue.on('dequeue', (_id, length) => {
      this.stats.requestsInQueue = length;
    });
  }

  /**
   * 尝试获取限流令牌（非阻塞）
   */
  tryAcquire(tokens: number = 10): boolean {
    this.stats.totalRequests++;
    const canConsume = this.tokenBucket.tryConsume(tokens);

    if (canConsume) {
      this.stats.successfulRequests++;
      return true;
    }

    this.stats.rejectedRequests++;
    return false;
  }

  /**
   * 获取令牌（阻塞式，等待可用）
   */
  async acquire(tokens: number = 10): Promise<boolean> {
    this.stats.totalRequests++;

    // 如果桶中有足够的令牌，直接返回
    if (this.tokenBucket.tryConsume(tokens)) {
      this.stats.successfulRequests++;
      return true;
    }

    // 否则加入队列等待
    try {
      await this.requestQueue.enqueue();
      this.stats.successfulRequests++;
      return true;
    } catch {
      this.stats.rejectedRequests++;
      return false;
    }
  }

  /**
   * 记录 Token 使用量
   */
  recordTokenUsage(tokens: number, requestId?: string): void {
    this.tokenTracker.recordUsage(tokens, requestId);
    this.stats.totalTokensUsed += tokens;
    this.stats.currentTokenUsage += tokens;

    // 更新平均使用量
    if (this.stats.successfulRequests > 0) {
      this.stats.averageTokensPerRequest =
        this.stats.totalTokensUsed / this.stats.successfulRequests;
    }

    // 检查是否需要发出配额警告
    this.checkQuotaWarning();
  }

  /**
   * 检查配额警告
   */
  private checkQuotaWarning(): void {
    if (this.tokenTracker.isApproachingLimit(this.quotaWarningThreshold)) {
      const now = Date.now();
      // 避免频繁发出警告
      if (now - this.lastWarningTime >= this.warningCooldownMs) {
        const status = this.tokenTracker.getQuotaStatus();
        this.emit('quotaWarning', status);
        this.lastWarningTime = now;
      }
    }
  }

  /**
   * 获取配额状态
   */
  getQuotaStatus(): QuotaStatus {
    return this.tokenTracker.getQuotaStatus();
  }

  /**
   * 检查配额是否超出
   */
  isQuotaExceeded(): boolean {
    return this.tokenTracker.getQuotaStatus().isExceeded;
  }

  /**
   * 获取限流统计
   */
  getStats(): RateLimitStats {
    const quotaStatus = this.tokenTracker.getQuotaStatus();
    return {
      ...this.stats,
      currentTokenUsage: quotaStatus.used,
      quotaLimit: quotaStatus.limit,
      quotaRemaining: quotaStatus.remaining,
      requestsInQueue: this.requestQueue.getQueueLength(),
    };
  }

  /**
   * 重置统计
   */
  resetStats(): void {
    this.stats = {
      totalRequests: 0,
      successfulRequests: 0,
      rejectedRequests: 0,
      totalTokensUsed: 0,
      currentTokenUsage: 0,
      quotaLimit: this.tokenTracker.getDailyLimit(),
      quotaRemaining: this.tokenTracker.getDailyLimit(),
      averageTokensPerRequest: 0,
      requestsInQueue: 0,
    };
  }

  /**
   * 重置所有状态
   */
  reset(): void {
    this.tokenBucket.reset();
    this.tokenTracker.reset();
    this.requestQueue.clear();
    this.resetStats();
  }

  /**
   * 获取当前可用令牌数
   */
  getAvailableTokens(): number {
    return this.tokenBucket.getAvailableTokens();
  }

  /**
   * 获取 TokenBucket 配置
   */
  getBucketConfig(): Readonly<Required<RateLimitConfig>> {
    return this.tokenBucket.getConfig();
  }
}

// ==================== 单例管理 ====================

let rateLimiterInstance: RateLimiter | null = null;

export function getRateLimiter(options?: RateLimiterOptions): RateLimiter {
  if (!rateLimiterInstance) {
    rateLimiterInstance = new RateLimiter(options);
  }
  return rateLimiterInstance;
}

export function resetRateLimiter(): void {
  if (rateLimiterInstance) {
    rateLimiterInstance.reset();
  }
  rateLimiterInstance = null;
}

// ==================== Express 中间件 ====================

import { Request, Response, NextFunction } from 'express';

export interface RateLimitMiddlewareOptions {
  /** 每个请求消耗的令牌数 */
  tokensPerRequest?: number;
  /** 是否在超限返回 429 而不是排队 */
  strict?: boolean;
}

export function createRateLimitMiddleware(
  options: RateLimitMiddlewareOptions = {}
): (req: Request, res: Response, next: NextFunction) => void {
  const { tokensPerRequest = 10, strict = false } = options;
  const limiter = getRateLimiter();

  return (req: Request, res: Response, next: NextFunction) => {
    if (limiter.isQuotaExceeded()) {
      const status = limiter.getQuotaStatus();
      res.status(429).json({
        error: '配额已超出',
        quotaStatus: status,
        retryAfter: Math.ceil((status.resetAt - Date.now()) / 1000),
      });
      return;
    }

    if (strict) {
      // 严格模式：直接拒绝，不排队
      if (!limiter.tryAcquire(tokensPerRequest)) {
        res.status(429).json({
          error: '请求过于频繁，请稍后重试',
          availableTokens: limiter.getAvailableTokens(),
        });
        return;
      }
    } else {
      // 非严格模式：异步获取令牌
      limiter.acquire(tokensPerRequest).then(acquired => {
        if (!acquired) {
          res.status(429).json({
            error: '请求队列已满，请稍后重试',
          });
          return;
        }
        next();
      }).catch(() => {
        res.status(429).json({
          error: '请求处理失败，请稍后重试',
        });
      });
      return;
    }

    next();
  };
}
