/**
 * 导出功能测试
 * 测试报告生成器的各种格式输出
 */

import { generateReport } from '../src/reports/generator';
import { AnalysisResult } from '../src/engine/analyzer';

describe('导出功能测试', () => {
  const mockAnalysisResult: AnalysisResult = {
    noteId: 'test-note-001',
    timestamp: Date.now(),
    consistency: {
      dimension: 'consistency',
      score: 85,
      issues: [],
      summary: '一致性检查通过',
    },
    completeness: {
      dimension: 'completeness',
      score: 80,
      issues: [],
      summary: '完整性良好',
    },
    temporalLogic: {
      dimension: 'temporalLogic',
      score: 90,
      issues: [],
      summary: '时间逻辑正确',
    },
    contradiction: {
      dimension: 'contradiction',
      score: 75,
      issues: [
        {
          dimension: 'contradiction',
          category: '诊断矛盾',
          description: '入院诊断与出院诊断存在矛盾',
          position1: '入院记录',
          position2: '出院小结',
          severity: 'high',
        },
      ],
      summary: '发现1个矛盾',
    },
    overallScore: 82,
    level: '良好',
    allIssues: [
      {
        dimension: 'contradiction',
        category: '诊断矛盾',
        description: '入院诊断与出院诊断存在矛盾',
        position1: '入院记录',
        position2: '出院小结',
        severity: 'high',
      },
    ],
    suggestions: [
      '⚠️ 优先处理 1 个高优先级问题：入院诊断与出院诊断存在矛盾',
      '矛盾检测维度发现 1 个问题，主要涉及：诊断矛盾',
      '病历整体质量良好，建议针对上述问题进行局部优化。',
    ],
  };

  describe('Markdown 报告生成', () => {
    it('should generate valid markdown report', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toBeTruthy();
      expect(typeof report).toBe('string');
      expect(report.length).toBeGreaterThan(0);
    });

    it('should contain report title', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toContain('# 📋 病历实时自审报告');
    });

    it('should contain overall score', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toContain('**82**');
      expect(report).toContain('良好');
    });

    it('should contain issue count', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toContain('🔴 高优先级：1项');
    });

    it('should contain suggestions', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toContain('## 💡 整改建议');
    });

    it('should contain all required sections', () => {
      const report = generateReport(mockAnalysisResult, 'markdown');

      expect(report).toContain('## 基本信息');
      expect(report).toContain('## 综合评分');
      expect(report).toContain('## 各维度评分');
      expect(report).toContain('## 发现的问题');
      expect(report).toContain('## 💡 整改建议');
      expect(report).toContain('*本报告由病历实时自审对话系统自动生成');
    });
  });

  describe('JSON 报告生成', () => {
    it('should generate valid JSON report', () => {
      const report = generateReport(mockAnalysisResult, 'json');

      expect(report).toBeTruthy();
      expect(typeof report).toBe('string');

      // Should be valid JSON
      const parsed = JSON.parse(report);
      expect(parsed).toBeTruthy();
    });

    it('should contain correct metadata', () => {
      const report = generateReport(mockAnalysisResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.metadata.totalIssues).toBe(1);
      expect(parsed.metadata.issueSeverity.high).toBe(1);
      expect(parsed.metadata.issueSeverity.medium).toBe(0);
      expect(parsed.metadata.issueSeverity.low).toBe(0);
    });

    it('should contain overall score', () => {
      const report = generateReport(mockAnalysisResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.overall.score).toBe(82);
      expect(parsed.overall.level).toBe('良好');
    });

    it('should contain issues array', () => {
      const report = generateReport(mockAnalysisResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.issues).toBeInstanceOf(Array);
      expect(parsed.issues.length).toBe(1);
      expect(parsed.issues[0].dimension).toBe('contradiction');
      expect(parsed.issues[0].severity).toBe('high');
    });

    it('should contain suggestions array', () => {
      const report = generateReport(mockAnalysisResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.suggestions).toBeInstanceOf(Array);
      expect(parsed.suggestions.length).toBeGreaterThan(0);
    });

    it('should contain report version and generatedAt', () => {
      const report = generateReport(mockAnalysisResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.report.version).toBe('1.0');
      expect(parsed.report.generatedAt).toBeTruthy();
    });
  });

  describe('HTML 报告生成', () => {
    it('should generate valid HTML report', () => {
      const report = generateReport(mockAnalysisResult, 'html');

      expect(report).toBeTruthy();
      expect(typeof report).toBe('string');
      expect(report.length).toBeGreaterThan(0);
    });

    it('should contain HTML doctype and structure', () => {
      const report = generateReport(mockAnalysisResult, 'html');

      expect(report).toContain('<!DOCTYPE html>');
      expect(report).toContain('<html');
      expect(report).toContain('</html>');
    });

    it('should contain report title', () => {
      const report = generateReport(mockAnalysisResult, 'html');

      expect(report).toContain('病历自审报告');
    });

    it('should contain score information', () => {
      const report = generateReport(mockAnalysisResult, 'html');

      expect(report).toContain('82');
      expect(report).toContain('良好');
    });
  });

  describe('空结果处理', () => {
    const emptyResult: AnalysisResult = {
      noteId: undefined,
      timestamp: Date.now(),
      consistency: {
        dimension: 'consistency',
        score: 0,
        issues: [],
        summary: '',
      },
      completeness: {
        dimension: 'completeness',
        score: 0,
        issues: [],
        summary: '',
      },
      temporalLogic: {
        dimension: 'temporalLogic',
        score: 0,
        issues: [],
        summary: '',
      },
      contradiction: {
        dimension: 'contradiction',
        score: 0,
        issues: [],
        summary: '',
      },
      overallScore: 0,
      level: '需改进',
      allIssues: [],
      suggestions: [],
    };

    it('should handle empty result for markdown', () => {
      const report = generateReport(emptyResult, 'markdown');

      expect(report).toBeTruthy();
      expect(report).toContain('# 📋 病历实时自审报告');
      expect(report).toContain('🔴 高优先级：0项');
    });

    it('should handle empty result for JSON', () => {
      const report = generateReport(emptyResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.metadata.totalIssues).toBe(0);
      expect(parsed.metadata.issueSeverity.high).toBe(0);
    });

    it('should handle empty result for HTML', () => {
      const report = generateReport(emptyResult, 'html');

      expect(report).toBeTruthy();
      expect(report).toContain('<!DOCTYPE html>');
    });
  });

  describe('评分边界情况', () => {
    it('should handle excellent score (>=90)', () => {
      const excellentResult: AnalysisResult = {
        ...mockAnalysisResult,
        overallScore: 95,
        level: '优秀',
        allIssues: [],
        suggestions: ['病历质量优秀，未发现明显问题。'],
      };

      const report = generateReport(excellentResult, 'markdown');
      expect(report).toContain('95');
      expect(report).toContain('优秀');
      expect(report).toContain('✅'); // 优秀emoji
    });

    it('should handle poor score (<60)', () => {
      const poorResult: AnalysisResult = {
        ...mockAnalysisResult,
        overallScore: 45,
        level: '需改进',
        allIssues: [
          {
            dimension: 'consistency',
            category: '一致性错误',
            description: '多处描述不一致',
            severity: 'high',
          },
        ],
        suggestions: ['病历质量较差，建议全面复核。'],
      };

      const report = generateReport(poorResult, 'markdown');
      expect(report).toContain('45');
      expect(report).toContain('需改进');
      expect(report).toContain('❌'); // 差评emoji
    });
  });

  describe('多问题报告', () => {
    const multiIssueResult: AnalysisResult = {
      ...mockAnalysisResult,
      allIssues: [
        {
          dimension: 'consistency',
          category: '信息不一致',
          description: '体温记录与护理记录不一致',
          severity: 'high',
        },
        {
          dimension: 'completeness',
          category: '缺失项',
          description: '缺少过敏史记录',
          severity: 'medium',
        },
        {
          dimension: 'temporalLogic',
          category: '时间错误',
          description: '入院时间早于出生时间',
          severity: 'high',
        },
        {
          dimension: 'contradiction',
          category: '诊断矛盾',
          description: '既往史描述前后矛盾',
          severity: 'low',
        },
      ],
      suggestions: [
        '⚠️ 优先处理 2 个高优先级问题',
        '建议针对上述问题进行整改',
      ],
    };

    it('should correctly count severity levels', () => {
      const report = generateReport(multiIssueResult, 'json');
      const parsed = JSON.parse(report);

      expect(parsed.metadata.totalIssues).toBe(4);
      expect(parsed.metadata.issueSeverity.high).toBe(2);
      expect(parsed.metadata.issueSeverity.medium).toBe(1);
      expect(parsed.metadata.issueSeverity.low).toBe(1);
    });

    it('should display all issues in markdown', () => {
      const report = generateReport(multiIssueResult, 'markdown');

      expect(report).toContain('🔴 高优先级：2项');
      expect(report).toContain('🟡 中优先级：1项');
      expect(report).toContain('🟢 低优先级：1项');
    });
  });
});