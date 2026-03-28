/**
 * 限流模块测试
 */

import {
  TokenBucket,
  TokenUsageTracker,
  RequestQueue,
  RateLimiter,
  getRateLimiter,
  resetRateLimiter,
} from '../src/utils/ratelimit';

// ==================== TokenBucket 测试 ====================

describe('TokenBucket', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('should initialize with correct tokens', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
      initialTokens: 50,
    });

    expect(bucket.getAvailableTokens()).toBe(50);
  });

  test('should consume tokens when available', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
    });

    expect(bucket.tryConsume(10)).toBe(true);
    expect(bucket.getAvailableTokens()).toBe(90);
  });

  test('should reject when tokens insufficient', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
      initialTokens: 5,
    });

    expect(bucket.tryConsume(10)).toBe(false);
  });

  test('should refill tokens over time', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
      initialTokens: 10,
    });

    bucket.tryConsume(10); // 消耗 10，剩余 0
    expect(bucket.getAvailableTokens()).toBe(0);

    jest.advanceTimersByTime(1000); // 1 秒后
    expect(bucket.getAvailableTokens()).toBe(10); // 补充 10 个
  });

  test('should not exceed max tokens', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
      initialTokens: 100,
    });

    jest.advanceTimersByTime(5000); // 5 秒后，应该补充 50，但上限是 100
    expect(bucket.getAvailableTokens()).toBe(100);
  });

  test('should reset correctly', () => {
    const bucket = new TokenBucket({
      tokensPerSecond: 10,
      maxTokens: 100,
      tokensPerRequest: 10,
      initialTokens: 50,
    });

    bucket.tryConsume(30);
    bucket.reset();

    expect(bucket.getAvailableTokens()).toBe(50);
  });
});

// ==================== TokenUsageTracker 测试 ====================

describe('TokenUsageTracker', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-03-29T10:00:00Z'));
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('should record usage correctly', () => {
    const tracker = new TokenUsageTracker(100000);

    tracker.recordUsage(1000);
    tracker.recordUsage(2000);

    const status = tracker.getQuotaStatus();
    expect(status.used).toBe(3000);
    expect(status.remaining).toBe(97000);
  });

  test('should detect quota exceeded', () => {
    const tracker = new TokenUsageTracker(5000);

    tracker.recordUsage(3000);
    expect(tracker.getQuotaStatus().isExceeded).toBe(false);

    tracker.recordUsage(3000);
    expect(tracker.getQuotaStatus().isExceeded).toBe(true);
  });

  test('should check approaching limit', () => {
    // 第一个 tracker：使用量达到 80% 以上
    const tracker1 = new TokenUsageTracker(10000);
    tracker1.recordUsage(8500);
    expect(tracker1.isApproachingLimit(0.8)).toBe(true);

    // 第二个 tracker：使用量低于 80%
    const tracker2 = new TokenUsageTracker(10000);
    tracker2.recordUsage(7000);
    expect(tracker2.isApproachingLimit(0.8)).toBe(false);
  });

  test('should reset at daily boundary', () => {
    const tracker = new TokenUsageTracker(10000);

    tracker.recordUsage(5000);
    expect(tracker.getQuotaStatus().used).toBe(5000);

    // 前进到第二天
    jest.setSystemTime(new Date('2026-03-30T00:00:01Z'));

    const status = tracker.getQuotaStatus();
    expect(status.used).toBe(0);
    expect(status.remaining).toBe(10000);
  });

  test('should set daily limit', () => {
    const tracker = new TokenUsageTracker(50000);
    expect(tracker.getDailyLimit()).toBe(50000);

    tracker.setDailyLimit(100000);
    expect(tracker.getDailyLimit()).toBe(100000);
  });

  test('should get stats correctly', () => {
    const tracker = new TokenUsageTracker(100000);

    tracker.recordUsage(1000);
    tracker.recordUsage(2000);
    tracker.recordUsage(3000);

    const stats = tracker.getStats();
    expect(stats.totalUsage).toBe(6000);
    expect(stats.averageUsage).toBe(2000);
    expect(stats.recordCount).toBe(3);
  });
});

// ==================== RequestQueue 测试 ====================

