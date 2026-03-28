/**
 * 病历可信度评分算法
 * 实现多维度评分算法：一致性得分、完整性得分、时间逻辑得分、矛盾扣分，综合计算总分（0-100）
 */

import { Issue, DimensionAnalysis } from './analyzer';
import { IssueSeverity, ScoreLevel, AnalysisDimension } from '../prompts/types';

/**
 * 评分权重配置接口
 */
export interface ScoreWeights {
  consistencyWeight: number;   // 一致性权重
  completenessWeight: number; // 完整性权重
  temporalLogicWeight: number; // 时间逻辑权重
  contradictionPenaltyWeight: number; // 矛盾扣分权重
  highSeverityPenalty: number; // 高严重程度扣分
  mediumSeverityPenalty: number; // 中严重程度扣分
  lowSeverityPenalty: number; // 低严重程度扣分
}

/**
 * 维度评分结果
 */
export interface DimensionScoreResult {
  baseScore: number;      // 基础分（0-100）
  penalty: number;         // 扣分
  finalScore: number;     // 最终分（0-100）
  issueCount: number;     // 问题数量
  highCount: number;      // 高优先级问题数
  mediumCount: number;    // 中优先级问题数
  lowCount: number;       // 低优先级问题数
}

/**
 * 综合评分结果
 */
export interface OverallScoreResult {
  score: number;           // 综合评分（0-100）
  level: ScoreLevel;        // 评分等级
  color: string;           // 评分颜色
  breakdown: {
    consistency: DimensionScoreResult;
    completeness: DimensionScoreResult;
    temporalLogic: DimensionScoreResult;
    contradiction: DimensionScoreResult;
  };
  totalIssues: number;
  suggestions: string[];
}

/**
 * 默认评分权重
 */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  consistencyWeight: 0.30,       // 一致性权重 30%
  completenessWeight: 0.30,       // 完整性权重 30%
  temporalLogicWeight: 0.20,     // 时间逻辑权重 20%
  contradictionPenaltyWeight: 0.20, // 矛盾扣分权重 20%
  highSeverityPenalty: 15,        // 高优先级扣15分
  mediumSeverityPenalty: 8,       // 中优先级扣8分
  lowSeverityPenalty: 3,          // 低优先级扣3分
};

/**
 * 评分等级阈值
 */
const SCORE_LEVELS: { threshold: number; level: ScoreLevel; color: string }[] = [
  { threshold: 90, level: '优秀', color: '#52c41a' },   // 绿色
  { threshold: 75, level: '良好', color: '#faad14' },  // 黄色
  { threshold: 60, level: '一般', color: '#fa8c16' },  // 橙色
  { threshold: 0, level: '需改进', color: '#ff4d4f' }, // 红色
];

/**
 * 评分器类
 */
export class ScoreCalculator {
  private weights: ScoreWeights;

  constructor(weights: Partial<ScoreWeights> = {}) {
    this.weights = { ...DEFAULT_WEIGHTS, ...weights };
  }

  /**
   * 计算一致性得分
   * @param issues 一致性问题列表
   * @returns 一致性评分结果
   */
  public calculateConsistencyScore(issues: Issue[]): DimensionScoreResult {
    return this.calculateDimensionScore(issues, 'consistency');
  }

  /**
   * 计算完整性得分
   * @param issues 完整性问题列表
   * @returns 完整性评分结果
   */
  public calculateCompletenessScore(issues: Issue[]): DimensionScoreResult {
    return this.calculateDimensionScore(issues, 'completeness');
  }

  /**
   * 计算时间逻辑得分
   * @param issues 时间逻辑问题列表
   * @returns 时间逻辑评分结果
   */
  public calculateTemporalScore(issues: Issue[]): DimensionScoreResult {
    return this.calculateDimensionScore(issues, 'temporalLogic');
  }

  /**
   * 计算矛盾扣分
   * @param issues 矛盾问题列表
   * @returns 矛盾扣分结果
   */
  public calculateContradictionPenalty(issues: Issue[]): DimensionScoreResult {
    return this.calculateDimensionScore(issues, 'contradiction');
  }

  /**
   * 通用维度评分计算
   */
  private calculateDimensionScore(issues: Issue[], dimension: AnalysisDimension): DimensionScoreResult {
    const dimensionIssues = issues.filter(issue => issue.dimension === dimension);

    const highCount = dimensionIssues.filter(i => i.severity === 'high').length;
    const mediumCount = dimensionIssues.filter(i => i.severity === 'medium').length;
    const lowCount = dimensionIssues.filter(i => i.severity === 'low').length;

    // 计算扣分
    const penalty =
      highCount * this.weights.highSeverityPenalty +
      mediumCount * this.weights.mediumSeverityPenalty +
      lowCount * this.weights.lowSeverityPenalty;

    // 基础分100，扣完为止
    const baseScore = 100;
    const finalScore = Math.max(0, baseScore - penalty);

    return {
      baseScore,
      penalty,
      finalScore,
      issueCount: dimensionIssues.length,
      highCount,
      mediumCount,
      lowCount,
    };
  }

