/**
 * 报告生成模块
 * 支持HTML、Markdown、JSON格式的报告输出
 */

import { AnalysisResult, Issue } from '../engine/analyzer';
import {
  Report,
  ReportIssue,
  ReportSuggestion,
  ReportMetadata,
  DimensionScore,
  ReportConfig,
  ReportFormat,
} from './types';

/**
 * 报告生成器基类
 */
export abstract class ReportGenerator {
  protected config: ReportConfig;

  constructor(config: ReportConfig = {}) {
    this.config = {
      includeRawResults: false,
      includeSuggestions: true,
      includeMetadata: true,
      maxIssues: 100,
      ...config,
    };
  }

  /**
   * 从分析结果生成报告
   */
  public abstract generate(analysisResult: AnalysisResult): string;

  /**
   * 将Issue转换为ReportIssue
   */
  protected convertIssue(issue: Issue): ReportIssue {
    return {
      dimension: issue.dimension,
      category: issue.category,
      description: issue.description,
      position: issue.position,
      position1: issue.position1,
      position2: issue.position2,
      severity: issue.severity,
    };
  }

  /**
   * 从分析结果提取维度评分
   */
  protected extractDimensionScores(analysisResult: AnalysisResult): DimensionScore[] {
    return [
      {
        dimension: 'consistency',
        score: analysisResult.consistency.score,
        summary: analysisResult.consistency.summary,
        issueCount: analysisResult.consistency.issues.length,
      },
      {
        dimension: 'completeness',
        score: analysisResult.completeness.score,
        summary: analysisResult.completeness.summary,
        issueCount: analysisResult.completeness.issues.length,
      },
      {
        dimension: 'temporalLogic',
        score: analysisResult.temporalLogic.score,
        summary: analysisResult.temporalLogic.summary,
        issueCount: analysisResult.temporalLogic.issues.length,
      },
      {
        dimension: 'contradiction',
        score: analysisResult.contradiction.score,
        summary: analysisResult.contradiction.summary,
        issueCount: analysisResult.contradiction.issues.length,
      },
    ];
  }

  /**
   * 生成报告元数据
   */
  protected generateMetadata(analysisResult: AnalysisResult): ReportMetadata {
    const issues = analysisResult.allIssues;
    return {
      noteId: analysisResult.noteId,
      generatedAt: new Date(),
      totalIssues: issues.length,
      highSeverityCount: issues.filter(i => i.severity === 'high').length,
      mediumSeverityCount: issues.filter(i => i.severity === 'medium').length,
      lowSeverityCount: issues.filter(i => i.severity === 'low').length,
    };
  }

  /**
   * 生成建议列表
   */
  protected generateSuggestions(analysisResult: AnalysisResult): ReportSuggestion[] {
    return analysisResult.suggestions.map((text, index) => {
      let priority: 'high' | 'medium' | 'low' = 'medium';
      if (text.includes('高优先级') || text.includes('优先处理')) {
        priority = 'high';
      } else if (text.includes('整体质量良好') || text.includes('局部优化')) {
        priority = 'low';
      }
      return { text, priority };
    });
  }

  /**
   * 构建完整的报告对象
   */
  protected buildReport(analysisResult: AnalysisResult): Report {
    const issues = analysisResult.allIssues.slice(0, this.config.maxIssues);
    return {
      metadata: this.generateMetadata(analysisResult),
      overallScore: analysisResult.overallScore,
      level: analysisResult.level,
      dimensionScores: this.extractDimensionScores(analysisResult),
      issues: issues.map(i => this.convertIssue(i)),
      suggestions: this.config.includeSuggestions ? this.generateSuggestions(analysisResult) : [],
    };
  }
}

/**
 * HTML报告生成器
 */
export class HTMLReportGenerator extends ReportGenerator {
  public generate(analysisResult: AnalysisResult): string {
    const report = this.buildReport(analysisResult);
    return this.generateHTML(report);
  }

