/**
 * 批量分析模块测试
 */

import fs from 'fs';
import path from 'path';
import {
  ProgressBar,
  processBatchFile,
  generateBatchSummary,
  outputBatchResults,
  BatchResult,
} from '../src/cli/batch';
import { AnalysisResult } from '../src/engine/analyzer';

// Mock the analyzeNote function
jest.mock('../src/cli/index', () => ({
  analyzeNote: jest.fn(),
  formatResult: jest.fn(),
}));

jest.mock('../src/config', () => ({
  loadEnv: jest.fn(),
  getConfig: jest.fn().mockReturnValue({
    OPENAI_API_KEY: 'test-key',
    OPENAI_BASE_URL: 'https://api.openai.com/v1',
    LLM_MODEL: 'gpt-3.5-turbo',
    LLM_TEMPERATURE: 0.7,
    LLM_MAX_TOKENS: 2000,
    PORT: 3000,
  }),
}));

// Mock LLM service to avoid actual API calls
jest.mock('../src/llm/service', () => ({
  getLLMService: jest.fn().mockReturnValue({
    chat: jest.fn().mockResolvedValue('{"score": 85}'),
    streamChat: jest.fn(),
  }),
  resetLLMService: jest.fn(),
}));

const mockAnalyzeNote = require('../src/cli/index').analyzeNote as jest.Mock;

