/**
 * 提示词模块测试
 */

import {
  PromptManager,
  PromptValidator,
  getPromptManager,
  getPromptValidator,
  resetPromptManager,
  resetPromptValidator,
  ScoreWeights,
  defaultWeights,
} from '../src/prompts';

import { Message } from '../src/llm/service';
import {
  AnalysisDimension,
  PromptTemplateType,
  ScoreLevel,
} from '../src/prompts/types';

describe('PromptManager', () => {
  let manager: PromptManager;

  beforeEach(() => {
    resetPromptManager();
    manager = getPromptManager();
  });

  afterEach(() => {
    resetPromptManager();
  });

  describe('getInstance', () => {
    it('应该返回单例实例', () => {
      const instance1 = getPromptManager();
      const instance2 = getPromptManager();
      expect(instance1).toBe(instance2);
    });
  });

  describe('getSupportedTypes', () => {
    it('应该返回所有支持的模板类型', () => {
      const types = manager.getSupportedTypes();
      expect(types).toContain('consistency');
      expect(types).toContain('completeness');
      expect(types).toContain('temporalLogic');
      expect(types).toContain('contradiction');
      expect(types).toContain('score');
    });
  });

  describe('getTemplate', () => {
    it('应该返回指定类型的模板配置', () => {
      const template = manager.getTemplate('consistency');
      expect(template).toBeDefined();
      expect(template?.type).toBe('consistency');
      expect(template?.requiresJsonOutput).toBe(true);
    });

    it('对不支持的类型返回undefined', () => {
      const template = manager.getTemplate('invalid' as PromptTemplateType);
      expect(template).toBeUndefined();
    });
  });

  describe('getSystemPrompt', () => {
    it('应该返回对应类型的系统提示词', () => {
      const systemPrompt = manager.getSystemPrompt('consistency');
      expect(systemPrompt).toContain('病历质量审查助手');
      expect(systemPrompt).toContain('一致性');
    });

    it('应该为score类型包含评分相关说明', () => {
      const systemPrompt = manager.getSystemPrompt('score');
      expect(systemPrompt).toContain('综合可信度评分');
      expect(systemPrompt).toContain('一致性');
      expect(systemPrompt).toContain('完整性');
    });
  });

  describe('buildUserMessage', () => {
    it('应该正确替换模板中的占位符', () => {
      const content = '这是一段测试病历内容';
      const message = manager.buildUserMessage('consistency', content);
      expect(message).toContain(content);
      expect(message).toContain('审查范围');
    });

    it('应该包含自定义规则（如果有）', () => {
      manager.addRule('规则1：检查药物剂量');
      manager.addRule('规则2：检查诊断依据');
      const message = manager.buildUserMessage('consistency', '测试内容');
      expect(message).toContain('自定义审查规则');
      expect(message).toContain('规则1：检查药物剂量');
      expect(message).toContain('规则2：检查诊断依据');
    });
  });

  describe('buildMessages', () => {
    it('应该返回包含system和user消息的数组', () => {
      const messages = manager.buildMessages('consistency', '测试病历');
      expect(messages).toHaveLength(2);
      expect(messages[0].role).toBe('system');
      expect(messages[1].role).toBe('user');
    });

    it('system消息应该包含系统提示词', () => {
      const messages = manager.buildMessages('consistency', '测试病历');
      expect(messages[0].content).toContain('病历质量审查助手');
    });

    it('user消息应该包含实际病历内容', () => {
      const testContent = '患者男，45岁，因胸痛入院';
      const messages = manager.buildMessages('consistency', testContent);
      expect(messages[1].content).toContain(testContent);
    });
  });

  describe('addRule / clearRules', () => {
    it('addRule应该添加自定义规则', () => {
      manager.addRule('测试规则');
      const message = manager.buildUserMessage('consistency', '测试');
      expect(message).toContain('测试规则');
    });

    it('clearRules应该清除所有自定义规则', () => {
      manager.addRule('规则1');
      manager.clearRules();
      const message = manager.buildUserMessage('consistency', '测试');
      expect(message).not.toContain('自定义审查规则');
    });

    it('不应添加重复规则', () => {
      manager.addRule('重复规则');
      manager.addRule('重复规则');
      const message = manager.buildUserMessage('consistency', '测试');
      const count = (message.match(/重复规则/g) || []).length;
      expect(count).toBe(1);
    });
  });

  describe('calculateOverallScore', () => {
    it('应该使用默认权重计算综合评分', () => {
      const scores: Record<AnalysisDimension, number> = {
        consistency: 80,
        completeness: 70,
        temporalLogic: 90,
        contradiction: 85,
        overall: 0,
      };
      const overall = manager.calculateOverallScore(scores);
      // 80 * 0.3 + 70 * 0.25 + 90 * 0.25 + 85 * 0.2 = 24 + 17.5 + 22.5 + 17 = 81
      expect(overall).toBe(81);
    });

    it('应该支持自定义权重', () => {
      const scores: Record<AnalysisDimension, number> = {
        consistency: 100,
        completeness: 100,
        temporalLogic: 100,
        contradiction: 100,
        overall: 0,
      };
      const customWeights: ScoreWeights = {
        consistency: 0.5,
        completeness: 0.2,
        temporalLogic: 0.2,
        contradiction: 0.1,
      };
      const overall = manager.calculateOverallScore(scores, customWeights);
      expect(overall).toBe(100);
    });
  });

  describe('getScoreLevel', () => {
    it('应该正确返回评分等级', () => {
      expect(manager.getScoreLevel(95)).toBe('优秀');
      expect(manager.getScoreLevel(80)).toBe('良好');
      expect(manager.getScoreLevel(65)).toBe('一般');
      expect(manager.getScoreLevel(50)).toBe('需改进');
    });

    it('边界值测试', () => {
      expect(manager.getScoreLevel(90)).toBe('优秀');
      expect(manager.getScoreLevel(89)).toBe('良好');
      expect(manager.getScoreLevel(75)).toBe('良好');
      expect(manager.getScoreLevel(74)).toBe('一般');
      expect(manager.getScoreLevel(60)).toBe('一般');
      expect(manager.getScoreLevel(59)).toBe('需改进');
    });
  });

  describe('getScoreColor', () => {
    it('应该返回正确的颜色代码', () => {
      expect(manager.getScoreColor(95)).toBe('#52c41a'); // 绿色 - 优秀
      expect(manager.getScoreColor(80)).toBe('#1890ff'); // 蓝色 - 良好
      expect(manager.getScoreColor(65)).toBe('#faad14'); // 黄色 - 一般
      expect(manager.getScoreColor(50)).toBe('#ff4d4f'); // 红色 - 需改进
    });
  });

  describe('buildRealtimeReviewPrompt', () => {
    it('应该生成实时自审提示词', () => {
      const messages = manager.buildRealtimeReviewPrompt({
        currentText: '患者主诉胸痛',
      });
      expect(messages).toHaveLength(2);
      expect(messages[0].content).toContain('实时分析');
    });

    it('应该包含前文上下文（如果有）', () => {
      const messages = manager.buildRealtimeReviewPrompt({
        currentText: '今日患者胸痛加重',
        previousContext: '昨日患者入院时无胸痛',
      });
      expect(messages[1].content).toContain('前文上下文');
      expect(messages[1].content).toContain('昨日患者入院时无胸痛');
    });

    it('应该包含重点关注领域（如果有）', () => {
      const messages = manager.buildRealtimeReviewPrompt({
        currentText: '患者主诉胸痛',
        focusAreas: ['consistency', 'completeness'],
      });
      expect(messages[0].content).toContain('一致性');
      expect(messages[0].content).toContain('完整性');
    });
  });
});

