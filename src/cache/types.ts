/**
 * LLM响应缓存模块类型定义
 */

/**
 * 缓存条目
 */
export interface CacheEntry<T = unknown> {
  /** 缓存键 */
  key: string;
  /** 缓存值 */
  value: T;
  /** 创建时间戳 */
  createdAt: number;
  /** 过期时间戳（0表示永不过期） */
  expiresAt: number;
  /** 访问次数 */
  accessCount: number;
  /** 最后访问时间 */
  lastAccessedAt: number;
  /** 元数据 */
  metadata?: {
    /** 文本哈希 */
    textHash?: string;
    /** 分析维度 */
    dimensions?: string[];
    /** 模型名称 */
    model?: string;
  };
}

/**
 * 缓存统计信息
 */
export interface CacheStats {
  /** 缓存键数量 */
  size: number;
  /** 命中次数 */
  hits: number;
  /** 未命中次数 */
  misses: number;
  /** 命中率 */
  hitRate: number;
  /** 内存使用（字节） */
  memoryUsage: number;
  /** 驱逐次数 */
  evictions: number;
}

/**
 * 缓存配置
 */
export interface CacheConfig {
  /** 最大条目数（默认1000） */
  maxEntries?: number;
  /** 最大内存（字节，默认100MB） */
  maxMemory?: number;
  /** 默认TTL（毫秒，默认1小时） */
  defaultTTL?: number;
  /** 缓存目录（文件缓存用） */
  cacheDir?: string;
  /** 是否启用持久化 */
  persistent?: boolean;
}

/**
 * 缓存选项
 */
export interface CacheOptions {
  /** TTL（毫秒） */
  ttl?: number;
  /** 是否跳过缓存 */
  bypass?: boolean;
  /** 维度（用于生成缓存键） */
  dimensions?: string[];
}

/**
 * 缓存接口
 */
export interface ICache<T = unknown> {
  /** 获取缓存 */
  get(key: string): T | null;
  /** 设置缓存 */
  set(key: string, value: T, options?: CacheOptions): void;
  /** 删除缓存 */
  delete(key: string): boolean;
  /** 检查缓存是否存在 */
  has(key: string): boolean;
  /** 清空缓存 */
  clear(): void;
  /** 获取统计信息 */
  getStats(): CacheStats;
}