describe('ProgressBar', () => {
  beforeEach(() => {
    jest.spyOn(process.stdout, 'write').mockImplementation(() => true);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('should initialize with correct total', () => {
    const bar = new ProgressBar(10);
    expect(bar).toBeDefined();
  });

  test('should update progress', () => {
    const bar = new ProgressBar(10);
    expect(() => bar.update(5)).not.toThrow();
  });

  test('should clear progress', () => {
    const bar = new ProgressBar(10);
    expect(() => bar.clear()).not.toThrow();
  });

  test('should finish with stats', () => {
    const bar = new ProgressBar(10);
    expect(() => bar.finish(8, 2)).not.toThrow();
  });
});

describe('generateBatchSummary', () => {
  const mockResult: BatchResult = {
    success: true,
    results: [
      createMockAnalysisResult(85, '良好', 3, 1),
      createMockAnalysisResult(92, '优秀', 1, 0),
      createMockAnalysisResult(78, '良好', 2, 0),
    ],
    failures: [],
    totalProcessed: 3,
    totalSuccess: 3,
    totalFailure: 0,
    averageScore: 85,
    totalIssues: 6,
    highSeverityIssues: 1,
    processingTime: 5000,
  };

  test('should generate text summary', () => {
    const summary = generateBatchSummary(mockResult, 'text');
    expect(summary).toContain('批量分析汇总报告');
    expect(summary).toContain('总计处理: 3');
    expect(summary).toContain('成功: 3');
    expect(summary).toContain('平均评分: 85');
  });

  test('should generate JSON summary', () => {
    const summary = generateBatchSummary(mockResult, 'json');
    const parsed = JSON.parse(summary);
    expect(parsed.statistics.totalProcessed).toBe(3);
    expect(parsed.statistics.totalSuccess).toBe(3);
    expect(parsed.statistics.averageScore).toBe(85);
  });

  test('should generate markdown summary', () => {
    const summary = generateBatchSummary(mockResult, 'markdown');
    expect(summary).toContain('# 批量分析汇总报告');
    expect(summary).toContain('| 总计处理 | 3 |');
    expect(summary).toContain('| 平均评分 | 85/100 |');
  });

  test('should handle failures in text summary', () => {
    const resultWithFailures: BatchResult = {
      ...mockResult,
      failures: [
        { index: 1, error: '网络错误' },
      ],
    };
    const summary = generateBatchSummary(resultWithFailures, 'text');
    expect(summary).toContain('失败记录');
    expect(summary).toContain('网络错误');
  });

  test('should handle empty results', () => {
    const emptyResult: BatchResult = {
      success: true,
      results: [],
      failures: [],
      totalProcessed: 0,
      totalSuccess: 0,
      totalFailure: 0,
      averageScore: 0,
      totalIssues: 0,
      highSeverityIssues: 0,
      processingTime: 0,
    };
    const summary = generateBatchSummary(emptyResult, 'text');
    expect(summary).toContain('总计处理: 0');
  });
});

describe('processBatchFile', () => {
  const testDataDir = path.join(__dirname, '..', 'data', 'batch-input');
  const testFilePath = path.join(testDataDir, 'batch-sample.json');

  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('should process a valid JSON batch file', async () => {
    // Mock analyzeNote to return a valid result
    mockAnalyzeNote.mockResolvedValue(createMockAnalysisResult(85, '良好', 3, 1));

    const result = await processBatchFile(testFilePath);

    expect(result.totalProcessed).toBe(5);
    expect(result.totalSuccess).toBe(5);
    expect(result.totalFailure).toBe(0);
    expect(result.results.length).toBe(5);
  }, 30000);

  test('should handle analyze errors gracefully', async () => {
    // First call succeeds, second fails
    mockAnalyzeNote
      .mockResolvedValueOnce(createMockAnalysisResult(85, '良好', 3, 1))
      .mockRejectedValueOnce(new Error('API Error'))
      .mockResolvedValueOnce(createMockAnalysisResult(90, '优秀', 1, 0));

    const result = await processBatchFile(testFilePath);

    // With our implementation, we should see some successes and/or failures
    expect(result.totalProcessed).toBe(5);
  }, 30000);

  test('should throw error for non-existent file', async () => {
    await expect(processBatchFile('/non/existent/file.json')).rejects.toThrow();
  });

  test('should respect parallel option', async () => {
    mockAnalyzeNote.mockResolvedValue(createMockAnalysisResult(85, '良好', 3, 1));

    // Process with parallel disabled
    const result = await processBatchFile(testFilePath, { parallel: false });
    expect(result.results.length).toBe(5);
  }, 30000);
});

describe('outputBatchResults', () => {
  const mockResult: BatchResult = {
    success: true,
    results: [createMockAnalysisResult(85, '良好', 3, 1)],
    failures: [],
    totalProcessed: 1,
    totalSuccess: 1,
    totalFailure: 0,
    averageScore: 85,
    totalIssues: 3,
    highSeverityIssues: 1,
    processingTime: 1000,
  };

  test('should output to stdout when no output path provided', () => {
    const consoleSpy = jest.spyOn(console, 'log').mockImplementation();
    const stdoutSpy = jest.spyOn(process.stdout, 'write').mockImplementation(() => true);

    outputBatchResults(mockResult, undefined, 'text');

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
    stdoutSpy.mockRestore();
  });

  test('should write to file when output path provided', () => {
    const tempFile = path.join(__dirname, '..', 'temp-test-output.txt');
    const dir = path.dirname(tempFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    outputBatchResults(mockResult, tempFile, 'text');

    expect(fs.existsSync(tempFile)).toBe(true);

    // Cleanup
    fs.unlinkSync(tempFile);
  });

  test('should create directory if not exists', () => {
    const tempDir = path.join(__dirname, '..', 'temp-test-dir');
    const tempFile = path.join(tempDir, 'output.txt');

    outputBatchResults(mockResult, tempFile, 'text');

    expect(fs.existsSync(tempFile)).toBe(true);

    // Cleanup
    fs.unlinkSync(tempFile);
    fs.rmdirSync(tempDir);
  });
});

describe('Score distribution in summary', () => {
  test('should correctly categorize scores', () => {
    const mockResult: BatchResult = {
      success: true,
      results: [
        createMockAnalysisResult(95, '优秀', 0, 0),
        createMockAnalysisResult(82, '良好', 2, 0),
        createMockAnalysisResult(68, '一般', 4, 1),
        createMockAnalysisResult(45, '需改进', 8, 3),
      ],
      failures: [],
      totalProcessed: 4,
      totalSuccess: 4,
      totalFailure: 0,
      averageScore: 72.5,
      totalIssues: 14,
      highSeverityIssues: 4,
      processingTime: 3000,
    };

    const summary = generateBatchSummary(mockResult, 'text');

    // Check score distribution in text format
    expect(summary).toContain('优秀 (90-100): 1');
    expect(summary).toContain('良好 (75-89): 1');
    expect(summary).toContain('一般 (60-74): 1');
    expect(summary).toContain('需改进 (<60): 1');
  });
});

/**
 * Helper function to create mock analysis results
 */
function createMockAnalysisResult(
  score: number,
  level: '优秀' | '良好' | '一般' | '需改进',
  issueCount: number,
  highSeverityCount: number
): AnalysisResult {
  const issues: AnalysisResult['allIssues'] = [];
  for (let i = 0; i < issueCount; i++) {
    issues.push({
      dimension: (['consistency', 'completeness', 'temporalLogic', 'contradiction'] as const)[i % 4],
      category: 'test',
      description: '测试问题',
      severity: i < highSeverityCount ? 'high' as const : 'low' as const,
      position: '第1段',
    });
  }

  return {
    overallScore: score,
    level,
    consistency: {
      dimension: 'consistency',
      score,
      issues: issues.filter(i => i.dimension === 'consistency'),
      summary: '一致性检查完成',
    },
    completeness: {
      dimension: 'completeness',
      score,
      issues: issues.filter(i => i.dimension === 'completeness'),
      summary: '完整性检查完成',
    },
    temporalLogic: {
      dimension: 'temporalLogic',
      score,
      issues: issues.filter(i => i.dimension === 'temporalLogic'),
      summary: '时间逻辑检查完成',
    },
    contradiction: {
      dimension: 'contradiction',
      score,
      issues: issues.filter(i => i.dimension === 'contradiction'),
      summary: '矛盾检测完成',
    },
    allIssues: issues,
    suggestions: ['建议1', '建议2'],
    timestamp: Date.now(),
  };
}