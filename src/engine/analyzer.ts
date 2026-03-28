/**
 * 病历分析引擎
 * 负责将病历文本分解为多个检查维度，调用LLM并行分析，汇总结果
 */

import { LLMService, Message, getLLMService } from '../llm/service';
import { getPromptManager, PromptManager } from '../prompts/manager';
import {
  getPromptValidator,
  PromptValidator,
  ConsistencyResult,
  CompletenessResult,
  TemporalLogicResult,
  ContradictionResult,
  ScoreResult,
} from '../prompts/validator';
import { AnalysisDimension, ScoreLevel, IssueSeverity } from '../prompts/types';

/**
 * 问题接口
 */
export interface Issue {
  dimension: AnalysisDimension;
  category: string;
  description: string;
  position?: string;
  position1?: string;
  position2?: string;
  severity: IssueSeverity;
}

/**
 * 维度分析结果
 */
export interface DimensionAnalysis {
  dimension: AnalysisDimension;
  score: number;
  issues: Issue[];
  summary: string;
  rawResult?: unknown;
}

/**
 * 分析上下文
 */
export interface AnalysisContext {
  noteId?: string;
  previousText?: string;
  focusDimensions?: AnalysisDimension[];
}

/**
 * 病历分析结果
 */
export interface AnalysisResult {
  noteId?: string;
  timestamp: number;
  consistency: DimensionAnalysis;
  completeness: DimensionAnalysis;
  temporalLogic: DimensionAnalysis;
  contradiction: DimensionAnalysis;
  overallScore: number;
  level: ScoreLevel;
  allIssues: Issue[];
  suggestions: string[];
  rawResults?: {
    consistency?: ConsistencyResult;
    completeness?: CompletenessResult;
    temporalLogic?: TemporalLogicResult;
    contradiction?: ContradictionResult;
    score?: ScoreResult;
  };
}

/**
 * 分析器选项
 */
export interface AnalyzerOptions {
  llmService?: LLMService;
  promptManager?: PromptManager;
  validator?: PromptValidator;
  enableParallel?: boolean;
}

/**
 * 病历分析器类
 */
export class NoteAnalyzer {
  private llmService: LLMService;
  private promptManager: PromptManager;
  private validator: PromptValidator;
  private enableParallel: boolean;
  private static instance: NoteAnalyzer | null = null;

  constructor(options: AnalyzerOptions = {}) {
    this.llmService = options.llmService || getLLMService();
    this.promptManager = options.promptManager || getPromptManager();
    this.validator = options.validator || getPromptValidator();
    this.enableParallel = options.enableParallel ?? true;
  }

  /**
   * 获取单例实例
   */
  public static getInstance(options?: AnalyzerOptions): NoteAnalyzer {
    if (!NoteAnalyzer.instance) {
      NoteAnalyzer.instance = new NoteAnalyzer(options);
    }
    return NoteAnalyzer.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    NoteAnalyzer.instance = null;
  }

  /**
   * 分析病历片段（核心方法）
   * @param text 病历文本
   * @param context 分析上下文
   * @returns 完整的分析结果
   */
  public async analyzeFragment(
    text: string,
    context: AnalysisContext = {}
  ): Promise<AnalysisResult> {
    const startTime = Date.now();

    // 并行或串行执行各维度分析
    let consistency: DimensionAnalysis;
    let completeness: DimensionAnalysis;
    let temporalLogic: DimensionAnalysis;
    let contradiction: DimensionAnalysis;

    if (this.enableParallel) {
      // 并行分析所有维度
      const results = await Promise.all([
        this.checkConsistency(text),
        this.checkCompleteness(text),
        this.checkTemporalLogic(text),
        this.checkContradictions(text),
      ]);
      [consistency, completeness, temporalLogic, contradiction] = results;
    } else {
      // 串行分析
      consistency = await this.checkConsistency(text);
      completeness = await this.checkCompleteness(text);
      temporalLogic = await this.checkTemporalLogic(text);
      contradiction = await this.checkContradictions(text);
    }

    // 汇总所有问题
    const allIssues: Issue[] = [
      ...consistency.issues,
      ...completeness.issues,
      ...temporalLogic.issues,
      ...contradiction.issues,
    ];

    // 计算综合评分
    const overallScore = this.calculateOverallScore({
      consistency: consistency.score,
      completeness: completeness.score,
      temporalLogic: temporalLogic.score,
      contradiction: contradiction.score,
    });

    // 获取评分等级
    const level = this.promptManager.getScoreLevel(overallScore);

    // 生成整改建议
    const suggestions = this.generateSuggestions(allIssues, overallScore);

    return {
      noteId: context.noteId,
      timestamp: Date.now(),
      consistency,
      completeness,
      temporalLogic,
      contradiction,
      overallScore,
      level,
      allIssues,
      suggestions,
      rawResults: {
        consistency: consistency.rawResult as ConsistencyResult | undefined,
        completeness: completeness.rawResult as CompletenessResult | undefined,
        temporalLogic: temporalLogic.rawResult as TemporalLogicResult | undefined,
        contradiction: contradiction.rawResult as ContradictionResult | undefined,
      },
    };
  }