  /**
   * 计算综合评分
   * @param dimensionResults 各维度评分结果
   * @returns 综合评分结果
   */
  public calculateOverallScore(dimensionResults: {
    consistency: DimensionScoreResult;
    completeness: DimensionScoreResult;
    temporalLogic: DimensionScoreResult;
    contradiction: DimensionScoreResult;
  }): OverallScoreResult {
    // 加权计算综合得分
    const weightedScore =
      dimensionResults.consistency.finalScore * this.weights.consistencyWeight +
      dimensionResults.completeness.finalScore * this.weights.completenessWeight +
      dimensionResults.temporalLogic.finalScore * this.weights.temporalLogicWeight +
      dimensionResults.contradiction.finalScore * this.weights.contradictionPenaltyWeight;

    const score = Math.round(weightedScore);
    const level = this.getScoreLevel(score);
    const color = this.getScoreColor(score);

    // 计算总问题数
    const totalIssues =
      dimensionResults.consistency.issueCount +
      dimensionResults.completeness.issueCount +
      dimensionResults.temporalLogic.issueCount +
      dimensionResults.contradiction.issueCount;

    // 生成建议
    const suggestions = this.generateSuggestions(dimensionResults, score);

    return {
      score,
      level,
      color,
      breakdown: dimensionResults,
      totalIssues,
      suggestions,
    };
  }

  /**
   * 从DimensionAnalysis计算综合评分
   */
  public calculateOverallScoreFromAnalysis(analysis: {
    consistency: DimensionAnalysis;
    completeness: DimensionAnalysis;
    temporalLogic: DimensionAnalysis;
    contradiction: DimensionAnalysis;
  }): OverallScoreResult {
    const dimensionResults = {
      consistency: this.calculateConsistencyScore(analysis.consistency.issues),
      completeness: this.calculateCompletenessScore(analysis.completeness.issues),
      temporalLogic: this.calculateTemporalScore(analysis.temporalLogic.issues),
      contradiction: this.calculateContradictionPenalty(analysis.contradiction.issues),
    };

    return this.calculateOverallScore(dimensionResults);
  }

  /**
   * 获取评分等级
   * @param score 评分（0-100）
   * @returns 评分等级
   */
  public getScoreLevel(score: number): ScoreLevel {
    for (const levelInfo of SCORE_LEVELS) {
      if (score >= levelInfo.threshold) {
        return levelInfo.level;
      }
    }
    return '需改进';
  }

  /**
   * 获取评分颜色
   * @param score 评分（0-100）
   * @returns 颜色值（十六进制）
   */
  public getScoreColor(score: number): string {
    for (const levelInfo of SCORE_LEVELS) {
      if (score >= levelInfo.threshold) {
        return levelInfo.color;
      }
    }
    return '#ff4d4f'; // 红色
  }

  /**
   * 生成整改建议
   */
  private generateSuggestions(
    dimensionResults: {
      consistency: DimensionScoreResult;
      completeness: DimensionScoreResult;
      temporalLogic: DimensionScoreResult;
      contradiction: DimensionScoreResult;
    },
    overallScore: number
  ): string[] {
    const suggestions: string[] = [];

    // 检查各维度问题
    if (dimensionResults.contradiction.highCount > 0) {
      suggestions.push(`⚠️ 发现 ${dimensionResults.contradiction.highCount} 个高优先级矛盾问题，需要立即处理`);
    }

    if (dimensionResults.consistency.highCount > 0) {
      suggestions.push(`⚠️ 发现 ${dimensionResults.consistency.highCount} 个高优先级一致性问题，需要重点关注`);
    }

    if (dimensionResults.temporalLogic.issueCount > 0) {
      suggestions.push(`⏱️ 时间逻辑存在 ${dimensionResults.temporalLogic.issueCount} 处异常，请核实时间线`);
    }

    if (dimensionResults.completeness.issueCount > 0) {
      suggestions.push(`📋 完整性方面有 ${dimensionResults.completeness.issueCount} 处缺失，建议补充`);
    }

    // 总体建议
    if (overallScore >= 90) {
      suggestions.push('病历质量优秀，继续保持');
    } else if (overallScore >= 75) {
      suggestions.push('病历质量良好，建议针对上述问题进行局部优化');
    } else if (overallScore >= 60) {
      suggestions.push('病历质量一般，建议针对上述问题进行整改');
    } else {
      suggestions.push('病历质量需改进，建议进行全面复核和整改');
    }

    return suggestions;
  }

  /**
   * 更新权重配置
   */
  public updateWeights(newWeights: Partial<ScoreWeights>): void {
    this.weights = { ...this.weights, ...newWeights };
  }

  /**
   * 获取当前权重配置
   */
  public getWeights(): ScoreWeights {
    return { ...this.weights };
  }

  /**
   * 重置为默认权重
   */
  public resetWeights(): void {
    this.weights = { ...DEFAULT_WEIGHTS };
  }
}

// 单例实例
let scorerInstance: ScoreCalculator | null = null;

/**
 * 获取评分器单例
 */
export function getScoreCalculator(weights?: Partial<ScoreWeights>): ScoreCalculator {
  if (!scorerInstance) {
    scorerInstance = new ScoreCalculator(weights);
  }
  return scorerInstance;
}

/**
 * 重置评分器单例
 */
export function resetScoreCalculator(): void {
  scorerInstance = null;
}

