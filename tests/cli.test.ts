/**
 * CLI 模块测试
 */

import { formatResult, readFromFile } from '../src/cli/index';
import { AnalysisResult } from '../src/engine/analyzer';

// Mock the analyzer to avoid actual API calls
jest.mock('../src/engine/analyzer', () => ({
  getNoteAnalyzer: jest.fn(() => ({
    analyzeFragment: jest.fn().mockResolvedValue({
      noteId: undefined,
      timestamp: Date.now(),
      consistency: {
        dimension: 'consistency',
        score: 85,
        issues: [],
        summary: '一致性检查通过',
      },
      completeness: {
        dimension: 'completeness',
        score: 90,
        issues: [],
        summary: '完整性良好',
      },
      temporalLogic: {
        dimension: 'temporalLogic',
        score: 80,
        issues: [],
        summary: '时间逻辑合理',
      },
      contradiction: {
        dimension: 'contradiction',
        score: 95,
        issues: [],
        summary: '未发现矛盾',
      },
      overallScore: 87,
      level: '良好',
      allIssues: [],
      suggestions: ['病历质量良好，建议保持'],
    }),
  })),
  NoteAnalyzer: {},
  AnalysisResult: {},
}));

// Mock fs
jest.mock('fs', () => ({
  existsSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
  mkdirSync: jest.fn(),
}));

import fs from 'fs';

const mockFs = fs as jest.Mocked<typeof fs>;

describe('CLI 模块', () => {
  describe('readFromFile', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    it('should read plain text file', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue('这是病历内容');

      const result = readFromFile('test.txt');
      expect(result).toBe('这是病历内容');
      expect(mockFs.readFileSync).toHaveBeenCalledWith('test.txt', 'utf-8');
    });

    it('should throw error for non-existent file', () => {
      mockFs.existsSync.mockReturnValue(false);

      expect(() => readFromFile('nonexistent.txt')).toThrow('文件不存在');
    });

    it('should parse JSON file with content field', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue(JSON.stringify({ content: '病历内容' }));

      const result = readFromFile('test.json');
      expect(result).toBe('病历内容');
    });

    it('should parse JSON file with notes array', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue(JSON.stringify({
        notes: [
          { content: '病历1' },
          { content: '病历2' },
        ],
      }));

      const result = readFromFile('test.json');
      expect(result).toBe('病历1\n---\n病历2');
    });

    it('should parse JSON array', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue(JSON.stringify([
        { content: '病历1' },
        { content: '病历2' },
      ]));

      const result = readFromFile('test.json');
      expect(result).toBe('病历1\n---\n病历2');
    });

    it('should handle CSV file (skip header)', () => {
      mockFs.existsSync.mockReturnValue(true);
      mockFs.readFileSync.mockReturnValue('header\n病历第1行\n病历第2行');

      const result = readFromFile('test.csv');
      expect(result).toBe('病历第1行\n病历第2行');
    });
  });

  describe('formatResult', () => {
    const mockResult: AnalysisResult = {
      noteId: undefined,
      timestamp: Date.now(),
      consistency: {
        dimension: 'consistency',
        score: 85,
        issues: [],
        summary: '一致性检查通过',
      },
      completeness: {
        dimension: 'completeness',
        score: 90,
        issues: [],
        summary: '完整性良好',
      },
      temporalLogic: {
        dimension: 'temporalLogic',
        score: 80,
        issues: [],
        summary: '时间逻辑合理',
      },
      contradiction: {
        dimension: 'contradiction',
        score: 95,
        issues: [],
        summary: '未发现矛盾',
      },
      overallScore: 87,
      level: '良好',
      allIssues: [],
      suggestions: ['病历质量良好，建议保持'],
    };

    it('should format as JSON', () => {
      const result = formatResult(mockResult, 'json');
      const parsed = JSON.parse(result);
      expect(parsed.overallScore).toBe(87);
    });

    it('should format as Markdown', () => {
      const result = formatResult(mockResult, 'markdown');
      expect(result).toContain('# 病历自审报告');
      expect(result).toContain('## 综合评分: 87 (良好)');
      expect(result).toContain('**一致性**: 85/100');
    });

    it('should format as plain text', () => {
      const result = formatResult(mockResult, 'text');
      expect(result).toContain('='.repeat(50));
      expect(result).toContain('综合评分: 87/100');
      expect(result).toContain('一致性: 85/100');
    });
  });

  describe('formatResult with issues', () => {
    const mockResultWithIssues: AnalysisResult = {
      noteId: undefined,
      timestamp: Date.now(),
      consistency: {
        dimension: 'consistency',
        score: 60,
        issues: [
          {
            dimension: 'consistency',
            category: '诊断症状不一致',
            description: '诊断为肺炎但症状未提及咳嗽',
            position: '第三行',
            severity: 'high',
          },
        ],
        summary: '发现一致性问题',
      },
      completeness: {
        dimension: 'completeness',
        score: 70,
        issues: [
          {
            dimension: 'completeness',
            category: '病史缺失',
            description: '缺少过敏史记录',
            position: '第三行',
            severity: 'medium',
          },
        ],
        summary: '发现完整性问题',
      },
      temporalLogic: {
        dimension: 'temporalLogic',
        score: 80,
        issues: [],
        summary: '时间逻辑合理',
      },
      contradiction: {
        dimension: 'contradiction',
        score: 90,
        issues: [],
        summary: '未发现矛盾',
      },
      overallScore: 70,
      level: '一般',
      allIssues: [
        {
          dimension: 'consistency',
          category: '诊断症状不一致',
          description: '诊断为肺炎但症状未提及咳嗽',
          position: '第三行',
          severity: 'high',
        },
        {
          dimension: 'completeness',
          category: '病史缺失',
          description: '缺少过敏史记录',
          position: '第三行',
          severity: 'medium',
        },
      ],
      suggestions: ['请补充过敏史记录', '建议核实诊断与症状的一致性'],
    };

    it('should format issues in Markdown with emojis', () => {
      const result = formatResult(mockResultWithIssues, 'markdown');
      expect(result).toContain('🔴');
      expect(result).toContain('🟡');
      expect(result).toContain('诊断症状不一致');
      expect(result).toContain('病史缺失');
    });

    it('should format issues in text with severity tags', () => {
      const result = formatResult(mockResultWithIssues, 'text');
      expect(result).toContain('[HIGH]');
      expect(result).toContain('[MEDIUM]');
    });
  });
});