  /**
   * 一致性检查
   */
  public async checkConsistency(text: string): Promise<DimensionAnalysis> {
    const messages = this.promptManager.buildMessages('consistency', text);

    try {
      const response = await this.llmService.chat(messages);
      const result = this.validator.validateAndParse(response);

      if (result.type !== 'consistency') {
        throw new Error(`期望一致性分析结果，实际为 ${result.type}`);
      }

      const consistencyResult = result as ConsistencyResult;

      return {
        dimension: 'consistency',
        score: consistencyResult.score,
        issues: consistencyResult.issues.map(issue => ({
          dimension: 'consistency' as AnalysisDimension,
          category: issue.category,
          description: issue.description,
          position: issue.position,
          severity: issue.severity,
        })),
        summary: consistencyResult.summary,
        rawResult: consistencyResult,
      };
    } catch (error) {
      console.error('一致性检查失败:', error);
      return {
        dimension: 'consistency',
        score: 0,
        issues: [],
        summary: `一致性检查失败: ${(error as Error).message}`,
      };
    }
  }

  /**
   * 完整性检查
   */
  public async checkCompleteness(text: string): Promise<DimensionAnalysis> {
    const messages = this.promptManager.buildMessages('completeness', text);

    try {
      const response = await this.llmService.chat(messages);
      const result = this.validator.validateAndParse(response);

      if (result.type !== 'completeness') {
        throw new Error(`期望完整性分析结果，实际为 ${result.type}`);
      }

      const completenessResult = result as CompletenessResult;

      return {
        dimension: 'completeness',
        score: completenessResult.score,
        issues: completenessResult.issues.map(issue => ({
          dimension: 'completeness' as AnalysisDimension,
          category: issue.category,
          description: issue.description,
          position: issue.position,
          severity: issue.severity,
        })),
        summary: completenessResult.summary,
        rawResult: completenessResult,
      };
    } catch (error) {
      console.error('完整性检查失败:', error);
      return {
        dimension: 'completeness',
        score: 0,
        issues: [],
        summary: `完整性检查失败: ${(error as Error).message}`,
      };
    }
  }

  /**
   * 时间逻辑检查
   */
  public async checkTemporalLogic(text: string): Promise<DimensionAnalysis> {
    const messages = this.promptManager.buildMessages('temporalLogic', text);

    try {
      const response = await this.llmService.chat(messages);
      const result = this.validator.validateAndParse(response);

      if (result.type !== 'temporal_logic') {
        throw new Error(`期望时间逻辑分析结果，实际为 ${result.type}`);
      }

      const temporalResult = result as TemporalLogicResult;

      return {
        dimension: 'temporalLogic',
        score: temporalResult.score,
        issues: temporalResult.issues.map(issue => ({
          dimension: 'temporalLogic' as AnalysisDimension,
          category: issue.category,
          description: issue.description,
          position: issue.position,
          severity: issue.severity,
        })),
        summary: temporalResult.summary,
        rawResult: temporalResult,
      };
    } catch (error) {
      console.error('时间逻辑检查失败:', error);
      return {
        dimension: 'temporalLogic',
        score: 0,
        issues: [],
        summary: `时间逻辑检查失败: ${(error as Error).message}`,
      };
    }
  }

