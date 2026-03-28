/**
 * LLM响应缓存管理器
 * 基于文本hash缓存分析结果，避免重复调用LLM API，节省成本
 */

import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import {
  CacheEntry,
  CacheStats,
  CacheConfig,
  CacheOptions,
  ICache,
} from './types';

/**
 * 生成文本哈希
 */
export function generateTextHash(text: string): string {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * 生成缓存键
 */
export function generateCacheKey(
  text: string,
  options?: {
    dimensions?: string[];
    model?: string;
    temperature?: number;
  }
): string {
  const textHash = generateTextHash(text);
  const parts = [textHash];

  if (options?.dimensions && options.dimensions.length > 0) {
    parts.push(`dims:${options.dimensions.sort().join(',')}`);
  }

  if (options?.model) {
    parts.push(`model:${options.model}`);
  }

  if (options?.temperature !== undefined) {
    parts.push(`temp:${options.temperature}`);
  }

  return parts.join('|');
}

/**
 * 内存缓存类
 */
export class MemoryCache<T = unknown> implements ICache<T> {
  private cache: Map<string, CacheEntry<T>>;
  private hits: number = 0;
  private misses: number = 0;
  private evictions: number = 0;
  private maxEntries: number;
  private maxMemory: number;
  private defaultTTL: number;
  private currentMemory: number = 0;

  constructor(config: CacheConfig = {}) {
    this.cache = new Map();
    this.maxEntries = config.maxEntries ?? 1000;
    this.maxMemory = config.maxMemory ?? 100 * 1024 * 1024; // 100MB
    this.defaultTTL = config.defaultTTL ?? 60 * 60 * 1000; // 1小时
  }

  /**
   * 获取缓存
   */
  public get(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      this.misses++;
      return null;
    }

    // 检查是否过期
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.delete(key);
      this.misses++;
      return null;
    }

    // 更新访问统计
    entry.accessCount++;
    entry.lastAccessedAt = Date.now();
    this.hits++;

    return entry.value;
  }

  /**
   * 设置缓存
   */
  public set(key: string, value: T, options: CacheOptions = {}): void {
    const now = Date.now();
    const ttl = options.ttl ?? this.defaultTTL;
    const size = this.estimateSize(value);

    // 如果设置的值太大，直接跳过
    if (size > this.maxMemory) {
      console.warn(`Cache: value too large (${size} bytes), skipping`);
      return;
    }

    // 如果缓存已满，执行淘汰
    while (
      (this.cache.size >= this.maxEntries || this.currentMemory + size > this.maxMemory) &&
      this.cache.size > 0
    ) {
      this.evictLRU();
    }

    const entry: CacheEntry<T> = {
      key,
      value,
      createdAt: now,
      expiresAt: ttl > 0 ? now + ttl : 0,
      accessCount: 0,
      lastAccessedAt: now,
      metadata: {
        textHash: generateTextHash(key),
      },
    };

    this.cache.set(key, entry);
    this.currentMemory += size;
  }

  /**
   * 删除缓存
   */
  public delete(key: string): boolean {
    const entry = this.cache.get(key);

    if (entry) {
      this.currentMemory -= this.estimateSize(entry.value);
      return this.cache.delete(key);
    }

    return false;
  }

  /**
   * 检查缓存是否存在
   */
  public has(key: string): boolean {
    const entry = this.cache.get(key);

    if (!entry) {
      return false;
    }

    // 检查是否过期
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.delete(key);
      return false;
    }

    return true;
  }

  /**
   * 清空缓存
   */
  public clear(): void {
    this.cache.clear();
    this.currentMemory = 0;
    this.hits = 0;
    this.misses = 0;
    this.evictions = 0;
  }

  /**
   * 获取统计信息
   */
  public getStats(): CacheStats {
    const total = this.hits + this.misses;

    return {
      size: this.cache.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? this.hits / total : 0,
      memoryUsage: this.currentMemory,
      evictions: this.evictions,
    };
  }

  /**
   * 淘汰最近最少使用的条目
   */
  private evictLRU(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.cache) {
      if (entry.lastAccessedAt < oldestTime) {
        oldestTime = entry.lastAccessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.delete(oldestKey);
      this.evictions++;
    }
  }

  /**
   * 估算值的大小（字节）
   */
  private estimateSize(value: unknown): number {
    try {
      return Buffer.byteLength(JSON.stringify(value), 'utf8');
    } catch {
      return 0;
    }
  }
}

/**
 * 文件缓存类
 */
export class FileCache<T = unknown> implements ICache<T> {
  private cacheDir: string;
  private index: Map<string, CacheEntry<T>>;
  private defaultTTL: number;
  private maxEntries: number;
  private hits: number = 0;
  private misses: number = 0;
  private evictions: number = 0;

