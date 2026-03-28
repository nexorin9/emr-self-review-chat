/**
 * 提示词输出验证器
 * 验证 LLM 返回的 JSON 格式是否符合预期
 */

import {
  AnalysisDimension,
  IssueSeverity,
  DimensionScore,
  ScoreLevel,
} from './types';

/**
 * 各维度的分析结果结构
 */
export interface ConsistencyResult {
  type: 'consistency';
  score: number;
  issues: Array<{
    category: string;
    description: string;
    position?: string;
    severity: IssueSeverity;
  }>;
  summary: string;
}

export interface CompletenessResult {
  type: 'completeness';
  score: number;
  issues: Array<{
    category: string;
    description: string;
    position?: string;
    severity: IssueSeverity;
  }>;
  summary: string;
}

export interface TemporalLogicResult {
  type: 'temporal_logic';
  score: number;
  issues: Array<{
    category: string;
    description: string;
    position?: string;
    severity: IssueSeverity;
  }>;
  summary: string;
}

export interface ContradictionResult {
  type: 'contradiction';
  score: number;
  issues: Array<{
    category: string;
    description: string;
    position1?: string;
    position2?: string;
    severity: IssueSeverity;
  }>;
  summary: string;
}

export interface ScoreResult {
  type: 'overall_score';
  overallScore: number;
  dimensions: {
    consistency: DimensionScore;
    completeness: DimensionScore;
    temporalLogic: DimensionScore;
    contradiction: DimensionScore;
  };
  level: ScoreLevel | string;
  summary: string;
  suggestions: string[];
}

export type ValidationResult =
  | ConsistencyResult
  | CompletenessResult
  | TemporalLogicResult
  | ContradictionResult
  | ScoreResult;

/**
 * 提示词输出验证器类
 */
export class PromptValidator {
  private static instance: PromptValidator | null = null;

  private constructor() {}

  /**
   * 获取单例实例
   */
  public static getInstance(): PromptValidator {
    if (!PromptValidator.instance) {
      PromptValidator.instance = new PromptValidator();
    }
    return PromptValidator.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    PromptValidator.instance = null;
  }

  /**
   * 验证是否为有效的JSON字符串
   */
  public isValidJson(str: string): boolean {
    try {
      const parsed = JSON.parse(str);
      return typeof parsed === 'object' && parsed !== null;
    } catch {
      return false;
    }
  }

  /**
   * 提取JSON内容（处理markdown代码块）
   */
  public extractJson(content: string): string {
    // 尝试从markdown代码块中提取JSON
    const jsonBlockMatch = content.match(/```(?:json)?\s*([\s\S]*?)\s*```/);
    if (jsonBlockMatch) {
      return jsonBlockMatch[1].trim();
    }

    // 尝试直接解析整个内容
    const trimmed = content.trim();
    if (this.isValidJson(trimmed)) {
      return trimmed;
    }

    // 尝试找到JSON对象的开始和结束
    const startIdx = trimmed.indexOf('{');
    const endIdx = trimmed.lastIndexOf('}');
    if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
      const potentialJson = trimmed.substring(startIdx, endIdx + 1);
      if (this.isValidJson(potentialJson)) {
        return potentialJson;
      }
    }