  /**
   * 矛盾检查
   */
  public async checkContradictions(text: string): Promise<DimensionAnalysis> {
    const messages = this.promptManager.buildMessages('contradiction', text);

    try {
      const response = await this.llmService.chat(messages);
      const result = this.validator.validateAndParse(response);

      if (result.type !== 'contradiction') {
        throw new Error(`期望矛盾分析结果，实际为 ${result.type}`);
      }

      const contradictionResult = result as ContradictionResult;

      return {
        dimension: 'contradiction',
        score: contradictionResult.score,
        issues: contradictionResult.issues.map(issue => ({
          dimension: 'contradiction' as AnalysisDimension,
          category: issue.category,
          description: issue.description,
          position1: issue.position1,
          position2: issue.position2,
          severity: issue.severity,
        })),
        summary: contradictionResult.summary,
        rawResult: contradictionResult,
      };
    } catch (error) {
      console.error('矛盾检查失败:', error);
      return {
        dimension: 'contradiction',
        score: 0,
        issues: [],
        summary: `矛盾检查失败: ${(error as Error).message}`,
      };
    }
  }

  /**
   * 计算综合可信度评分
   */
  public calculateOverallScore(scores: {
    consistency: number;
    completeness: number;
    temporalLogic: number;
    contradiction: number;
  }): number {
    return this.promptManager.calculateOverallScore({
      consistency: scores.consistency,
      completeness: scores.completeness,
      temporalLogic: scores.temporalLogic,
      contradiction: scores.contradiction,
      overall: 0, // 会被calculateOverallScore忽略
    });
  }

  /**
   * 生成整改建议
   */
  private generateSuggestions(issues: Issue[], overallScore: number): string[] {
    if (issues.length === 0) {
      return ['病历质量良好，未发现明显问题。'];
    }

    const suggestions: string[] = [];

    // 按严重程度分组
    const highSeverity = issues.filter(i => i.severity === 'high');
    const mediumSeverity = issues.filter(i => i.severity === 'medium');
    const lowSeverity = issues.filter(i => i.severity === 'low');

    // 高优先级问题建议
    if (highSeverity.length > 0) {
      suggestions.push(
        `⚠️ 优先处理 ${highSeverity.length} 个高优先级问题：${highSeverity.map(i => i.description).join('；')}`
      );
    }

    // 按维度汇总问题
    const dimensionGroups = this.groupIssuesByDimension(issues);

    for (const [dimension, dimIssues] of Object.entries(dimensionGroups)) {
      if (dimIssues.length > 0) {
        const dimensionName = this.getDimensionName(dimension as AnalysisDimension);
        const categories = [...new Set(dimIssues.map(i => i.category))];
        suggestions.push(`${dimensionName}维度发现 ${dimIssues.length} 个问题，主要涉及：${categories.join('、')}`);
      }
    }

    // 如果评分较低，给出总体建议
    if (overallScore < 60) {
      suggestions.push('建议对病历进行全面复核，重点关注上述高优先级问题。');
    } else if (overallScore < 75) {
      suggestions.push('建议针对上述问题进行整改，提升病历质量。');
    } else {
      suggestions.push('病历整体质量良好，建议针对上述问题进行局部优化。');
    }

    return suggestions;
  }

  /**
   * 按维度分组问题
   */
  private groupIssuesByDimension(issues: Issue[]): Record<AnalysisDimension, Issue[]> {
    return issues.reduce((acc, issue) => {
      if (!acc[issue.dimension]) {
        acc[issue.dimension] = [];
      }
      acc[issue.dimension].push(issue);
      return acc;
    }, {} as Record<AnalysisDimension, Issue[]>);
  }

  /**
   * 获取维度名称
   */
  private getDimensionName(dimension: AnalysisDimension): string {
    const names: Record<AnalysisDimension, string> = {
      consistency: '一致性',
      completeness: '完整性',
      temporalLogic: '时间逻辑',
      contradiction: '矛盾检测',
      overall: '综合',
    };
    return names[dimension] || dimension;
  }

  /**
   * 获取分析器统计信息
   */
  public getStats(): { enableParallel: boolean } {
    return {
      enableParallel: this.enableParallel,
    };
  }
}

// 导出单例获取函数
let analyzerInstance: NoteAnalyzer | null = null;

export function getNoteAnalyzer(options?: AnalyzerOptions): NoteAnalyzer {
  if (!analyzerInstance) {
    analyzerInstance = NoteAnalyzer.getInstance(options);
  }
  return analyzerInstance;
}

export function resetNoteAnalyzer(): void {
  analyzerInstance = null;
  NoteAnalyzer.resetInstance();
}