describe('PromptValidator', () => {
  let validator: PromptValidator;

  beforeEach(() => {
    resetPromptValidator();
    validator = getPromptValidator();
  });

  afterEach(() => {
    resetPromptValidator();
  });

  describe('isValidJson', () => {
    it('应该正确识别有效JSON', () => {
      expect(validator.isValidJson('{"key": "value"}')).toBe(true);
      expect(validator.isValidJson('[1, 2, 3]')).toBe(true);
      expect(validator.isValidJson('{"nested": {"key": "value"}}')).toBe(true);
    });

    it('应该正确识别无效JSON', () => {
      expect(validator.isValidJson('{key: value}')).toBe(false);
      expect(validator.isValidJson('{key: "value"}')).toBe(false); // JSON requires double quotes for keys too
      expect(validator.isValidJson('not json at all')).toBe(false);
      expect(validator.isValidJson('')).toBe(false);
    });
  });

  describe('extractJson', () => {
    it('应该从markdown代码块中提取JSON', () => {
      const content = '```json\n{"type": "consistency"}\n```';
      const json = validator.extractJson(content);
      expect(json).toBe('{"type": "consistency"}');
    });

    it('应该直接返回有效的JSON字符串', () => {
      const content = '{"type": "consistency"}';
      const json = validator.extractJson(content);
      expect(json).toBe(content);
    });

    it('应该处理带有前导和尾随空白的内容', () => {
      const content = '  \n{"type": "consistency"}\n  ';
      const json = validator.extractJson(content);
      expect(json).toBe('{"type": "consistency"}');
    });

    it('应该处理JSON对象在文本中间的情况', () => {
      const content = 'Some text before\n{"type": "consistency"}\nSome text after';
      const json = validator.extractJson(content);
      expect(json).toBe('{"type": "consistency"}');
    });

    it('对无效内容应抛出错误', () => {
      expect(() => validator.extractJson('not json at all')).toThrow('无法从响应内容中提取有效的JSON');
    });
  });

  describe('validateConsistencyResult', () => {
    it('应该验证正确的一致性分析结果', () => {
      const data = {
        type: 'consistency',
        score: 85,
        issues: [
          {
            category: '诊断症状不一致',
            description: '诊断为肺炎但未提及咳嗽发热',
            position: '现病史',
            severity: 'high',
          },
        ],
        summary: '发现1个高优先级问题',
      };
      const result = validator.validateConsistencyResult(data);
      expect(result.type).toBe('consistency');
      expect(result.score).toBe(85);
      expect(result.issues).toHaveLength(1);
    });

    it('应该验证score范围', () => {
      const data = {
        type: 'consistency',
        score: 150,
        issues: [],
        summary: '测试',
      };
      expect(() => validator.validateConsistencyResult(data)).toThrow('score必须在0-100之间');
    });

    it('应该验证type字段', () => {
      const data = {
        type: 'wrong_type',
        score: 85,
        issues: [],
        summary: '测试',
      };
      expect(() => validator.validateConsistencyResult(data)).toThrow('type字段必须是 "consistency"');
    });

    it('应该验证issues数组中的severity值', () => {
      const data = {
        type: 'consistency',
        score: 85,
        issues: [
          {
            category: 'test',
            description: 'test',
            severity: 'invalid',
          },
        ],
        summary: '测试',
      };
      expect(() => validator.validateConsistencyResult(data)).toThrow('severity 必须是 "high"、"medium" 或 "low"');
    });
  });

  describe('validateCompletenessResult', () => {
    it('应该验证正确的完整性分析结果', () => {
      const data = {
        type: 'completeness',
        score: 75,
        issues: [
          {
            category: '病史缺失',
            description: '缺少既往史',
            severity: 'medium',
          },
        ],
        summary: '缺少部分病史信息',
      };
      const result = validator.validateCompletenessResult(data);
      expect(result.type).toBe('completeness');
      expect(result.score).toBe(75);
    });

    it('应该验证type字段', () => {
      const data = {
        type: 'completeness',
        score: 75,
        issues: [],
        summary: '测试',
      };
      expect(() => validator.validateTemporalLogicResult(data)).toThrow('type字段必须是 "temporal_logic"');
    });
  });

  describe('validateTemporalLogicResult', () => {
    it('应该验证正确的时间逻辑分析结果', () => {
      const data = {
        type: 'temporal_logic',
        score: 90,
        issues: [],
        summary: '时间逻辑正确',
      };
      const result = validator.validateTemporalLogicResult(data);
      expect(result.type).toBe('temporal_logic');
      expect(result.score).toBe(90);
    });
  });

  describe('validateContradictionResult', () => {
    it('应该验证正确的矛盾分析结果', () => {
      const data = {
        type: 'contradiction',
        score: 80,
        issues: [
          {
            category: '自相矛盾',
            description: '前后描述不一致',
            position1: '首次病程',
            position2: '上级医师查房',
            severity: 'high',
          },
        ],
        summary: '发现1个矛盾',
      };
      const result = validator.validateContradictionResult(data);
      expect(result.type).toBe('contradiction');
      expect(result.issues[0].position1).toBe('首次病程');
      expect(result.issues[0].position2).toBe('上级医师查房');
    });
  });

  describe('validateScoreResult', () => {
    it('应该验证正确的综合评分结果', () => {
      const data = {
        type: 'overall_score',
        overallScore: 82,
        dimensions: {
          consistency: { score: 85, description: '一致性良好' },
          completeness: { score: 80, description: '完整性良好' },
          temporalLogic: { score: 90, description: '时间逻辑优秀' },
          contradiction: { score: 78, description: '无明显矛盾' },
        },
        level: '良好',
        summary: '病历质量良好',
        suggestions: ['建议补充家族史', '建议完善体格检查'],
      };
      const result = validator.validateScoreResult(data);
      expect(result.type).toBe('overall_score');
      expect(result.overallScore).toBe(82);
      expect(result.dimensions.consistency.score).toBe(85);
      expect(result.suggestions).toHaveLength(2);
    });

    it('应该验证overallScore范围', () => {
      const data = {
        type: 'overall_score',
        overallScore: -5,
        dimensions: {
          consistency: { score: 85, description: '' },
          completeness: { score: 80, description: '' },
          temporalLogic: { score: 90, description: '' },
          contradiction: { score: 78, description: '' },
        },
        level: '良好',
        summary: '',
        suggestions: [],
      };
      expect(() => validator.validateScoreResult(data)).toThrow('overallScore必须在0-100之间');
    });

    it('应该验证dimensions完整性', () => {
      const data = {
        type: 'overall_score',
        overallScore: 82,
        dimensions: {
          consistency: { score: 85, description: '' },
          completeness: { score: 80, description: '' },
          // 缺少 temporalLogic 和 contradiction
        },
        level: '良好',
        summary: '',
        suggestions: [],
      };
      expect(() => validator.validateScoreResult(data)).toThrow('dimensions缺少 "temporalLogic" 字段');
    });

    it('应该验证suggestions为字符串数组', () => {
      const data = {
        type: 'overall_score',
        overallScore: 82,
        dimensions: {
          consistency: { score: 85, description: '' },
          completeness: { score: 80, description: '' },
          temporalLogic: { score: 90, description: '' },
          contradiction: { score: 78, description: '' },
        },
        level: '良好',
        summary: '',
        suggestions: [1, 2, 3], // 错误的类型
      };
      expect(() => validator.validateScoreResult(data)).toThrow('suggestions[0] 必须是字符串');
    });
  });

  describe('validateAndParse', () => {
    it('应该正确解析并验证JSON字符串', () => {
      const content = '{"type": "consistency", "score": 85, "issues": [], "summary": "测试"}';
      const result = validator.validateAndParse(content);
      expect(result.type).toBe('consistency');
      expect((result as any).score).toBe(85);
    });

    it('应该处理markdown代码块', () => {
      const content = '```json\n{"type": "consistency", "score": 85, "issues": [], "summary": "测试"}\n```';
      const result = validator.validateAndParse(content);
      expect(result.type).toBe('consistency');
    });

    it('应该根据type字段自动选择验证方法', () => {
      const content = '{"type": "overall_score", "overallScore": 82, "dimensions": {"consistency": {"score": 85, "description": ""}, "completeness": {"score": 80, "description": ""}, "temporalLogic": {"score": 90, "description": ""}, "contradiction": {"score": 78, "description": ""}}, "level": "良好", "summary": "", "suggestions": []}';
      const result = validator.validateAndParse(content);
      expect(result.type).toBe('overall_score');
      expect((result as any).overallScore).toBe(82);
    });

    it('对未知type应该抛出错误', () => {
      const content = '{"type": "unknown", "score": 85}';
      expect(() => validator.validateAndParse(content)).toThrow('未知的type类型');
    });
  });

  describe('缺失字段验证', () => {
    it('应该检测缺少必需字段的情况', () => {
      const data = {
        type: 'consistency',
        score: 85,
        // 缺少 issues 和 summary
      };
      expect(() => validator.validateConsistencyResult(data)).toThrow('缺少必需字段');
    });

    it('应该检测字段类型错误', () => {
      const data = {
        type: 'consistency',
        score: '85', // 应该是number
        issues: [],
        summary: '测试',
      };
      expect(() => validator.validateConsistencyResult(data)).toThrow('字段 "score" 类型错误');
    });
  });
});
