/**
 * 提示词管理器
 * 负责管理所有病历自审专用的提示词模板
 */

import {
  consistencyTemplate,
  consistencySystemPrompt,
  completenessTemplate,
  completenessSystemPrompt,
  temporalLogicTemplate,
  temporalLogicSystemPrompt,
  contradictionTemplate,
  contradictionSystemPrompt,
  scoreTemplate,
  scoreSystemPrompt,
  ScoreWeights,
  defaultWeights,
} from './templates';

import { Message } from '../llm/service';
import {
  AnalysisDimension,
  PromptTemplateType,
  PromptTemplateConfig,
  PromptIssue,
  DimensionScore,
  ScoreLevel,
} from './types';

/**
 * 提示词管理器类
 */
export class PromptManager {
  private static instance: PromptManager | null = null;
  private templates: Map<PromptTemplateType, PromptTemplateConfig>;
  private customRules: string[] = [];

  private constructor() {
    this.templates = new Map();
    this.initializeTemplates();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(): PromptManager {
    if (!PromptManager.instance) {
      PromptManager.instance = new PromptManager();
    }
    return PromptManager.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    PromptManager.instance = null;
  }

  /**
   * 初始化所有模板
   */
  private initializeTemplates(): void {
    // 一致性模板
    this.templates.set('consistency', {
      type: 'consistency',
      systemPrompt: consistencySystemPrompt,
      userTemplate: consistencyTemplate,
      requiresJsonOutput: true,
    });

    // 完整性模板
    this.templates.set('completeness', {
      type: 'completeness',
      systemPrompt: completenessSystemPrompt,
      userTemplate: completenessTemplate,
      requiresJsonOutput: true,
    });

    // 时间逻辑模板
    this.templates.set('temporalLogic', {
      type: 'temporalLogic',
      systemPrompt: temporalLogicSystemPrompt,
      userTemplate: temporalLogicTemplate,
      requiresJsonOutput: true,
    });

    // 矛盾检测模板
    this.templates.set('contradiction', {
      type: 'contradiction',
      systemPrompt: contradictionSystemPrompt,
      userTemplate: contradictionTemplate,
      requiresJsonOutput: true,
    });

    // 可信度评分模板
    this.templates.set('score', {
      type: 'score',
      systemPrompt: scoreSystemPrompt,
      userTemplate: scoreTemplate,
      requiresJsonOutput: true,
    });
  }

  /**
   * 添加自定义审查规则
   */
  public addRule(rule: string): void {
    if (!this.customRules.includes(rule)) {
      this.customRules.push(rule);
    }
  }

  /**
   * 清除自定义审查规则
   */
  public clearRules(): void {
    this.customRules = [];
  }

  /**
   * 获取指定类型的提示词模板
   */
  public getTemplate(type: PromptTemplateType): PromptTemplateConfig | undefined {
    return this.templates.get(type);
  }

  /**
   * 构建用户消息（将模板中的占位符替换为实际内容）
   */
  public buildUserMessage(type: PromptTemplateType, content: string): string {
    const template = this.templates.get(type);
    if (!template) {
      throw new Error(`未找到类型为 ${type} 的提示词模板`);
    }

    let message = template.userTemplate.replace('{{content}}', content);

    // 如果有自定义规则，添加到模板末尾
    if (this.customRules.length > 0) {
      const rulesText = this.customRules.map((rule, i) => `${i + 1}. ${rule}`).join('\n');
      message += `\n\n## 自定义审查规则\n${rulesText}`;
    }

    return message;
  }

  /**
   * 获取系统提示词
   */
  public getSystemPrompt(type: PromptTemplateType): string {
    const template = this.templates.get(type);
    if (!template) {
      throw new Error(`未找到类型为 ${type} 的提示词模板`);
    }

    let systemPrompt = template.systemPrompt;

    // 如果有自定义规则，添加到系统提示词末尾
    if (this.customRules.length > 0) {
      const rulesText = this.customRules.map((rule, i) => `${i + 1}. ${rule}`).join('\n');
      systemPrompt += `\n\n## 自定义审查规则\n${rulesText}`;
    }

    return systemPrompt;
  }

  /**
   * 构建完整消息列表（用于LLM调用）
   */
  public buildMessages(type: PromptTemplateType, content: string): Message[] {
    return [
      { role: 'system', content: this.getSystemPrompt(type) },
      { role: 'user', content: this.buildUserMessage(type, content) },
    ];
  }

  /**
   * 获取所有支持的模板类型
   */
  public getSupportedTypes(): PromptTemplateType[] {
    return Array.from(this.templates.keys());
  }

  /**
   * 计算综合评分（基于各维度评分）
   */
  public calculateOverallScore(
    scores: Record<AnalysisDimension, number>,
    weights: ScoreWeights = defaultWeights
  ): number {
    const { consistency, completeness, temporalLogic, contradiction } = scores;

    const overall =
      consistency * weights.consistency +
      completeness * weights.completeness +
      temporalLogic * weights.temporalLogic +
      contradiction * weights.contradiction;

    return Math.round(overall);
  }

  /**
   * 获取评分等级
   */
  public getScoreLevel(score: number): ScoreLevel {
    if (score >= 90) return '优秀';
    if (score >= 75) return '良好';
    if (score >= 60) return '一般';
    return '需改进';
  }

  /**
   * 获取评分对应的颜色
   */
  public getScoreColor(score: number): string {
    if (score >= 90) return '#52c41a'; // 绿色
    if (score >= 75) return '#1890ff'; // 蓝色
    if (score >= 60) return '#faad14'; // 黄色
    return '#ff4d4f'; // 红色
  }

  /**
   * 生成实时自审提示词（用于流式对话）
   */
  public buildRealtimeReviewPrompt(context: {
    currentText: string;
    previousContext?: string;
    focusAreas?: AnalysisDimension[];
  }): Message[] {
    const { currentText, previousContext, focusAreas } = context;

    let focusInstruction = '';
    if (focusAreas && focusAreas.length > 0) {
      const areaNames: Record<AnalysisDimension, string> = {
        consistency: '一致性',
        completeness: '完整性',
        temporalLogic: '时间逻辑',
        contradiction: '矛盾检测',
        overall: '综合评分',
      };
      const areas = focusAreas.map(a => areaNames[a]).join('、');
      focusInstruction = `\n请重点关注以下方面：${areas}`;
    }

    const systemPrompt = `你是一个专业的病历质量审查助手，擅长实时分析病历文本。
你的特点是：
1. 响应迅速，能够快速识别问题
2. 指出问题时简洁明了，便于医生快速理解
3. 建议实用，贴合临床实际
4. 不提供诊断建议，只做文书层面的质量审查${focusInstruction}`;

    let userPrompt = `请审查以下病历内容：

${currentText}`;

    if (previousContext) {
      userPrompt += `\n\n## 前文上下文（供参考）\n${previousContext}`;
    }

    userPrompt += `\n\n请给出简要的分析和整改建议。`;

    return [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt },
    ];
  }

  /**
   * 生成问题摘要提示词
   */
  public buildSummaryPrompt(issues: PromptIssue[]): string {
    if (issues.length === 0) {
      return '未发现明显问题。';
    }

    const highSeverity = issues.filter(i => i.severity === 'high');
    const mediumSeverity = issues.filter(i => i.severity === 'medium');
    const lowSeverity = issues.filter(i => i.severity === 'low');

    let summary = `共发现 ${issues.length} 个问题`;
    if (highSeverity.length > 0) {
      summary += `，其中 ${highSeverity.length} 个为高优先级问题`;
    }
    summary += '。';

    return summary;
  }
}

// 导出单例获取函数
let promptManagerInstance: PromptManager | null = null;

export function getPromptManager(): PromptManager {
  if (!promptManagerInstance) {
    promptManagerInstance = PromptManager.getInstance();
  }
  return promptManagerInstance;
}

export function resetPromptManager(): void {
  promptManagerInstance = null;
  PromptManager.resetInstance();
}