    throw new Error('无法从响应内容中提取有效的JSON');
  }

  /**
   * 验证一致性分析结果
   */
  public validateConsistencyResult(data: unknown): ConsistencyResult {
    if (!this.isValidJsonObject(data)) {
      throw new Error('一致性分析结果必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;

    // 验证必需字段
    this.validateField(result, 'type', 'string');
    this.validateField(result, 'score', 'number');
    this.validateField(result, 'issues', 'array');
    this.validateField(result, 'summary', 'string');

    // 验证type值
    if (result.type !== 'consistency') {
      throw new Error(`type字段必须是 "consistency"，实际为 "${result.type}"`);
    }

    // 验证score范围
    if (typeof result.score === 'number' && (result.score < 0 || result.score > 100)) {
      throw new Error(`score必须在0-100之间，实际为 ${result.score}`);
    }

    // 验证issues数组
    if (Array.isArray(result.issues)) {
      result.issues.forEach((issue, index) => {
        this.validateIssue(issue, index, ['category', 'description', 'severity']);
      });
    }

    return result as unknown as ConsistencyResult;
  }

  /**
   * 验证完整性分析结果
   */
  public validateCompletenessResult(data: unknown): CompletenessResult {
    if (!this.isValidJsonObject(data)) {
      throw new Error('完整性分析结果必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;

    this.validateField(result, 'type', 'string');
    this.validateField(result, 'score', 'number');
    this.validateField(result, 'issues', 'array');
    this.validateField(result, 'summary', 'string');

    if (result.type !== 'completeness') {
      throw new Error(`type字段必须是 "completeness"，实际为 "${result.type}"`);
    }

    if (Array.isArray(result.issues)) {
      result.issues.forEach((issue, index) => {
        this.validateIssue(issue, index, ['category', 'description', 'severity']);
      });
    }

    return result as unknown as CompletenessResult;
  }

  /**
   * 验证时间逻辑分析结果
   */
  public validateTemporalLogicResult(data: unknown): TemporalLogicResult {
    if (!this.isValidJsonObject(data)) {
      throw new Error('时间逻辑分析结果必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;

    this.validateField(result, 'type', 'string');
    this.validateField(result, 'score', 'number');
    this.validateField(result, 'issues', 'array');
    this.validateField(result, 'summary', 'string');

    if (result.type !== 'temporal_logic') {
      throw new Error(`type字段必须是 "temporal_logic"，实际为 "${result.type}"`);
    }

    if (Array.isArray(result.issues)) {
      result.issues.forEach((issue, index) => {
        this.validateIssue(issue, index, ['category', 'description', 'severity']);
      });
    }

    return result as unknown as TemporalLogicResult;
  }

  /**
   * 验证矛盾分析结果
   */
  public validateContradictionResult(data: unknown): ContradictionResult {
    if (!this.isValidJsonObject(data)) {
      throw new Error('矛盾分析结果必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;

    this.validateField(result, 'type', 'string');
    this.validateField(result, 'score', 'number');
    this.validateField(result, 'issues', 'array');
    this.validateField(result, 'summary', 'string');

    if (result.type !== 'contradiction') {
      throw new Error(`type字段必须是 "contradiction"，实际为 "${result.type}"`);
    }

    if (Array.isArray(result.issues)) {
      result.issues.forEach((issue, index) => {
        if (!this.isValidJsonObject(issue)) {
          throw new Error(`issues[${index}] 必须是有效的JSON对象`);
        }
        const issueObj = issue as Record<string, unknown>;
        this.validateField(issueObj, 'category', 'string');
        this.validateField(issueObj, 'description', 'string');
        this.validateField(issueObj, 'severity', 'string');
      });
    }

    return result as unknown as ContradictionResult;
  }

  /**
   * 验证综合评分结果
   */
  public validateScoreResult(data: unknown): ScoreResult {
    if (!this.isValidJsonObject(data)) {
      throw new Error('综合评分结果必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;

    this.validateField(result, 'type', 'string');
    this.validateField(result, 'overallScore', 'number');
    this.validateField(result, 'dimensions', 'object');
    this.validateField(result, 'level', 'string');
    this.validateField(result, 'summary', 'string');
    this.validateField(result, 'suggestions', 'array');

    if (result.type !== 'overall_score') {
      throw new Error(`type字段必须是 "overall_score"，实际为 "${result.type}"`);
    }

    // 验证overallScore范围
    if (typeof result.overallScore === 'number') {
      if (result.overallScore < 0 || result.overallScore > 100) {
        throw new Error(`overallScore必须在0-100之间，实际为 ${result.overallScore}`);
      }
    }

    // 验证dimensions
    if (typeof result.dimensions === 'object' && result.dimensions !== null) {
      const dims = result.dimensions as Record<string, unknown>;
      ['consistency', 'completeness', 'temporalLogic', 'contradiction'].forEach(dim => {
        if (!dims[dim]) {
          throw new Error(`dimensions缺少 "${dim}" 字段`);
        }
        if (typeof dims[dim] !== 'object' || dims[dim] === null) {
          throw new Error(`dimensions.${dim} 必须是对象`);
        }
        const dimObj = dims[dim] as Record<string, unknown>;
        if (typeof dimObj.score !== 'number') {
          throw new Error(`dimensions.${dim}.score 必须是数字`);
        }
        if (typeof dimObj.description !== 'string') {
          throw new Error(`dimensions.${dim}.description 必须是字符串`);
        }
      });
    }

    // 验证suggestions数组
    if (Array.isArray(result.suggestions)) {
      result.suggestions.forEach((suggestion, index) => {
        if (typeof suggestion !== 'string') {
          throw new Error(`suggestions[${index}] 必须是字符串`);
        }
      });
    }

    return result as unknown as ScoreResult;
  }

  /**
   * 根据type字段自动验证并返回对应结果
   */
  public validateAndParse(content: string): ValidationResult {
    const jsonStr = this.extractJson(content);
    const data = JSON.parse(jsonStr);

    if (!this.isValidJsonObject(data)) {
      throw new Error('响应必须是有效的JSON对象');
    }

    const result = data as Record<string, unknown>;
    const type = result.type as string;

    switch (type) {
      case 'consistency':
        return this.validateConsistencyResult(data);
      case 'completeness':
        return this.validateCompletenessResult(data);
      case 'temporal_logic':
        return this.validateTemporalLogicResult(data);
      case 'contradiction':
        return this.validateContradictionResult(data);
      case 'overall_score':
        return this.validateScoreResult(data);
      default:
        throw new Error(`未知的type类型: "${type}"`);
    }
  }

  /**
   * 验证是否为有效的JSON对象
   */
  private isValidJsonObject(data: unknown): boolean {
    return typeof data === 'object' && data !== null && !Array.isArray(data);
  }

  /**
   * 验证字段类型
   */
  private validateField(
    obj: Record<string, unknown>,
    field: string,
    expectedType: string
  ): void {
    if (!(field in obj)) {
      throw new Error(`缺少必需字段: "${field}"`);
    }

    const value = obj[field];
    const actualType = Array.isArray(value) ? 'array' : typeof value;

    if (actualType !== expectedType) {
      throw new Error(
        `字段 "${field}" 类型错误: 期望 ${expectedType}，实际为 ${actualType}`
      );
    }
  }

  /**
   * 验证问题对象
   */
  private validateIssue(
    issue: unknown,
    index: number,
    requiredFields: string[]
  ): void {
    if (!this.isValidJsonObject(issue)) {
      throw new Error(`issues[${index}] 必须是有效的JSON对象`);
    }

    const issueObj = issue as Record<string, unknown>;
    requiredFields.forEach(field => {
      this.validateField(issueObj, field, 'string');
    });

    // 验证severity值
    const severity = issueObj.severity as string;
    if (!['high', 'medium', 'low'].includes(severity)) {
      throw new Error(
        `issues[${index}].severity 必须是 "high"、"medium" 或 "low"，实际为 "${severity}"`
      );
    }
  }
}

// 导出单例获取函数
let validatorInstance: PromptValidator | null = null;

export function getPromptValidator(): PromptValidator {
  if (!validatorInstance) {
    validatorInstance = PromptValidator.getInstance();
  }
  return validatorInstance;
}

export function resetPromptValidator(): void {
  validatorInstance = null;
  PromptValidator.resetInstance();
}
