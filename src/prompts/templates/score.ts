/**
 * 可信度评分提示词模板
 */
export const scoreTemplate = `你是一个专业的病历质量审查助手。请对以下病历文本进行综合可信度评分。

## 评分维度
1. 一致性（Consistency）：病历内容前后是否一致、协调
2. 完整性（Completeness）：病历必要项目是否齐全
3. 时间逻辑（Temporal Logic）：时间记录是否符合逻辑
4. 矛盾性（Contradiction）：是否存在相互矛盾的内容

## 输入病历
{{content}}

## 评分要求
请仔细阅读上述病历内容，对每个维度进行0-100评分，并计算综合可信度评分。

## 输出格式（必须是有效JSON）
{
  "type": "overall_score",
  "overallScore": 0-100之间的综合评分,
  "dimensions": {
    "consistency": {
      "score": 0-100,
      "description": "一致性评分说明"
    },
    "completeness": {
      "score": 0-100,
      "description": "完整性评分说明"
    },
    "temporalLogic": {
      "score": 0-100,
      "description": "时间逻辑评分说明"
    },
    "contradiction": {
      "score": 0-100,
      "description": "矛盾性评分说明（100表示无矛盾）"
    }
  },
  "level": "优秀(90-100) | 良好(75-89) | 一般(60-74) | 需改进(0-59)",
  "summary": "综合评估总结和主要问题",
  "suggestions": ["整改建议1", "整改建议2", "整改建议3"]
}`;

export const scoreSystemPrompt = `你是一个专业的病历质量审查助手。请对病历文本进行综合可信度评分。
评分维度包括：一致性、完整性、时间逻辑、矛盾性。每个维度满分100分，综合评分为四个维度的加权平均。
输出必须为有效的JSON格式，不要包含除JSON之外的其他文字。`;

/**
 * 评分权重配置
 */
export interface ScoreWeights {
  consistency: number;
  completeness: number;
  temporalLogic: number;
  contradiction: number;
}

export const defaultWeights: ScoreWeights = {
  consistency: 0.3,
  completeness: 0.25,
  temporalLogic: 0.25,
  contradiction: 0.2,
};