  private generateHTML(report: Report): string {
    const { metadata, overallScore, level, dimensionScores, issues, suggestions } = report;

    const scoreColor = this.getScoreColor(overallScore);
    const scoreLevelClass = this.getScoreLevelClass(level);

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>病历自审报告 - ${metadata.noteId || '未命名'}</title>
  <link rel="stylesheet" href="/reports/style.css">
</head>
<body>
  <div class="report-container">
    <header class="report-header">
      <h1>📋 病历实时自审报告</h1>
      <div class="report-meta">
        <span>生成时间：${metadata.generatedAt.toLocaleString('zh-CN')}</span>
        ${metadata.noteId ? `<span>病历ID：${metadata.noteId}</span>` : ''}
      </div>
    </header>

    <section class="score-overview">
      <div class="overall-score ${scoreLevelClass}">
        <div class="score-value" style="color: ${scoreColor}">${overallScore}</div>
        <div class="score-label">综合可信度评分</div>
        <div class="score-level">${level}</div>
      </div>
      <div class="issue-summary">
        <div class="summary-item high">
          <span class="count">${metadata.highSeverityCount}</span>
          <span class="label">高优先级问题</span>
        </div>
        <div class="summary-item medium">
          <span class="count">${metadata.mediumSeverityCount}</span>
          <span class="label">中优先级问题</span>
        </div>
        <div class="summary-item low">
          <span class="count">${metadata.lowSeverityCount}</span>
          <span class="label">低优先级问题</span>
        </div>
      </div>
    </section>

    <section class="dimension-scores">
      <h2>📊 各维度评分</h2>
      <div class="dimensions-grid">
        ${dimensionScores.map(d => this.renderDimensionCard(d, scoreColor)).join('')}
      </div>
    </section>

    ${issues.length > 0 ? `
    <section class="issues-section">
      <h2>⚠️ 发现的问题（${issues.length}项）</h2>
      <div class="issues-list">
        ${issues.map((issue, index) => this.renderIssueCard(issue, index + 1)).join('')}
      </div>
    </section>
    ` : ''}

    ${suggestions.length > 0 ? `
    <section class="suggestions-section">
      <h2>💡 整改建议</h2>
      <ul class="suggestions-list">
        ${suggestions.map(s => this.renderSuggestion(s)).join('')}
      </ul>
    </section>
    ` : ''}

    <footer class="report-footer">
      <p>本报告由病历实时自审对话系统自动生成，仅供参考</p>
    </footer>
  </div>
</body>
</html>`;
  }

  private renderDimensionCard(dimension: DimensionScore, referenceColor: string): string {
    const color = this.getScoreColor(dimension.score);
    const levelClass = this.getScoreLevelClass(this.getScoreLevel(dimension.score));
    const dimensionName = this.getDimensionName(dimension.dimension);

    return `
    <div class="dimension-card ${levelClass}">
      <div class="dimension-name">${dimensionName}</div>
      <div class="dimension-score" style="color: ${color}">${dimension.score}</div>
      <div class="dimension-summary">${dimension.summary}</div>
      <div class="dimension-issues">${dimension.issueCount}个问题</div>
    </div>`;
  }

  private renderIssueCard(issue: ReportIssue, index: number): string {
    const severityClass = issue.severity;
    const severityLabel = { high: '高', medium: '中', low: '低' }[issue.severity];
    const dimensionName = this.getDimensionName(issue.dimension);

    let positionInfo = '';
    if (issue.position) {
      positionInfo = `<span class="issue-position">位置：${issue.position}</span>`;
    } else if (issue.position1 && issue.position2) {
      positionInfo = `<span class="issue-position">矛盾位置：${issue.position1} ↔ ${issue.position2}</span>`;
    }

    return `
    <div class="issue-card ${severityClass}">
      <div class="issue-header">
        <span class="issue-index">#${index}</span>
        <span class="issue-severity ${severityClass}">${severityLabel}优先级</span>
        <span class="issue-dimension">${dimensionName}</span>
        <span class="issue-category">${issue.category}</span>
      </div>
      <div class="issue-description">${issue.description}</div>
      ${positionInfo ? `<div class="issue-position-info">${positionInfo}</div>` : ''}
    </div>`;
  }

  private renderSuggestion(suggestion: ReportSuggestion): string {
    return `<li class="suggestion-item ${suggestion.priority}">${suggestion.text}</li>`;
  }

  private getDimensionName(dimension: string): string {
    const names: Record<string, string> = {
      consistency: '一致性',
      completeness: '完整性',
      temporalLogic: '时间逻辑',
      contradiction: '矛盾检测',
      overall: '综合',
    };
    return names[dimension] || dimension;
  }

  private getScoreLevel(score: number): string {
    if (score >= 90) return '优秀';
    if (score >= 75) return '良好';
    if (score >= 60) return '一般';
    return '需改进';
  }

  private getScoreLevelClass(level: string): string {
    const classes: Record<string, string> = {
      '优秀': 'excellent',
      '良好': 'good',
      '一般': 'average',
      '需改进': 'poor',
    };
    return classes[level] || 'average';
  }

  private getScoreColor(score: number): string {
    if (score >= 90) return '#10b981';
    if (score >= 75) return '#22c55e';
    if (score >= 60) return '#f59e0b';
    return '#ef4444';
  }
}

/**
 * Markdown报告生成器
 */
export class MarkdownReportGenerator extends ReportGenerator {
  public generate(analysisResult: AnalysisResult): string {
    const report = this.buildReport(analysisResult);
    return this.generateMarkdown(report);
  }

  private generateMarkdown(report: Report): string {
    const { metadata, overallScore, level, dimensionScores, issues, suggestions } = report;
    const scoreEmoji = overallScore >= 75 ? '✅' : overallScore >= 60 ? '⚠️' : '❌';

    let md = `# 📋 病历实时自审报告

## 基本信息

- **生成时间**：${metadata.generatedAt.toLocaleString('zh-CN')}
${metadata.noteId ? `- **病历ID**：${metadata.noteId}` : ''}
- **问题总数**：${metadata.totalIssues}项
  - 🔴 高优先级：${metadata.highSeverityCount}项
  - 🟡 中优先级：${metadata.mediumSeverityCount}项
  - 🟢 低优先级：${metadata.lowSeverityCount}项

## 综合评分

| 评分 | 等级 |
|------|------|
| **${overallScore}** | ${level} |

${scoreEmoji} 该病历的综合可信度评分为 **${overallScore}** 分，等级为 **${level}**。

## 各维度评分

| 维度 | 评分 | 问题数 | 说明 |
|------|------|--------|------|
${dimensionScores.map(d => `| ${this.getDimensionName(d.dimension)} | ${d.score} | ${d.issueCount} | ${d.summary} |`).join('\n')}

`;

    if (issues.length > 0) {
      md += `## 发现的问题（${issues.length}项）

`;
      issues.forEach((issue, index) => {
        const severityEmoji = { high: '🔴', medium: '🟡', low: '🟢' }[issue.severity];
        md += `### ${index + 1}. ${issue.category} ${severityEmoji}

- **维度**：${this.getDimensionName(issue.dimension)}
- **严重程度**：${issue.severity === 'high' ? '高' : issue.severity === 'medium' ? '中' : '低'}
- **问题描述**：${issue.description}
${issue.position ? `- **位置**：${issue.position}` : ''}
${issue.position1 && issue.position2 ? `- **矛盾位置**：${issue.position1} ↔ ${issue.position2}` : ''}

`;
      });
    }

    if (suggestions.length > 0) {
      md += `## 💡 整改建议

`;
      suggestions.forEach((s, index) => {
        md += `${index + 1}. ${s.text}\n`;
      });
      md += '\n';
    }

    md += `---

*本报告由病历实时自审对话系统自动生成，仅供参考*\n`;
    return md;
  }

  private getDimensionName(dimension: string): string {
    const names: Record<string, string> = {
      consistency: '一致性',
      completeness: '完整性',
      temporalLogic: '时间逻辑',
      contradiction: '矛盾检测',
      overall: '综合',
    };
    return names[dimension] || dimension;
  }
}

/**
 * JSON报告生成器
 */
export class JSONReportGenerator extends ReportGenerator {
  public generate(analysisResult: AnalysisResult): string {
    const report = this.buildReport(analysisResult);
    return this.generateJSON(report);
  }

  private generateJSON(report: Report): string {
    const output: Record<string, unknown> = {
      report: {
        version: '1.0',
        generatedAt: report.metadata.generatedAt.toISOString(),
      },
      metadata: {
        noteId: report.metadata.noteId,
        totalIssues: report.metadata.totalIssues,
        issueSeverity: {
          high: report.metadata.highSeverityCount,
          medium: report.metadata.mediumSeverityCount,
          low: report.metadata.lowSeverityCount,
        },
      },
      overall: {
        score: report.overallScore,
        level: report.level,
      },
      dimensions: report.dimensionScores.map(d => ({
        name: d.dimension,
        score: d.score,
        issueCount: d.issueCount,
        summary: d.summary,
      })),
      issues: report.issues.map(issue => ({
        dimension: issue.dimension,
        category: issue.category,
        description: issue.description,
        position: issue.position || issue.position1 || issue.position2 || null,
        positions: issue.position1 && issue.position2 ? [issue.position1, issue.position2] : null,
        severity: issue.severity,
      })),
      suggestions: report.suggestions.map(s => ({
        text: s.text,
        priority: s.priority,
      })),
    };

    return JSON.stringify(output, null, 2);
  }
}

/**
 * 统一报告生成入口
 */
export function generateReport(
  analysisResult: AnalysisResult,
  format: ReportFormat,
  config: ReportConfig = {}
): string {
  let generator: ReportGenerator;

  switch (format) {
    case 'html':
      generator = new HTMLReportGenerator(config);
      break;
    case 'markdown':
      generator = new MarkdownReportGenerator(config);
      break;
    case 'json':
      generator = new JSONReportGenerator(config);
      break;
    default:
      throw new Error(`不支持的报告格式: ${format}`);
  }

  return generator.generate(analysisResult);
}

/**
 * 根据文件扩展名推断报告格式
 */
export function getFormatFromExtension(extension: string): ReportFormat {
  const extMap: Record<string, ReportFormat> = {
    '.html': 'html',
    '.htm': 'html',
    '.md': 'markdown',
    '.markdown': 'markdown',
    '.json': 'json',
  };
  return extMap[extension.toLowerCase()] || 'markdown';
}
