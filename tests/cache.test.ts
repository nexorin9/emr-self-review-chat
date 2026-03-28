/**
 * LLM响应缓存模块测试
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  MemoryCache,
  FileCache,
  CacheManager,
  getCacheManager,
  resetCacheManager,
  generateTextHash,
  generateCacheKey,
} from '../src/cache/manager';
import { CacheConfig } from '../src/cache/types';

// 测试数据
const mockAnalysisResult = {
  consistency: { score: 85, issues: [], summary: '一致性良好' },
  completeness: { score: 90, issues: [], summary: '完整性良好' },
  temporalLogic: { score: 88, issues: [], summary: '时间逻辑良好' },
  contradiction: { score: 95, issues: [], summary: '无矛盾' },
  overallScore: 89,
  level: '良好',
  issues: [],
  suggestions: ['病历质量良好'],
};

describe('generateTextHash', () => {
  it('应该生成一致的哈希值', () => {
    const text = '测试病历文本内容';
    const hash1 = generateTextHash(text);
    const hash2 = generateTextHash(text);
    expect(hash1).toBe(hash2);
  });

  it('不同文本应该生成不同的哈希值', () => {
    const hash1 = generateTextHash('文本1');
    const hash2 = generateTextHash('文本2');
    expect(hash1).not.toBe(hash2);
  });

  it('哈希值应该是64位的十六进制字符串（SHA-256）', () => {
    const hash = generateTextHash('测试');
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('generateCacheKey', () => {
  it('应该生成包含文本哈希的基础键', () => {
    const key = generateCacheKey('测试文本');
    expect(key).toContain(generateTextHash('测试文本'));
  });

  it('应该包含维度信息（如果提供）', () => {
    const key = generateCacheKey('测试文本', { dimensions: ['consistency', 'completeness'] });
    expect(key).toContain('dims:completeness,consistency');
  });

  it('应该包含模型信息（如果提供）', () => {
    const key = generateCacheKey('测试文本', { model: 'gpt-4' });
    expect(key).toContain('model:gpt-4');
  });

  it('应该包含温度信息（如果提供）', () => {
    const key = generateCacheKey('测试文本', { temperature: 0.7 });
    expect(key).toContain('temp:0.7');
  });

  it('相同参数应该生成相同的键', () => {
    const key1 = generateCacheKey('测试', { dimensions: ['consistency'], model: 'gpt-4' });
    const key2 = generateCacheKey('测试', { dimensions: ['consistency'], model: 'gpt-4' });
    expect(key1).toBe(key2);
  });
});

describe('MemoryCache', () => {
  let cache: MemoryCache<typeof mockAnalysisResult>;

  beforeEach(() => {
    cache = new MemoryCache<typeof mockAnalysisResult>({
      maxEntries: 100,
      maxMemory: 10 * 1024 * 1024, // 10MB
      defaultTTL: 60 * 1000, // 1分钟
    });
  });

  describe('基本操作', () => {
    it('应该正确设置和获取缓存', () => {
      const key = 'test-key-1';
      cache.set(key, mockAnalysisResult);
      const result = cache.get(key);
      expect(result).toEqual(mockAnalysisResult);
    });

    it('应该返回null对于不存在的键', () => {
      const result = cache.get('non-existent-key');
      expect(result).toBeNull();
    });

    it('应该正确删除缓存', () => {
      const key = 'test-key-delete';
      cache.set(key, mockAnalysisResult);
      expect(cache.delete(key)).toBe(true);
      expect(cache.get(key)).toBeNull();
    });

    it('应该正确检查缓存是否存在', () => {
      const key = 'test-key-exists';
      expect(cache.has(key)).toBe(false);
      cache.set(key, mockAnalysisResult);
      expect(cache.has(key)).toBe(true);
    });

    it('应该正确清空缓存', () => {
      cache.set('key1', mockAnalysisResult);
      cache.set('key2', mockAnalysisResult);
      cache.clear();
      expect(cache.get('key1')).toBeNull();
      expect(cache.get('key2')).toBeNull();
    });
  });

  describe('过期机制', () => {
    it('应该正确处理TTL过期', async () => {
      const key = 'test-key-ttl';
      cache.set(key, mockAnalysisResult, { ttl: 100 }); // 100ms TTL

      // 立即获取应该成功
      expect(cache.get(key)).toEqual(mockAnalysisResult);

      // 等待过期
      await new Promise(resolve => setTimeout(resolve, 150));

      // 过期后应该返回null
      expect(cache.get(key)).toBeNull();
    });

    it('TTL为0应该永不过期', () => {
      const key = 'test-key-never-expire';
      cache.set(key, mockAnalysisResult, { ttl: 0 });
      expect(cache.get(key)).toEqual(mockAnalysisResult);
    });
  });

  describe('LRU淘汰', () => {
    it('应该淘汰最久未使用的条目', () => {
      // 使用独立的缓存实例，避免与其他测试干扰
      const testCache = new MemoryCache<typeof mockAnalysisResult>({
        maxEntries: 3,
        maxMemory: 100 * 1024 * 1024, // 100MB，足够大避免内存触发
        defaultTTL: 0,
      });

      testCache.set('key1', { ...mockAnalysisResult, overallScore: 1 });
      testCache.set('key2', { ...mockAnalysisResult, overallScore: 2 });
      testCache.set('key3', { ...mockAnalysisResult, overallScore: 3 });

      // 手动设置lastAccessedAt以确保时间顺序清晰
      // key1最新被访问，key2最旧
      // 使用足够大的时间差确保跨毫秒
      const baseTime = Date.now() - 1000; // 1秒前
      (testCache as any).cache.get('key1').lastAccessedAt = baseTime + 2; // 较新
      (testCache as any).cache.get('key2').lastAccessedAt = baseTime; // 最旧
      (testCache as any).cache.get('key3').lastAccessedAt = baseTime + 1; // 中间

      // 使用has()验证存在（不更新lastAccessedAt）
      expect(testCache.has('key1')).toBe(true);
      expect(testCache.has('key2')).toBe(true);
      expect(testCache.has('key3')).toBe(true);

      // 添加新条目应该淘汰key2（最久未使用）
      testCache.set('key4', { ...mockAnalysisResult, overallScore: 4 });

      // key1应该还在（最近访问过）
      expect(testCache.get('key1')).not.toBeNull();
      // key2应该被淘汰（最久未使用）
      expect(testCache.get('key2')).toBeNull();
      // key3应该还在
      expect(testCache.get('key3')).not.toBeNull();
      // key4应该存在
      expect(testCache.get('key4')).not.toBeNull();
    });

    it('达到最大条目数时应该淘汰', () => {
      const cache = new MemoryCache<typeof mockAnalysisResult>({
        maxEntries: 2,
        defaultTTL: 0,
      });

      cache.set('key1', { ...mockAnalysisResult, overallScore: 1 });
      cache.set('key2', { ...mockAnalysisResult, overallScore: 2 });
      cache.set('key3', { ...mockAnalysisResult, overallScore: 3 });

      expect(cache.get('key1')).toBeNull(); // 被淘汰
      expect(cache.get('key2')).not.toBeNull();
      expect(cache.get('key3')).not.toBeNull();
    });
  });

  describe('统计信息', () => {
    it('应该正确统计命中和未命中', () => {
      cache.set('key1', mockAnalysisResult);

      // 未命中
      expect(cache.get('non-existent')).toBeNull();

      // 命中
      expect(cache.get('key1')).toEqual(mockAnalysisResult);

      const stats = cache.getStats();
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
      expect(stats.hitRate).toBe(0.5);
    });

    it('应该正确统计缓存大小', () => {
      cache.set('key1', mockAnalysisResult);
      cache.set('key2', mockAnalysisResult);

      const stats = cache.getStats();
      expect(stats.size).toBe(2);
      expect(stats.memoryUsage).toBeGreaterThan(0);
    });
  });
});

describe('FileCache', () => {
  const testCacheDir = path.join(process.cwd(), 'data', 'test-cache');
  let cache: FileCache<typeof mockAnalysisResult>;

  beforeEach(() => {
    // 清理测试目录
    if (fs.existsSync(testCacheDir)) {
      fs.rmSync(testCacheDir, { recursive: true });
    }
    fs.mkdirSync(testCacheDir, { recursive: true });

    cache = new FileCache<typeof mockAnalysisResult>({
      cacheDir: testCacheDir,
      maxEntries: 100,
      defaultTTL: 60 * 1000,
    });
  });

  afterEach(() => {
    cache.clear();
    // 清理测试目录
    if (fs.existsSync(testCacheDir)) {
      fs.rmSync(testCacheDir, { recursive: true });
    }
  });

  describe('基本操作', () => {
    it('应该正确设置和获取缓存', () => {
      const key = 'test-file-key-1';
      cache.set(key, mockAnalysisResult);
      const result = cache.get(key);
      expect(result).toEqual(mockAnalysisResult);
    });

    it('应该正确删除缓存文件', () => {
      const key = 'test-file-key-delete';
      cache.set(key, mockAnalysisResult);
      expect(cache.delete(key)).toBe(true);
      expect(cache.get(key)).toBeNull();
    });

    it('应该正确清空缓存', () => {
      cache.set('key1', mockAnalysisResult);
      cache.set('key2', mockAnalysisResult);
      cache.clear();
      expect(cache.get('key1')).toBeNull();
      expect(cache.get('key2')).toBeNull();
    });
  });

  describe('持久化', () => {
    it('重启后应该能够恢复缓存', () => {
      const key = 'test-persist-key';
      cache.set(key, mockAnalysisResult);

      // 创建新的缓存实例（模拟重启）
      const newCache = new FileCache<typeof mockAnalysisResult>({
        cacheDir: testCacheDir,
      });

      expect(newCache.get(key)).toEqual(mockAnalysisResult);
    });
  });

  describe('统计信息', () => {
    it('应该正确统计命中和未命中', () => {
      cache.set('key1', mockAnalysisResult);
      cache.get('non-existent');
      cache.get('key1');

      const stats = cache.getStats();
      expect(stats.hits).toBe(1);
      expect(stats.misses).toBe(1);
    });
  });
});

describe('CacheManager', () => {
  afterEach(() => {
    resetCacheManager();
  });

  describe('内存缓存模式', () => {
    it('应该仅使用内存缓存', () => {
      const manager = new CacheManager<typeof mockAnalysisResult>({
        persistent: false,
      });

      manager.set('key1', mockAnalysisResult);
      expect(manager.get('key1')).toEqual(mockAnalysisResult);
      expect(manager.getStats().memoryOnly).toBe(true);
    });
  });

  describe('持久化缓存模式', () => {
    const testCacheDir = path.join(process.cwd(), 'data', 'test-cache-manager');

    afterEach(() => {
      if (fs.existsSync(testCacheDir)) {
        fs.rmSync(testCacheDir, { recursive: true });
      }
    });

    it('应该同时使用内存和文件缓存', () => {
      const manager = new CacheManager<typeof mockAnalysisResult>({
        persistent: true,
        cacheDir: testCacheDir,
      });

      manager.set('key1', mockAnalysisResult);
      expect(manager.get('key1')).toEqual(mockAnalysisResult);
      expect(manager.getStats().memoryOnly).toBe(false);
    });

    it('文件缓存应该能够回写到内存', () => {
      const manager1 = new CacheManager<typeof mockAnalysisResult>({
        persistent: true,
        cacheDir: testCacheDir,
      });
      manager1.set('key1', mockAnalysisResult);

      // 创建新实例模拟重启
      const manager2 = new CacheManager<typeof mockAnalysisResult>({
        persistent: true,
        cacheDir: testCacheDir,
      });

      expect(manager2.get('key1')).toEqual(mockAnalysisResult);
    });
  });

  describe('invalidate', () => {
    it('应该正确使缓存失效', () => {
      const manager = new CacheManager<typeof mockAnalysisResult>();
      manager.set('key1', mockAnalysisResult);
      expect(manager.has('key1')).toBe(true);

      manager.invalidate('key1');
      expect(manager.has('key1')).toBe(false);
    });
  });

  describe('单例模式', () => {
    it('getCacheManager应该返回单例', () => {
      const instance1 = getCacheManager();
      const instance2 = getCacheManager();
      expect(instance1).toBe(instance2);
    });

    it('resetCacheManager应该重置单例', () => {
      const instance1 = getCacheManager();
      resetCacheManager();
      const instance2 = getCacheManager();
      expect(instance1).not.toBe(instance2);
    });
  });
});

describe('缓存集成场景', () => {
  afterEach(() => {
    resetCacheManager();
  });

  it('相同文本应该产生缓存命中', () => {
    const cache = new MemoryCache<typeof mockAnalysisResult>({ defaultTTL: 0 });
    const text = '相同病历文本';

    // 第一次分析（缓存未命中）
    const key1 = generateCacheKey(text, { dimensions: ['consistency'] });
    cache.set(key1, mockAnalysisResult);

    // 第二次分析（缓存命中）
    const key2 = generateCacheKey(text, { dimensions: ['consistency'] });
    const cachedResult = cache.get(key2);

    expect(cachedResult).toEqual(mockAnalysisResult);
    expect(cache.getStats().hits).toBe(1);
  });

  it('不同维度应该产生不同的缓存键', () => {
    const cache = new MemoryCache<typeof mockAnalysisResult>({ defaultTTL: 0 });
    const text = '病历文本';

    const key1 = generateCacheKey(text, { dimensions: ['consistency'] });
    const key2 = generateCacheKey(text, { dimensions: ['consistency', 'completeness'] });

    expect(key1).not.toBe(key2);

    cache.set(key1, { ...mockAnalysisResult, overallScore: 80 });
    cache.set(key2, { ...mockAnalysisResult, overallScore: 90 });

    expect(cache.get(key1)?.overallScore).toBe(80);
    expect(cache.get(key2)?.overallScore).toBe(90);
  });
});
