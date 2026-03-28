/**
 * 报告生成模块测试
 */

import {
  ReportGenerator,
  HTMLReportGenerator,
  MarkdownReportGenerator,
  JSONReportGenerator,
  generateReport,
  getFormatFromExtension,
} from '../src/reports/generator';
import { ReportFormat } from '../src/reports/types';
import { AnalysisResult } from '../src/engine/analyzer';
import { ScoreLevel, AnalysisDimension, IssueSeverity } from '../src/prompts/types';

/**
 * 创建模拟的分析结果
 */
function createMockAnalysisResult(): AnalysisResult {
  return {
    noteId: 'TEST-NOTE-001',
    timestamp: Date.now(),
    consistency: {
      dimension: 'consistency' as AnalysisDimension,
      score: 75,
      issues: [
        {
          dimension: 'consistency' as AnalysisDimension,
          category: '诊断症状不一致',
          description: '主诉"腹痛3天"但现病史描述为"腹痛5天"',
          position: '主诉、现病史',
          severity: 'medium' as IssueSeverity,
        },
      ],
      summary: '存在1项一致性问题',
    },
    completeness: {
      dimension: 'completeness' as AnalysisDimension,
      score: 82,
      issues: [],
      summary: '完整性良好',
    },
    temporalLogic: {
      dimension: 'temporalLogic' as AnalysisDimension,
      score: 90,
      issues: [],
      summary: '时间逻辑正确',
    },
    contradiction: {
      dimension: 'contradiction' as AnalysisDimension,
      score: 70,
      issues: [
        {
          dimension: 'contradiction' as AnalysisDimension,
          category: '时间前后矛盾',
          description: '入院记录显示入院时间为8:00，但首次病程记录时间为7:30',
          position1: '入院记录',
          position2: '首次病程记录',
          severity: 'high' as IssueSeverity,
        },
      ],
      summary: '存在1项时间矛盾',
    },
    overallScore: 79,
    level: '良好' as ScoreLevel,
    allIssues: [
      {
        dimension: 'consistency' as AnalysisDimension,
        category: '诊断症状不一致',
        description: '主诉"腹痛3天"但现病史描述为"腹痛5天"',
        position: '主诉、现病史',
        severity: 'medium' as IssueSeverity,
      },
      {
        dimension: 'contradiction' as AnalysisDimension,
        category: '时间前后矛盾',
        description: '入院记录显示入院时间为8:00，但首次病程记录时间为7:30',
        position1: '入院记录',
        position2: '首次病程记录',
        severity: 'high' as IssueSeverity,
      },
    ],
    suggestions: [
      '⚠️ 优先处理 1 个高优先级问题：入院记录显示入院时间为8:00，但首次病程记录时间为7:30',
      '一致性维度发现 1 个问题，主要涉及：诊断症状不一致',
      '建议针对上述问题进行整改，提升病历质量。',
    ],
  };
}

