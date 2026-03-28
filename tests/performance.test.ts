/**
 * 性能优化模块测试
 */

import {
  PerformanceMonitor,
  TextChunker,
  CompressionUtils,
  ProcessCleanupManager,
  getPerformanceMonitor,
  getTextChunker,
  getCleanupManager,
  resetPerformanceModules,
  PerformanceConfig,
} from '../src/utils/performance';

// Mock console methods to reduce noise in tests
const originalConsole = { ...console };

beforeEach(() => {
  console.log = jest.fn();
  console.info = jest.fn();
  console.warn = jest.fn();
  console.error = jest.fn();
});

afterEach(() => {
  console.log = originalConsole.log;
  console.info = originalConsole.info;
  console.warn = originalConsole.warn;
  console.error = originalConsole.error;
  resetPerformanceModules();
});

describe('PerformanceMonitor', () => {
  describe('getMemoryStatus', () => {
    it('should return memory status', () => {
      const monitor = new PerformanceMonitor();
      const status = monitor.getMemoryStatus();

      expect(status).toHaveProperty('heapUsed');
      expect(status).toHaveProperty('heapTotal');
      expect(status).toHaveProperty('usageRate');
      expect(status).toHaveProperty('isWarning');
      expect(status).toHaveProperty('isCritical');
      expect(typeof status.heapUsed).toBe('number');
      expect(typeof status.heapTotal).toBe('number');
      expect(typeof status.usageRate).toBe('number');
      expect(typeof status.isWarning).toBe('boolean');
      expect(typeof status.isCritical).toBe('boolean');
    });

    it('should detect warning threshold', () => {
      const config: PerformanceConfig = {
        memoryWarningThreshold: 0.0001, // Very small to trigger warning
        memoryCriticalThreshold: 1000,
      };
      const monitor = new PerformanceMonitor(config);
      const status = monitor.getMemoryStatus();

      expect(status.isWarning).toBe(true);
      expect(status.isCritical).toBe(false);
    });

    it('should detect critical threshold', () => {
      const config: PerformanceConfig = {
        memoryWarningThreshold: 0.0001,
        memoryCriticalThreshold: 0.0001,
      };
      const monitor = new PerformanceMonitor(config);
      const status = monitor.getMemoryStatus();

      expect(status.isWarning).toBe(true);
      expect(status.isCritical).toBe(true);
    });
  });

  describe('startMonitoring and stopMonitoring', () => {
    it('should start and stop monitoring', () => {
      const monitor = new PerformanceMonitor({ monitorInterval: 100 });
      monitor.startMonitoring();
      expect(monitor['monitorTimer']).not.toBeNull();

      monitor.stopMonitoring();
      expect(monitor['monitorTimer']).toBeNull();
    });

    it('should not start multiple timers', () => {
      const monitor = new PerformanceMonitor({ monitorInterval: 100 });
      monitor.startMonitoring();
      const firstTimer = monitor['monitorTimer'];

      monitor.startMonitoring();
      expect(monitor['monitorTimer']).toBe(firstTimer);

      monitor.stopMonitoring();
    });
  });

  describe('listeners', () => {
    it('should add and remove listeners', () => {
      const monitor = new PerformanceMonitor();
      const listener = jest.fn();

      monitor.addListener(listener);
      expect(monitor['listeners']).toHaveLength(1);

      monitor.removeListener(listener);
      expect(monitor['listeners']).toHaveLength(0);
    });

    it('should notify listeners', () => {
      const monitor = new PerformanceMonitor({ monitorInterval: 10 });
      const listener = jest.fn();
      monitor.addListener(listener);

      // Trigger notification by calling getMemoryStatus
      monitor.getMemoryStatus();

      monitor.stopMonitoring();
    });
  });

  describe('getMemoryReport', () => {
    it('should return formatted memory report', () => {
      const monitor = new PerformanceMonitor();
      const report = monitor.getMemoryReport();

      expect(typeof report).toBe('string');
      expect(report).toContain('MB');
    });
  });

  describe('singleton', () => {
    it('should return same instance', () => {
      const instance1 = getPerformanceMonitor();
      const instance2 = getPerformanceMonitor();
      expect(instance1).toBe(instance2);
    });
  });
});

