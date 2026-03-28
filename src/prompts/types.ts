/**
 * 提示词模块类型定义
 */

/**
 * 分析维度类型
 */
export type AnalysisDimension = 'consistency' | 'completeness' | 'temporalLogic' | 'contradiction' | 'overall';

/**
 * 问题严重程度
 */
export type IssueSeverity = 'high' | 'medium' | 'low';

/**
 * 评分等级
 */
export type ScoreLevel = '优秀' | '良好' | '一般' | '需改进';

/**
 * 问题类别
 */
export type IssueCategory =
  | '诊断症状不一致'
  | '检验临床不一致'
  | '处方诊断不一致'
  | '基本信息矛盾'
  | '病程记录矛盾'
  | '病史缺失'
  | '体格检查不全'
  | '辅助检查缺失'
  | '诊断依据不足'
  | '治疗方案不完整'
  | '知情同意缺失'
  | '时间顺序矛盾'
  | '时间间隔异常'
  | '日期前后矛盾'
  | '记录时间不符'
  | '药物时间矛盾'
  | '检查时间矛盾'
  | '自相矛盾'
  | '部分间矛盾'
  | '诊断检查矛盾'
  | '治疗病情矛盾'
  | '症状体征矛盾'
  | '主诉现病史矛盾';

/**
 * 提示词模板类型
 */
export type PromptTemplateType =
  | 'consistency'
  | 'completeness'
  | 'temporalLogic'
  | 'contradiction'
  | 'score';

/**
 * 单个问题
 */
export interface PromptIssue {
  category: IssueCategory | string;
  description: string;
  position?: string;
  position1?: string;
  position2?: string;
  severity: IssueSeverity;
}

/**
 * 维度评分结果
 */
export interface DimensionScore {
  score: number;
  description: string;
}

/**
 * 提示词模板配置
 */
export interface PromptTemplateConfig {
  type: PromptTemplateType;
  systemPrompt: string;
  userTemplate: string;
  requiresJsonOutput: boolean;
}