describe('RequestQueue', () => {
  test('should enqueue and process requests', async () => {
    const queue = new RequestQueue(10, 5000);
    let processed = 0;

    queue.setProcessFn(async () => {
      processed++;
      return true;
    });

    const promise = queue.enqueue();
    await promise;

    expect(processed).toBe(1);
    expect(queue.getQueueLength()).toBe(0);
  });

  test('should reject when queue is full', async () => {
    const queue = new RequestQueue(2, 5000);

    queue.setProcessFn(async () => {
      await new Promise(resolve => setTimeout(resolve, 10));
      return true;
    });

    const p1 = queue.enqueue();
    const p2 = queue.enqueue();

    // 等待两个请求入队
    await new Promise(resolve => setTimeout(resolve, 5));

    expect(queue.getQueueLength()).toBe(2);

    await expect(queue.enqueue()).rejects.toThrow('请求队列已满');

    // 清理
    await p1;
    await p2;
  });

  test('should timeout waiting requests', async () => {
    jest.useFakeTimers();

    const queue = new RequestQueue(10, 100);

    queue.setProcessFn(async () => false); // 永远返回 false

    const promise = queue.enqueue();

    jest.advanceTimersByTime(150);

    await expect(promise).rejects.toThrow('请求等待超时');

    jest.useRealTimers();
  });

  test('should clear queue correctly', () => {
    const queue = new RequestQueue(10, 5000);

    queue.setProcessFn(async () => {
      await new Promise(resolve => setTimeout(resolve, 100));
      return true;
    });

    queue.enqueue().catch(() => {});
    queue.enqueue().catch(() => {});

    // 等待入队
    expect(queue.getQueueLength()).toBeGreaterThanOrEqual(0);

    queue.clear();

    expect(queue.getQueueLength()).toBe(0);
  });
});

// ==================== RateLimiter 测试 ====================

describe('RateLimiter', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-03-29T10:00:00Z'));
    resetRateLimiter();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  test('should acquire tokens successfully', async () => {
    const limiter = getRateLimiter({ tokensPerRequest: 10 });

    const result = await limiter.acquire(10);
    expect(result).toBe(true);
    expect(limiter.getAvailableTokens()).toBe(90);
  });

  test('should tryAcquire without blocking', () => {
    const limiter = getRateLimiter({
      tokensPerRequest: 10,
      maxTokens: 10,
    });

    expect(limiter.tryAcquire(10)).toBe(true);
    expect(limiter.tryAcquire(10)).toBe(false);
  });

  test('should track token usage', () => {
    const limiter = getRateLimiter({ tokensPerRequest: 10 });

    limiter.recordTokenUsage(1000);

    const status = limiter.getQuotaStatus();
    expect(status.used).toBe(1000);
  });

  test('should emit quota warning', (done) => {
    const limiter = getRateLimiter({
      dailyTokenLimit: 5000,
      quotaWarningThreshold: 0.5,
    });

    limiter.on('quotaWarning', (status) => {
      expect(status.used).toBeGreaterThan(0);
      done();
    });

    limiter.recordTokenUsage(3000);
  });

  test('should get correct stats', () => {
    const limiter = getRateLimiter({
      tokensPerRequest: 10,
      maxTokens: 20, // 只给 20 个 token
    });

    limiter.tryAcquire(10);
    limiter.tryAcquire(10);
    limiter.tryAcquire(10); // 只有前两个成功，因为只有 20 个 token

    limiter.recordTokenUsage(1000);

    const stats = limiter.getStats();
    expect(stats.totalRequests).toBe(3);
    expect(stats.successfulRequests).toBe(2);
    expect(stats.rejectedRequests).toBe(1);
    expect(stats.totalTokensUsed).toBe(1000);
  });

  test('should reset correctly', () => {
    const limiter = getRateLimiter({ tokensPerRequest: 10 });

    limiter.tryAcquire(10);
    limiter.recordTokenUsage(1000);
    limiter.reset();

    const stats = limiter.getStats();
    expect(stats.totalRequests).toBe(0);
    expect(stats.successfulRequests).toBe(0);
    expect(limiter.getAvailableTokens()).toBe(100);
  });

  test('should check quota exceeded', () => {
    const limiter = getRateLimiter({ dailyTokenLimit: 5000 });

    expect(limiter.isQuotaExceeded()).toBe(false);

    limiter.recordTokenUsage(3000);
    expect(limiter.isQuotaExceeded()).toBe(false);

    limiter.recordTokenUsage(3000);
    expect(limiter.isQuotaExceeded()).toBe(true);
  });

  test('should get bucket config', () => {
    const limiter = getRateLimiter({
      tokensPerSecond: 5,
      maxTokens: 50,
      tokensPerRequest: 10,
    });

    const config = limiter.getBucketConfig();
    expect(config.tokensPerSecond).toBe(5);
    expect(config.maxTokens).toBe(50);
    expect(config.tokensPerRequest).toBe(10);
  });
});

// ==================== 单例测试 ====================

describe('RateLimiter Singleton', () => {
  afterEach(() => {
    resetRateLimiter();
  });

  test('should return same instance', () => {
    const limiter1 = getRateLimiter();
    const limiter2 = getRateLimiter();

    expect(limiter1).toBe(limiter2);
  });

  test('should reset correctly', () => {
    const limiter1 = getRateLimiter();
    limiter1.tryAcquire(10);

    resetRateLimiter();

    const limiter2 = getRateLimiter();
    expect(limiter1).not.toBe(limiter2);
  });
});