describe('报告生成器', () => {
  describe('HTMLReportGenerator', () => {
    const generator = new HTMLReportGenerator();

    test('应生成有效的HTML报告', () => {
      const analysisResult = createMockAnalysisResult();
      const html = generator.generate(analysisResult);

      expect(html).toContain('<!DOCTYPE html>');
      expect(html).toContain('病历实时自审报告');
      expect(html).toContain('TEST-NOTE-001');
      expect(html).toContain('79'); // 总体评分
      expect(html).toContain('良好');
    });

    test('应包含所有维度评分', () => {
      const analysisResult = createMockAnalysisResult();
      const html = generator.generate(analysisResult);

      expect(html).toContain('一致性');
      expect(html).toContain('完整性');
      expect(html).toContain('时间逻辑');
      expect(html).toContain('矛盾检测');
    });

    test('应显示问题列表', () => {
      const analysisResult = createMockAnalysisResult();
      const html = generator.generate(analysisResult);

      expect(html).toContain('发现的问题');
      expect(html).toContain('高优先级');
      expect(html).toContain('中优先级');
      expect(html).toContain('主诉"腹痛3天"但现病史描述为"腹痛5天"');
    });

    test('应包含整改建议', () => {
      const analysisResult = createMockAnalysisResult();
      const html = generator.generate(analysisResult);

      expect(html).toContain('整改建议');
      expect(html).toContain('优先处理');
    });

    test('配置 includeSuggestions: false 应不包含建议', () => {
      const generatorNoSuggestions = new HTMLReportGenerator({ includeSuggestions: false });
      const analysisResult = createMockAnalysisResult();
      const html = generatorNoSuggestions.generate(analysisResult);

      expect(html).not.toContain('整改建议');
    });

    test('配置 maxIssues: 1 应限制问题数量', () => {
      const generatorLimited = new HTMLReportGenerator({ maxIssues: 1 });
      const analysisResult = createMockAnalysisResult();
      const html = generatorLimited.generate(analysisResult);

      // 只应显示一个问题
      expect(html).toMatch(/#1</);
      expect(html).not.toMatch(/#2</);
    });
  });

  describe('MarkdownReportGenerator', () => {
    const generator = new MarkdownReportGenerator();

    test('应生成有效的Markdown报告', () => {
      const analysisResult = createMockAnalysisResult();
      const md = generator.generate(analysisResult);

      expect(md).toContain('# 📋 病历实时自审报告');
      expect(md).toContain('TEST-NOTE-001');
      expect(md).toContain('**79**');
      expect(md).toContain('良好');
    });

    test('应使用表格展示维度评分', () => {
      const analysisResult = createMockAnalysisResult();
      const md = generator.generate(analysisResult);

      expect(md).toContain('| 维度 | 评分 | 问题数 | 说明 |');
      expect(md).toContain('| 一致性 | 75 |');
    });

    test('应使用emoji标识问题严重程度', () => {
      const analysisResult = createMockAnalysisResult();
      const md = generator.generate(analysisResult);

      expect(md).toContain('🔴'); // 高优先级
      expect(md).toContain('🟡'); // 中优先级
    });

    test('应使用emoji标识综合评分', () => {
      const analysisResult = createMockAnalysisResult();
      const md = generator.generate(analysisResult);

      // 79分属于良好，应使用 ✅
      expect(md).toContain('✅');
    });
  });

  describe('JSONReportGenerator', () => {
    const generator = new JSONReportGenerator();

    test('应生成有效的JSON报告', () => {
      const analysisResult = createMockAnalysisResult();
      const json = generator.generate(analysisResult);

      expect(() => JSON.parse(json)).not.toThrow();
    });

    test('应包含正确的JSON结构', () => {
      const analysisResult = createMockAnalysisResult();
      const json = generator.generate(analysisResult);
      const parsed = JSON.parse(json);

      expect(parsed).toHaveProperty('report');
      expect(parsed).toHaveProperty('metadata');
      expect(parsed).toHaveProperty('overall');
      expect(parsed).toHaveProperty('dimensions');
      expect(parsed).toHaveProperty('issues');
      expect(parsed).toHaveProperty('suggestions');
    });

    test('应正确计算问题总数', () => {
      const analysisResult = createMockAnalysisResult();
      const json = generator.generate(analysisResult);
      const parsed = JSON.parse(json);

      expect(parsed.metadata.totalIssues).toBe(2);
      expect(parsed.metadata.issueSeverity.high).toBe(1);
      expect(parsed.metadata.issueSeverity.medium).toBe(1);
    });

    test('JSON格式应包含所有维度', () => {
      const analysisResult = createMockAnalysisResult();
      const json = generator.generate(analysisResult);
      const parsed = JSON.parse(json);

      expect(parsed.dimensions.length).toBe(4);
      expect(parsed.dimensions.map((d: { name: string }) => d.name)).toContain('consistency');
      expect(parsed.dimensions.map((d: { name: string }) => d.name)).toContain('completeness');
      expect(parsed.dimensions.map((d: { name: string }) => d.name)).toContain('temporalLogic');
      expect(parsed.dimensions.map((d: { name: string }) => d.name)).toContain('contradiction');
    });
  });

  describe('generateReport 统一入口', () => {
    const analysisResult = createMockAnalysisResult();

    test('应支持 html 格式', () => {
      const html = generateReport(analysisResult, 'html');
      expect(html).toContain('<!DOCTYPE html>');
    });

    test('应支持 markdown 格式', () => {
      const md = generateReport(analysisResult, 'markdown');
      expect(md).toContain('# 📋 病历实时自审报告');
    });

    test('应支持 json 格式', () => {
      const json = generateReport(analysisResult, 'json');
      expect(() => JSON.parse(json)).not.toThrow();
    });

    test('应抛出不支持格式的错误', () => {
      expect(() => generateReport(analysisResult, 'pdf' as ReportFormat)).toThrow('不支持的报告格式');
    });
  });

  describe('getFormatFromExtension', () => {
    test('应正确识别 .html 扩展名', () => {
      expect(getFormatFromExtension('.html')).toBe('html');
      expect(getFormatFromExtension('.htm')).toBe('html');
    });

    test('应正确识别 .md 扩展名', () => {
      expect(getFormatFromExtension('.md')).toBe('markdown');
      expect(getFormatFromExtension('.markdown')).toBe('markdown');
    });

    test('应正确识别 .json 扩展名', () => {
      expect(getFormatFromExtension('.json')).toBe('json');
    });

    test('应默认返回 markdown 对于未知扩展名', () => {
      expect(getFormatFromExtension('.txt')).toBe('markdown');
      expect(getFormatFromExtension('.unknown')).toBe('markdown');
    });
  });

  describe('空数据处理', () => {
    test('应正确处理没有问题的情况', () => {
      const emptyResult: AnalysisResult = {
        noteId: 'EMPTY-TEST',
        timestamp: Date.now(),
        consistency: {
          dimension: 'consistency' as AnalysisDimension,
          score: 100,
          issues: [],
          summary: '无一致性问题',
        },
        completeness: {
          dimension: 'completeness' as AnalysisDimension,
          score: 100,
          issues: [],
          summary: '完整性优秀',
        },
        temporalLogic: {
          dimension: 'temporalLogic' as AnalysisDimension,
          score: 100,
          issues: [],
          summary: '时间逻辑正确',
        },
        contradiction: {
          dimension: 'contradiction' as AnalysisDimension,
          score: 100,
          issues: [],
          summary: '无矛盾问题',
        },
        overallScore: 100,
        level: '优秀' as ScoreLevel,
        allIssues: [],
        suggestions: ['病历质量良好，未发现明显问题。'],
      };

      const htmlGenerator = new HTMLReportGenerator();
      const html = htmlGenerator.generate(emptyResult);

      expect(html).toContain('100'); // 满分
      expect(html).toContain('优秀');
      expect(html).not.toContain('发现的问题');
    });
  });
});
