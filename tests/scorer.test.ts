/**
 * 可信度评分算法测试
 */

import {
  ScoreCalculator,
  getScoreCalculator,
  resetScoreCalculator,
  DEFAULT_WEIGHTS,
  ScoreWeights,
  DimensionScoreResult,
  OverallScoreResult,
} from '../src/engine/scorer';
import { Issue } from '../src/engine/analyzer';

// 测试数据：一致性问题的模拟数据
const createMockConsistencyIssues = (): Issue[] => [
  {
    dimension: 'consistency',
    category: '诊断症状不一致',
    description: '诊断为肺炎但主诉无咳嗽发热症状',
    severity: 'high',
  },
  {
    dimension: 'consistency',
    category: '检验临床不一致',
    description: '血常规显示白细胞正常但诊断为细菌性感染',
    severity: 'medium',
  },
];

// 测试数据：完整性问题的模拟数据
const createMockCompletenessIssues = (): Issue[] => [
  {
    dimension: 'completeness',
    category: '病史缺失',
    description: '缺少既往史描述',
    severity: 'low',
  },
  {
    dimension: 'completeness',
    category: '体格检查不全',
    description: '未进行心肺听诊检查',
    severity: 'high',
  },
];

// 测试数据：时间逻辑问题的模拟数据
const createMockTemporalLogicIssues = (): Issue[] => [
  {
    dimension: 'temporalLogic',
    category: '时间顺序矛盾',
    description: '出院时间早于入院时间',
    severity: 'high',
  },
  {
    dimension: 'temporalLogic',
    category: '时间间隔异常',
    description: '入院到手术时间间隔为负数',
    severity: 'high',
  },
];

// 测试数据：矛盾问题的模拟数据
const createMockContradictionIssues = (): Issue[] => [
  {
    dimension: 'contradiction',
    category: '自相矛盾',
    description: '前面记录否认药物过敏，后面又记载青霉素过敏史',
    position1: '既往史第2行',
    position2: "过敏史第1行",
    severity: 'high',
  },
];