  constructor(config: CacheConfig = {}) {
    this.cacheDir = config.cacheDir ?? path.join(process.cwd(), 'data', 'cache');
    this.index = new Map();
    this.defaultTTL = config.defaultTTL ?? 60 * 60 * 1000; // 1小时
    this.maxEntries = config.maxEntries ?? 10000;

    // 确保缓存目录存在
    if (!fs.existsSync(this.cacheDir)) {
      fs.mkdirSync(this.cacheDir, { recursive: true });
    }

    // 加载现有索引
    this.loadIndex();
  }

  /**
   * 获取缓存文件路径
   */
  private getCachePath(key: string): string {
    const hash = crypto.createHash('md5').update(key).digest('hex');
    return path.join(this.cacheDir, `${hash}.json`);
  }

  /**
   * 加载索引
   */
  private loadIndex(): void {
    const indexPath = path.join(this.cacheDir, 'index.json');

    if (fs.existsSync(indexPath)) {
      try {
        const data = fs.readFileSync(indexPath, 'utf8');
        const entries = JSON.parse(data) as CacheEntry<T>[];

        // 清理过期条目
        const now = Date.now();
        for (const entry of entries) {
          if (entry.expiresAt === 0 || entry.expiresAt > now) {
            this.index.set(entry.key, entry);
          }
        }

        this.saveIndex();
      } catch (error) {
        console.error('Failed to load cache index:', error);
      }
    }
  }

  /**
   * 保存索引
   */
  private saveIndex(): void {
    const indexPath = path.join(this.cacheDir, 'index.json');

    try {
      const entries = Array.from(this.index.values());
      fs.writeFileSync(indexPath, JSON.stringify(entries, null, 2), 'utf8');
    } catch (error) {
      console.error('Failed to save cache index:', error);
    }
  }

  /**
   * 获取缓存
   */
  public get(key: string): T | null {
    const entry = this.index.get(key);

    if (!entry) {
      this.misses++;
      return null;
    }

    // 检查是否过期
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.delete(key);
      this.misses++;
      return null;
    }

    // 读取文件
    const cachePath = this.getCachePath(key);

    if (!fs.existsSync(cachePath)) {
      this.index.delete(key);
      this.misses++;
      return null;
    }

    try {
      const data = fs.readFileSync(cachePath, 'utf8');
      const value = JSON.parse(data) as T;

      // 更新访问统计
      entry.accessCount++;
      entry.lastAccessedAt = Date.now();
      this.hits++;

      return value;
    } catch (error) {
      console.error('Failed to read cache file:', error);
      this.index.delete(key);
      this.misses++;
      return null;
    }
  }

  /**
   * 设置缓存
   */
  public set(key: string, value: T, options: CacheOptions = {}): void {
    const now = Date.now();
    const ttl = options.ttl ?? this.defaultTTL;

    // 如果缓存已满，淘汰最老的条目
    if (this.index.size >= this.maxEntries) {
      this.evictOldest();
    }

    const entry: CacheEntry<T> = {
      key,
      value,
      createdAt: now,
      expiresAt: ttl > 0 ? now + ttl : 0,
      accessCount: 0,
      lastAccessedAt: now,
      metadata: {
        textHash: generateTextHash(key),
      },
    };

    // 保存到文件
    const cachePath = this.getCachePath(key);

    try {
      fs.writeFileSync(cachePath, JSON.stringify(value, null, 2), 'utf8');
      this.index.set(key, entry);
      this.saveIndex();
    } catch (error) {
      console.error('Failed to save cache file:', error);
    }
  }

  /**
   * 删除缓存
   */
  public delete(key: string): boolean {
    const cachePath = this.getCachePath(key);

    try {
      if (fs.existsSync(cachePath)) {
        fs.unlinkSync(cachePath);
      }

      this.index.delete(key);
      this.saveIndex();
      return true;
    } catch (error) {
      console.error('Failed to delete cache file:', error);
      return false;
    }
  }

  /**
   * 检查缓存是否存在
   */
  public has(key: string): boolean {
    const entry = this.index.get(key);

    if (!entry) {
      return false;
    }

    // 检查是否过期
    if (entry.expiresAt > 0 && Date.now() > entry.expiresAt) {
      this.delete(key);
      return false;
    }

    return fs.existsSync(this.getCachePath(key));
  }

  /**
   * 清空缓存
   */
  public clear(): void {
    try {
      for (const entry of this.index.values()) {
        const cachePath = this.getCachePath(entry.key);
        if (fs.existsSync(cachePath)) {
          fs.unlinkSync(cachePath);
        }
      }

      this.index.clear();
      this.saveIndex();
      this.hits = 0;
      this.misses = 0;
      this.evictions = 0;
    } catch (error) {
      console.error('Failed to clear cache:', error);
    }
  }

  /**
   * 获取统计信息
   */
  public getStats(): CacheStats {
    const total = this.hits + this.misses;

    return {
      size: this.index.size,
      hits: this.hits,
      misses: this.misses,
      hitRate: total > 0 ? this.hits / total : 0,
      memoryUsage: 0, // 文件缓存不计算内存使用
      evictions: this.evictions,
    };
  }

  /**
   * 淘汰最老的条目
   */
  private evictOldest(): void {
    let oldestKey: string | null = null;
    let oldestTime = Date.now();

    for (const [key, entry] of this.index) {
      if (entry.lastAccessedAt < oldestTime) {
        oldestTime = entry.lastAccessedAt;
        oldestKey = key;
      }
    }

    if (oldestKey) {
      this.delete(oldestKey);
      this.evictions++;
    }
  }
}

