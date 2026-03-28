/**
 * 报告模块类型定义
 */

import { AnalysisDimension, IssueSeverity } from '../prompts/types';

/**
 * 报告问题
 */
export interface ReportIssue {
  dimension: AnalysisDimension;
  category: string;
  description: string;
  position?: string;
  position1?: string;
  position2?: string;
  severity: IssueSeverity;
}

/**
 * 报告建议
 */
export interface ReportSuggestion {
  text: string;
  priority: 'high' | 'medium' | 'low';
}

/**
 * 维度评分
 */
export interface DimensionScore {
  dimension: AnalysisDimension;
  score: number;
  summary: string;
  issueCount: number;
}

/**
 * 报告元数据
 */
export interface ReportMetadata {
  noteId?: string;
  generatedAt: Date;
  totalIssues: number;
  highSeverityCount: number;
  mediumSeverityCount: number;
  lowSeverityCount: number;
}

/**
 * 报告配置
 */
export interface ReportConfig {
  includeRawResults?: boolean;
  includeSuggestions?: boolean;
  includeMetadata?: boolean;
  maxIssues?: number;
}

/**
 * 报告格式类型
 */
export type ReportFormat = 'html' | 'markdown' | 'json';

/**
 * 完整报告
 */
export interface Report {
  metadata: ReportMetadata;
  overallScore: number;
  level: string;
  dimensionScores: DimensionScore[];
  issues: ReportIssue[];
  suggestions: ReportSuggestion[];
}
