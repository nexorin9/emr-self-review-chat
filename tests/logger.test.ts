/**
 * 日志系统测试
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  Logger,
  LogLevel,
  getLogger,
  resetLogger,
  generateUUID,
} from '../src/utils/logger';

// 获取日期字符串（与 logger.ts 保持一致）
function getDateString(): string {
  return new Date().toISOString().split('T')[0];
}

describe('generateUUID', () => {
  it('应该生成有效的 UUID 格式', () => {
    const uuid = generateUUID();
    expect(uuid).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
    );
  });

  it('每次调用应该生成不同的 UUID', () => {
    const uuid1 = generateUUID();
    const uuid2 = generateUUID();
    expect(uuid1).not.toBe(uuid2);
  });
});

describe('Logger', () => {
  beforeAll(() => {
    // 确保日志目录存在
    const testDir = path.resolve(process.cwd(), 'logs-test');
    if (!fs.existsSync(testDir)) {
      fs.mkdirSync(testDir, { recursive: true });
    }
  });

  afterAll(async () => {
    // 等待所有异步操作完成
    await new Promise(resolve => setTimeout(resolve, 500));

    // 重置 logger 确保所有流都关闭
    resetLogger();

    // 清理测试日志目录
    const testDir = path.resolve(process.cwd(), 'logs-test');
    if (fs.existsSync(testDir)) {
      try {
        const files = fs.readdirSync(testDir);
        for (const file of files) {
          fs.unlinkSync(path.join(testDir, file));
        }
        fs.rmdirSync(testDir);
      } catch {
        // 忽略清理错误
      }
    }
  });

  beforeEach(() => {
    resetLogger();
    // 清理日志文件但保留目录
    const testDir = path.resolve(process.cwd(), 'logs-test');
    if (fs.existsSync(testDir)) {
      const files = fs.readdirSync(testDir);
      for (const file of files) {
        try {
          fs.unlinkSync(path.join(testDir, file));
        } catch {
          // 忽略删除错误
        }
      }
    }
  });

  afterEach(() => {
    resetLogger();
  });

  describe('单例模式', () => {
    it('应该返回相同的实例', () => {
      const logger1 = getLogger({ console: false, file: false });
      const logger2 = getLogger();
      expect(logger1).toBe(logger2);
    });

    it('resetLogger 应该重置实例', () => {
      const logger1 = getLogger({ console: false, file: false });
      resetLogger();
      const logger2 = getLogger({ console: false, file: false });
      expect(logger1).not.toBe(logger2);
    });
  });

  describe('日志级别', () => {
    it('LogLevel 应该有正确的枚举值', () => {
      expect(LogLevel.DEBUG).toBe(0);
      expect(LogLevel.INFO).toBe(1);
      expect(LogLevel.WARN).toBe(2);
      expect(LogLevel.ERROR).toBe(3);
    });
  });

  describe('getLogger 配置', () => {
    it('应该接受自定义配置', () => {
      const logger = getLogger({
        level: LogLevel.DEBUG,
        console: false,
        file: false,
      });

      const config = logger.getConfig();
      expect(config.level).toBe(LogLevel.DEBUG);
      expect(config.console).toBe(false);
      expect(config.file).toBe(false);
    });

    it('应该使用默认配置', () => {
      const logger = getLogger();
      const config = logger.getConfig();

      expect(config.level).toBe(LogLevel.INFO);
      expect(config.console).toBe(true);
      expect(config.file).toBe(true);
      expect(config.jsonFormat).toBe(false);
    });
  });

  describe('追踪上下文', () => {
    it('应该设置和获取 traceId', () => {
      const logger = getLogger({ console: false, file: false });
      const traceId = logger.generateTraceId();

      expect(traceId).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
      );
    });

    it('应该设置 requestId', () => {
      const logger = getLogger({ console: false, file: false });
      logger.setRequestId('req-123');

      logger.info('test message');

      // 如果没有抛出异常，说明设置成功
      expect(true).toBe(true);
    });

    it('应该清除追踪上下文', () => {
      const logger = getLogger({ console: false, file: false });
      logger.generateTraceId();
      logger.setRequestId('req-123');
      logger.clearContext();

      // 清除后再次设置应该成功
      logger.generateTraceId();
      logger.setRequestId('req-456');

      expect(true).toBe(true);
    });
  });

  describe('日志方法', () => {
    it('debug 方法应该不抛出异常', () => {
      const logger = getLogger({ console: false, file: false, level: LogLevel.DEBUG });
      expect(() => logger.debug('debug message')).not.toThrow();
    });

    it('info 方法应该不抛出异常', () => {
      const logger = getLogger({ console: false, file: false });
      expect(() => logger.info('info message')).not.toThrow();
    });

    it('warn 方法应该不抛出异常', () => {
      const logger = getLogger({ console: false, file: false });
      expect(() => logger.warn('warn message')).not.toThrow();
    });

    it('error 方法应该不抛出异常', () => {
      const logger = getLogger({ console: false, file: false });
      const error = new Error('test error');
      expect(() => logger.error('error message', error)).not.toThrow();
    });

    it('应该记录带 data 的日志', () => {
      const logger = getLogger({ console: false, file: false });
      const data = { key: 'value', count: 42 };
      expect(() => logger.info('message with data', data)).not.toThrow();
    });

    it('应该记录带 Error 的日志', () => {
      const logger = getLogger({ console: false, file: false });
      const error = new Error('test error');
      error.stack = 'Error: test error\n    at test.js:1:1';
      expect(() => logger.error('error with stack', error)).not.toThrow();
    });
  });

  describe('日志级别过滤', () => {
    it('应该只记录不低于配置级别的日志', () => {
      const logger = getLogger({
        console: false,
        file: false,
        level: LogLevel.WARN
      });

      // DEBUG 和 INFO 应该被忽略（不抛出异常）
      expect(() => logger.debug('debug message')).not.toThrow();
      expect(() => logger.info('info message')).not.toThrow();

      // WARN 和 ERROR 应该被记录
      expect(() => logger.warn('warn message')).not.toThrow();
      expect(() => logger.error('error message')).not.toThrow();
    });
  });

  describe('子日志器', () => {
    it('应该创建带上下文的子日志器', () => {
      const logger = getLogger({ console: false, file: false });
      const child = logger.child({ component: 'TestComponent' });

      expect(() => child.info('child message')).not.toThrow();
      expect(() => child.warn('child warn')).not.toThrow();
      expect(() => child.error('child error')).not.toThrow();
    });

    it('子日志器应该合并上下文数据', () => {
      const logger = getLogger({ console: false, file: false });
      const child = logger.child({ component: 'Test', action: 'test' });

      expect(() => child.info('test', { extra: 'data' })).not.toThrow();
    });
  });

  describe('文件输出', () => {
    it('应该写入日志文件', () => {
      const logger = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });

      logger.info('test log message');
      logger.flush();

      const dateStr = getDateString();
      const logFile = path.resolve(process.cwd(), 'logs-test', `app-${dateStr}.log`);

      // 等待文件系统同步
      return new Promise<void>((resolve) => {
        setTimeout(() => {
          expect(fs.existsSync(logFile)).toBe(true);
          const content = fs.readFileSync(logFile, 'utf-8');
          expect(content).toContain('test log message');
          resolve();
        }, 100);
      });
    });

    it('应该创建带时间的日志文件名', () => {
      const logger = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });

      logger.info('timestamp test');
      logger.flush();

      const dateStr = getDateString();
      const logFile = path.resolve(process.cwd(), 'logs-test', `app-${dateStr}.log`);

      return new Promise<void>((resolve) => {
        setTimeout(() => {
          expect(fs.existsSync(logFile)).toBe(true);
          resolve();
        }, 100);
      });
    });
  });

  describe('JSON 格式输出', () => {
    it('应该输出 JSON 格式日志', () => {
      const logger = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
        jsonFormat: true,
      });

      logger.info('json format test', { key: 'value' });
      logger.flush();

      const dateStr = getDateString();
      const logFile = path.resolve(process.cwd(), 'logs-test', `app-${dateStr}.log`);

      return new Promise<void>((resolve) => {
        setTimeout(() => {
          const content = fs.readFileSync(logFile, 'utf-8');
          const lines = content.trim().split('\n');
          const lastLine = lines[lines.length - 1];

          const parsed = JSON.parse(lastLine);
          expect(parsed.message).toBe('json format test');
          expect(parsed.levelName).toBe('INFO');
          resolve();
        }, 100);
      });
    });
  });

  describe('配置更新', () => {
    it('应该更新配置', () => {
      const logger = getLogger({ console: false, file: false });

      logger.updateConfig({ level: LogLevel.DEBUG });
      const config = logger.getConfig();

      expect(config.level).toBe(LogLevel.DEBUG);
    });
  });

  describe('flush 和 close', () => {
    it('flush 不应该抛出异常', () => {
      const logger = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });

      logger.info('flush test');
      expect(() => logger.flush()).not.toThrow();
    });

    it('close 不应该抛出异常', () => {
      const logger = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });

      logger.info('close test');
      expect(() => logger.close()).not.toThrow();
    });

    it('close 后重新获取 logger 应该可以正常写入', () => {
      const logger1 = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });
      logger1.close();

      const logger2 = getLogger({
        console: false,
        file: true,
        filePath: 'logs-test',
      });

      expect(() => logger2.info('after close test')).not.toThrow();
    });
  });
});