/**
 * 缓存管理器类（同时使用内存缓存和文件缓存）
 */
export class CacheManager<T = unknown> {
  private memoryCache: MemoryCache<T>;
  private fileCache: FileCache<T>;
  private useMemoryOnly: boolean;
  private static instance: CacheManager | null = null;

  constructor(config: CacheConfig = {}) {
    this.useMemoryOnly = !config.persistent;

    this.memoryCache = new MemoryCache<T>({
      maxEntries: config.maxEntries ?? 1000,
      maxMemory: config.maxMemory ?? 100 * 1024 * 1024,
      defaultTTL: config.defaultTTL ?? 60 * 60 * 1000,
    });

    this.fileCache = new FileCache<T>({
      cacheDir: config.cacheDir ?? path.join(process.cwd(), 'data', 'cache'),
      maxEntries: config.maxEntries ?? 10000,
      defaultTTL: config.defaultTTL ?? 24 * 60 * 60 * 1000, // 文件缓存默认24小时
    });
  }

  /**
   * 获取单例实例
   */
  public static getInstance<T = unknown>(config?: CacheConfig): CacheManager<T> {
    if (!CacheManager.instance) {
      CacheManager.instance = new CacheManager<T>(config);
    }
    return CacheManager.instance as CacheManager<T>;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    if (CacheManager.instance) {
      CacheManager.instance.memoryCache.clear();
      CacheManager.instance.fileCache.clear();
      CacheManager.instance = null;
    }
  }

  /**
   * 获取缓存
   */
  public get(key: string): T | null {
    // 先从内存缓存获取
    const memoryResult = this.memoryCache.get(key);

    if (memoryResult !== null) {
      return memoryResult;
    }

    // 如果不是仅使用内存缓存，从文件缓存获取
    if (!this.useMemoryOnly) {
      const fileResult = this.fileCache.get(key);

      if (fileResult !== null) {
        // 写回内存缓存
        this.memoryCache.set(key, fileResult);
        return fileResult;
      }
    }

    return null;
  }

  /**
   * 设置缓存
   */
  public set(key: string, value: T, options?: CacheOptions): void {
    // 同时写入内存缓存和文件缓存
    this.memoryCache.set(key, value, options);

    if (!this.useMemoryOnly) {
      this.fileCache.set(key, value, options);
    }
  }

  /**
   * 删除缓存
   */
  public delete(key: string): boolean {
    const memoryDeleted = this.memoryCache.delete(key);
    const fileDeleted = this.useMemoryOnly ? false : this.fileCache.delete(key);
    return memoryDeleted || fileDeleted;
  }

  /**
   * 检查缓存是否存在
   */
  public has(key: string): boolean {
    return this.memoryCache.has(key) || (!this.useMemoryOnly && this.fileCache.has(key));
  }

  /**
   * 使缓存失效
   */
  public invalidate(key: string): boolean {
    return this.delete(key);
  }

  /**
   * 清空所有缓存
   */
  public clear(): void {
    this.memoryCache.clear();

    if (!this.useMemoryOnly) {
      this.fileCache.clear();
    }
  }

  /**
   * 获取统计信息
   */
  public getStats(): CacheStats & { memoryOnly: boolean } {
    const memoryStats = this.memoryCache.getStats();
    const fileStats = this.useMemoryOnly
      ? { size: 0, hits: 0, misses: 0, hitRate: 0, memoryUsage: 0, evictions: 0 }
      : this.fileCache.getStats();

    return {
      size: memoryStats.size + fileStats.size,
      hits: memoryStats.hits + fileStats.hits,
      misses: memoryStats.misses + fileStats.misses,
      hitRate:
        memoryStats.hits + fileStats.hits + memoryStats.misses + fileStats.misses > 0
          ? (memoryStats.hits + fileStats.hits) /
            (memoryStats.hits + fileStats.hits + memoryStats.misses + fileStats.misses)
          : 0,
      memoryUsage: memoryStats.memoryUsage,
      evictions: memoryStats.evictions + fileStats.evictions,
      memoryOnly: this.useMemoryOnly,
    };
  }
}

// 导出单例获取函数
let cacheManagerInstance: CacheManager | null = null;

export function getCacheManager(config?: CacheConfig): CacheManager {
  if (!cacheManagerInstance) {
    cacheManagerInstance = CacheManager.getInstance(config);
  }
  return cacheManagerInstance;
}

export function resetCacheManager(): void {
  CacheManager.resetInstance();
  cacheManagerInstance = null;
}