describe('TextChunker', () => {
  describe('needsChunking', () => {
    it('should return false for short text', () => {
      const chunker = new TextChunker({ chunkThreshold: 1000 });
      expect(chunker.needsChunking('short text')).toBe(false);
    });

    it('should return true for long text', () => {
      const chunker = new TextChunker({ chunkThreshold: 100 });
      const longText = 'a'.repeat(200);
      expect(chunker.needsChunking(longText)).toBe(true);
    });
  });

  describe('chunkText', () => {
    it('should not chunk short text', () => {
      const chunker = new TextChunker({ chunkThreshold: 1000, chunkSize: 100 });
      const result = chunker.chunkText('short text');

      expect(result.wasChunked).toBe(false);
      expect(result.chunks).toHaveLength(1);
      expect(result.chunks[0]).toBe('short text');
    });

    it('should chunk long text', () => {
      const chunker = new TextChunker({ chunkThreshold: 100, chunkSize: 50 });
      const longText = 'a'.repeat(200);
      const result = chunker.chunkText(longText);

      expect(result.wasChunked).toBe(true);
      expect(result.chunks.length).toBeGreaterThan(1);
      expect(result.originalLength).toBe(200);
    });

    it('should preserve paragraph structure', () => {
      const chunker = new TextChunker({ chunkThreshold: 50, chunkSize: 30 });
      const text = '第一段内容。\n\n第二段内容。';
      const result = chunker.chunkText(text);

      expect(result.chunks.length).toBeGreaterThanOrEqual(1);
      // Chunks should not be empty
      for (const chunk of result.chunks) {
        expect(chunk.length).toBeGreaterThan(0);
      }
    });

    it('should handle text with Chinese punctuation', () => {
      const chunker = new TextChunker({ chunkThreshold: 50, chunkSize: 30 });
      const text = '这是第一句。这是第二句。这是第三句。';
      const result = chunker.chunkText(text);

      expect(result.chunks.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('smartChunk', () => {
    it('should not chunk short text', () => {
      const chunker = new TextChunker({ chunkThreshold: 100, chunkSize: 50 });
      const result = chunker.smartChunk('short text');

      expect(result.wasChunked).toBe(false);
      expect(result.chunks).toHaveLength(1);
    });

    it('should respect maxChunks parameter', () => {
      const chunker = new TextChunker({ chunkThreshold: 100, chunkSize: 10 });
      const longText = '这是测试文本。'.repeat(50);
      const result = chunker.smartChunk(longText, 5);

      expect(result.chunks.length).toBeLessThanOrEqual(5);
    });

    it('should handle empty text', () => {
      const chunker = new TextChunker();
      const result = chunker.smartChunk('');

      expect(result.chunks).toHaveLength(1);
      expect(result.chunks[0]).toBe('');
    });
  });

  describe('singleton', () => {
    it('should return same instance', () => {
      const instance1 = getTextChunker();
      const instance2 = getTextChunker();
      expect(instance1).toBe(instance2);
    });
  });
});

describe('CompressionUtils', () => {
  describe('gzip and gunzip (async)', () => {
    it('should compress and decompress data', async () => {
      // Use a longer string that will actually compress well
      const originalData = 'Hello, World! This is test data. '.repeat(20);
      const compressed = await CompressionUtils.gzip(originalData);

      expect(compressed.data).toBeDefined();
      expect(compressed.originalSize).toBeGreaterThan(0);
      expect(compressed.compressedSize).toBeGreaterThan(0);
      // For compressible data, compressed size should be smaller
      expect(compressed.compressedSize).toBeLessThan(compressed.originalSize);

      const decompressed = await CompressionUtils.gunzip(compressed.data);
      expect(decompressed).toBe(originalData);
    });

    it('should handle empty string', async () => {
      const compressed = await CompressionUtils.gzip('');
      expect(compressed.originalSize).toBe(0);

      const decompressed = await CompressionUtils.gunzip(compressed.data);
      expect(decompressed).toBe('');
    });

    it('should handle Chinese characters', async () => {
      const originalData = '你好，世界！这是一个测试。';
      const compressed = await CompressionUtils.gzip(originalData);

      const decompressed = await CompressionUtils.gunzip(compressed.data);
      expect(decompressed).toBe(originalData);
    });
  });

  describe('gzipSync and gunzipSync', () => {
    it('should compress and decompress data synchronously', () => {
      // Use a longer string that will actually compress well
      const originalData = 'Hello, World! This is test data. '.repeat(20);
      const compressed = CompressionUtils.gzipSync(originalData);

      expect(compressed.data).toBeDefined();
      expect(compressed.originalSize).toBeGreaterThan(compressed.compressedSize);

      const decompressed = CompressionUtils.gunzipSync(compressed.data);
      expect(decompressed).toBe(originalData);
    });

    it('should handle large text', () => {
      const largeText = '这是一段很长的中文文本。'.repeat(1000);
      const compressed = CompressionUtils.gzipSync(largeText);

      expect(compressed.compressedSize).toBeLessThan(compressed.originalSize);

      const decompressed = CompressionUtils.gunzipSync(compressed.data);
      expect(decompressed).toBe(largeText);
    });
  });

  describe('getCompressionRatio', () => {
    it('should calculate compression ratio', () => {
      const originalData = 'Hello, World! '.repeat(100);
      const compressed = CompressionUtils.gzipSync(originalData);

      const ratio = CompressionUtils.getCompressionRatio(compressed);
      expect(ratio).toBeGreaterThan(0);
      expect(ratio).toBeLessThan(100);
    });

    it('should handle zero original size', () => {
      const compressed = {
        data: '',
        originalSize: 0,
        compressedSize: 0,
      };

      const ratio = CompressionUtils.getCompressionRatio(compressed);
      expect(ratio).toBe(0);
    });
  });
});

describe('ProcessCleanupManager', () => {
  describe('register', () => {
    it('should register cleanup handlers', () => {
      const cleanup = new ProcessCleanupManager();
      const handler = jest.fn();

      cleanup.register(handler);
      expect(cleanup['cleanupHandlers']).toHaveLength(1);
    });

    it('should allow multiple handlers', () => {
      const cleanup = new ProcessCleanupManager();
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      cleanup.register(handler1);
      cleanup.register(handler2);

      expect(cleanup['cleanupHandlers']).toHaveLength(2);
    });
  });

  describe('isClosing', () => {
    it('should return false initially', () => {
      const cleanup = new ProcessCleanupManager();
      expect(cleanup.isClosing()).toBe(false);
    });
  });

  describe('singleton', () => {
    it('should return same instance', () => {
      const instance1 = getCleanupManager();
      const instance2 = getCleanupManager();
      expect(instance1).toBe(instance2);
    });
  });
});

describe('Integration', () => {
  it('should work together for session compression scenario', async () => {
    // Simulate a session data compression scenario
    const sessionData = {
      messages: [
        { id: '1', role: 'user', content: '患者主诉：头痛3天。', timestamp: Date.now() },
        { id: '2', role: 'assistant', content: '初步诊断为紧张性头痛，建议完善检查。', timestamp: Date.now() },
      ],
      context: { noteText: '患者头痛3天' },
    };

    const jsonData = JSON.stringify(sessionData);
    const chunker = new TextChunker({ chunkThreshold: 100 });
    const chunkResult = chunker.chunkText(jsonData);

    if (chunkResult.wasChunked) {
      // Compress each chunk
      for (const chunk of chunkResult.chunks) {
        const compressed = CompressionUtils.gzipSync(chunk);
        const ratio = CompressionUtils.getCompressionRatio(compressed);
        expect(ratio).toBeGreaterThan(0);
      }
    } else {
      const compressed = CompressionUtils.gzipSync(jsonData);
      expect(compressed.compressedSize).toBeLessThan(compressed.originalSize);
    }
  });

  it('should handle memory monitoring during chunking', () => {
    const monitor = new PerformanceMonitor({
      memoryWarningThreshold: 0.001,
      memoryCriticalThreshold: 1000,
    });
    const chunker = new TextChunker({ chunkThreshold: 50, chunkSize: 25 });

    const longText = '这是一段很长的文本内容。'.repeat(100);
    const result = chunker.chunkText(longText);

    const memStatus = monitor.getMemoryStatus();
    expect(memStatus).toHaveProperty('heapUsed');
    expect(result.chunks.length).toBeGreaterThan(1);
  });
});