describe('ScoreCalculator', () => {
  beforeEach(() => {
    resetScoreCalculator();
  });

  describe('calculateConsistencyScore', () => {
    it('应该正确计算无问题时的得分（100分）', () => {
      const calculator = new ScoreCalculator();
      const result = calculator.calculateConsistencyScore([]);
      expect(result.finalScore).toBe(100);
      expect(result.penalty).toBe(0);
      expect(result.issueCount).toBe(0);
    });

    it('应该正确扣减高优先级问题分数', () => {
      const calculator = new ScoreCalculator();
      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '诊断症状不一致',
          description: '测试问题',
          severity: 'high',
        },
      ];
      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(100 - DEFAULT_WEIGHTS.highSeverityPenalty);
      expect(result.highCount).toBe(1);
    });

    it('应该正确扣减中优先级问题分数', () => {
      const calculator = new ScoreCalculator();
      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '检验临床不一致',
          description: '测试问题',
          severity: 'medium',
        },
      ];
      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(100 - DEFAULT_WEIGHTS.mediumSeverityPenalty);
      expect(result.mediumCount).toBe(1);
    });

    it('应该正确扣减低优先级问题分数', () => {
      const calculator = new ScoreCalculator();
      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '基本信息矛盾',
          description: '测试问题',
          severity: 'low',
        },
      ];
      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(100 - DEFAULT_WEIGHTS.lowSeverityPenalty);
      expect(result.lowCount).toBe(1);
    });

    it('应该正确累加多个问题的扣分', () => {
      const calculator = new ScoreCalculator();
      const issues = createMockConsistencyIssues();
      const result = calculator.calculateConsistencyScore(issues);
      const expectedPenalty =
        DEFAULT_WEIGHTS.highSeverityPenalty + DEFAULT_WEIGHTS.mediumSeverityPenalty;
      expect(result.finalScore).toBe(100 - expectedPenalty);
      expect(result.issueCount).toBe(2);
      expect(result.highCount).toBe(1);
      expect(result.mediumCount).toBe(1);
    });

    it('应该忽略其他维度的问题', () => {
      const calculator = new ScoreCalculator();
      const issues: Issue[] = [
        {
          dimension: 'completeness', // 不是consistency维度
          category: '病史缺失',
          description: '测试问题',
          severity: 'high',
        },
      ];
      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(100);
      expect(result.issueCount).toBe(0);
    });
  });

  describe('calculateCompletenessScore', () => {
    it('应该正确计算完整性得分', () => {
      const calculator = new ScoreCalculator();
      const issues = createMockCompletenessIssues();
      const result = calculator.calculateCompletenessScore(issues);
      const expectedPenalty =
        DEFAULT_WEIGHTS.highSeverityPenalty + DEFAULT_WEIGHTS.lowSeverityPenalty;
      expect(result.finalScore).toBe(100 - expectedPenalty);
      expect(result.issueCount).toBe(2);
    });
  });

  describe('calculateTemporalScore', () => {
    it('应该正确计算时间逻辑得分', () => {
      const calculator = new ScoreCalculator();
      const issues = createMockTemporalLogicIssues();
      const result = calculator.calculateTemporalScore(issues);
      expect(result.finalScore).toBe(100 - 2 * DEFAULT_WEIGHTS.highSeverityPenalty);
      expect(result.highCount).toBe(2);
    });
  });

  describe('calculateContradictionPenalty', () => {
    it('应该正确计算矛盾扣分', () => {
      const calculator = new ScoreCalculator();
      const issues = createMockContradictionIssues();
      const result = calculator.calculateContradictionPenalty(issues);
      expect(result.finalScore).toBe(100 - DEFAULT_WEIGHTS.highSeverityPenalty);
      expect(result.highCount).toBe(1);
    });
  });

  describe('calculateOverallScore', () => {
    it('应该正确计算综合评分（无问题）', () => {
      const calculator = new ScoreCalculator();
      const dimensionResults = {
        consistency: calculator.calculateConsistencyScore([]),
        completeness: calculator.calculateCompletenessScore([]),
        temporalLogic: calculator.calculateTemporalScore([]),
        contradiction: calculator.calculateContradictionPenalty([]),
      };

      const result = calculator.calculateOverallScore(dimensionResults);
      expect(result.score).toBe(100);
      expect(result.level).toBe('优秀');
      expect(result.totalIssues).toBe(0);
    });

    it('应该正确计算综合评分（有部分问题）', () => {
      const calculator = new ScoreCalculator();
      const dimensionResults = {
        consistency: calculator.calculateConsistencyScore(createMockConsistencyIssues()),
        completeness: calculator.calculateCompletenessScore(createMockCompletenessIssues()),
        temporalLogic: calculator.calculateTemporalScore([]),
        contradiction: calculator.calculateContradictionPenalty([]),
      };

      const result = calculator.calculateOverallScore(dimensionResults);

      // 计算期望分数
      const expectedConsistency = 100 - DEFAULT_WEIGHTS.highSeverityPenalty - DEFAULT_WEIGHTS.mediumSeverityPenalty;
      const expectedCompleteness = 100 - DEFAULT_WEIGHTS.highSeverityPenalty - DEFAULT_WEIGHTS.lowSeverityPenalty;
      const expectedOverall = Math.round(
        expectedConsistency * DEFAULT_WEIGHTS.consistencyWeight +
        expectedCompleteness * DEFAULT_WEIGHTS.completenessWeight +
        100 * DEFAULT_WEIGHTS.temporalLogicWeight +
        100 * DEFAULT_WEIGHTS.contradictionPenaltyWeight
      );

      expect(result.score).toBe(expectedOverall);
      expect(result.totalIssues).toBe(4);
    });

    it('应该正确计算综合评分（所有维度都有问题）', () => {
      const calculator = new ScoreCalculator();
      const dimensionResults = {
        consistency: calculator.calculateConsistencyScore(createMockConsistencyIssues()),
        completeness: calculator.calculateCompletenessScore(createMockCompletenessIssues()),
        temporalLogic: calculator.calculateTemporalScore(createMockTemporalLogicIssues()),
        contradiction: calculator.calculateContradictionPenalty(createMockContradictionIssues()),
      };

      const result = calculator.calculateOverallScore(dimensionResults);

      // 计算期望分数：各维度加权平均
      // consistency: 100-15-8=77, completeness: 100-15-3=82, temporalLogic: 100-30=70, contradiction: 100-15=85
      // weighted = 77*0.30 + 82*0.30 + 70*0.20 + 85*0.20 = 23.1+24.6+14+17 = 78.7 ≈ 79
      expect(result.score).toBe(79);
      expect(result.totalIssues).toBe(7); // 2+2+2+1
      expect(result.level).toBe('良好'); // 79分属于"良好"等级(75-89)
      expect(result.suggestions.length).toBeGreaterThan(0);
    });
  });

  describe('getScoreLevel', () => {
    it('应该返回正确的评分等级', () => {
      const calculator = new ScoreCalculator();
      expect(calculator.getScoreLevel(100)).toBe('优秀');
      expect(calculator.getScoreLevel(90)).toBe('优秀');
      expect(calculator.getScoreLevel(89)).toBe('良好');
      expect(calculator.getScoreLevel(75)).toBe('良好');
      expect(calculator.getScoreLevel(74)).toBe('一般');
      expect(calculator.getScoreLevel(60)).toBe('一般');
      expect(calculator.getScoreLevel(59)).toBe('需改进');
      expect(calculator.getScoreLevel(0)).toBe('需改进');
    });
  });

  describe('getScoreColor', () => {
    it('应该返回正确的颜色值', () => {
      const calculator = new ScoreCalculator();
      expect(calculator.getScoreColor(100)).toBe('#52c41a'); // 绿色
      expect(calculator.getScoreColor(90)).toBe('#52c41a');  // 绿色
      expect(calculator.getScoreColor(89)).toBe('#faad14'); // 黄色
      expect(calculator.getScoreColor(75)).toBe('#faad14'); // 黄色
      expect(calculator.getScoreColor(74)).toBe('#fa8c16');  // 橙色
      expect(calculator.getScoreColor(60)).toBe('#fa8c16'); // 橙色
      expect(calculator.getScoreColor(59)).toBe('#ff4d4f'); // 红色
      expect(calculator.getScoreColor(0)).toBe('#ff4d4f');  // 红色
    });
  });

  describe('权重配置', () => {
    it('应该支持自定义权重', () => {
      const customWeights: Partial<ScoreWeights> = {
        highSeverityPenalty: 20,
        mediumSeverityPenalty: 10,
      };
      const calculator = new ScoreCalculator(customWeights);

      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '诊断症状不一致',
          description: '测试问题',
          severity: 'high',
        },
      ];

      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(80); // 100 - 20
    });

    it('应该正确更新权重', () => {
      const calculator = new ScoreCalculator();
      calculator.updateWeights({ highSeverityPenalty: 25 });

      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '诊断症状不一致',
          description: '测试问题',
          severity: 'high',
        },
      ];

      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(75); // 100 - 25
    });

    it('应该正确重置权重', () => {
      const calculator = new ScoreCalculator();
      calculator.updateWeights({ highSeverityPenalty: 50 });
      calculator.resetWeights();

      const issues: Issue[] = [
        {
          dimension: 'consistency',
          category: '诊断症状不一致',
          description: '测试问题',
          severity: 'high',
        },
      ];

      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(100 - DEFAULT_WEIGHTS.highSeverityPenalty);
    });

    it('getWeights应该返回权重的副本', () => {
      const calculator = new ScoreCalculator();
      const weights = calculator.getWeights();

      // 修改返回的权重不应该影响内部状态
      weights.highSeverityPenalty = 999;
      const currentWeights = calculator.getWeights();
      expect(currentWeights.highSeverityPenalty).not.toBe(999);
    });
  });

  describe('单例模式', () => {
    it('getScoreCalculator应该返回单例', () => {
      const instance1 = getScoreCalculator();
      const instance2 = getScoreCalculator();
      expect(instance1).toBe(instance2);
    });

    it('resetScoreCalculator应该重置单例', () => {
      const instance1 = getScoreCalculator();
      resetScoreCalculator();
      const instance2 = getScoreCalculator();
      expect(instance1).not.toBe(instance2);
    });
  });

  describe('边界情况', () => {
    it('当扣分超过100时应该返回0', () => {
      const calculator = new ScoreCalculator({ highSeverityPenalty: 50, mediumSeverityPenalty: 50 });

      const issues: Issue[] = [
        { dimension: 'consistency', category: 'test', description: 'test', severity: 'high' },
        { dimension: 'consistency', category: 'test', description: 'test', severity: 'high' },
        { dimension: 'consistency', category: 'test', description: 'test', severity: 'medium' },
      ];

      const result = calculator.calculateConsistencyScore(issues);
      expect(result.finalScore).toBe(0);
    });

    it('应该正确处理空问题数组', () => {
      const calculator = new ScoreCalculator();
      const result = calculator.calculateConsistencyScore([]);
      expect(result.baseScore).toBe(100);
      expect(result.penalty).toBe(0);
      expect(result.finalScore).toBe(100);
    });
  });
});
