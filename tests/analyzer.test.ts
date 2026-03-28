/**
 * 病历分析引擎测试
 */

import { NoteAnalyzer, getNoteAnalyzer, resetNoteAnalyzer } from '../src/engine/analyzer';
import { LLMService, Message } from '../src/llm/service';
import { PromptManager, resetPromptManager } from '../src/prompts/manager';
import { PromptValidator, resetPromptValidator } from '../src/prompts/validator';

// Mock LLM Service
class MockLLMService extends LLMService {
  private mockResponses: Map<string, string>;
  private shouldFail: boolean;
  private failError: Error;

  constructor() {
    super({});
    this.mockResponses = new Map();
    this.shouldFail = false;
    this.failError = new Error('Mock LLM failure');
    this.setupDefaultResponses();
  }

  private setupDefaultResponses(): void {
    // Default consistency response
    this.mockResponses.set('consistency', JSON.stringify({
      type: 'consistency',
      score: 85,
      issues: [
        {
          category: '诊断症状不一致',
          description: '诊断为肺炎但体温记录正常',
          position: '入院记录',
          severity: 'medium'
        }
      ],
      summary: '整体一致性良好，存在1个中等问题'
    }));

    // Default completeness response
    this.mockResponses.set('completeness', JSON.stringify({
      type: 'completeness',
      score: 78,
      issues: [
        {
          category: '病史缺失',
          description: '缺少既往史描述',
          position: '入院记录',
          severity: 'medium'
        }
      ],
      summary: '完整性一般，缺少部分必要信息'
    }));

    // Default temporal logic response
    this.mockResponses.set('temporalLogic', JSON.stringify({
      type: 'temporal_logic',
      score: 92,
      issues: [],
      summary: '时间逻辑清晰，无明显问题'
    }));

    // Default contradiction response
    this.mockResponses.set('contradiction', JSON.stringify({
      type: 'contradiction',
      score: 95,
      issues: [],
      summary: '未发现明显矛盾'
    }));
  }

  setMockResponse(type: string, response: string): void {
    this.mockResponses.set(type, response);
  }

  setShouldFail(shouldFail: boolean, error?: Error): void {
    this.shouldFail = shouldFail;
    if (error) {
      this.failError = error;
    }
  }

  async chat(messages: Message[]): Promise<string> {
    if (this.shouldFail) {
      throw this.failError;
    }

    // Determine response based on system message content
    const systemContent = messages.find(m => m.role === 'system')?.content || '';
    if (systemContent.includes('一致性')) {
      return this.mockResponses.get('consistency') || this.mockResponses.get('consistency')!;
    }
    if (systemContent.includes('完整')) {
      return this.mockResponses.get('completeness') || this.mockResponses.get('completeness')!;
    }
    if (systemContent.includes('时间逻辑')) {
      return this.mockResponses.get('temporalLogic') || this.mockResponses.get('temporalLogic')!;
    }
    if (systemContent.includes('矛盾')) {
      return this.mockResponses.get('contradiction') || this.mockResponses.get('contradiction')!;
    }
    return JSON.stringify({
      type: 'consistency',
      score: 80,
      issues: [],
      summary: '分析完成'
    });
  }

  async *streamChat(messages: Message[]): AsyncIterable<string> {
    const response = await this.chat(messages);
    for (const char of response) {
      yield char;
    }
  }
}

describe('NoteAnalyzer', () => {
  let analyzer: NoteAnalyzer;
  let mockLLMService: MockLLMService;

  beforeEach(() => {
    resetNoteAnalyzer();
    resetPromptManager();
    resetPromptValidator();

    mockLLMService = new MockLLMService();
    analyzer = new NoteAnalyzer({
      llmService: mockLLMService as unknown as LLMService,
      enableParallel: true,
    });
  });

  afterEach(() => {
    resetNoteAnalyzer();
    resetPromptManager();
    resetPromptValidator();
  });

  describe('analyzeFragment', () => {
    it('should return complete analysis result', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      expect(result).toBeDefined();
      expect(result.timestamp).toBeDefined();
      expect(result.consistency).toBeDefined();
      expect(result.completeness).toBeDefined();
      expect(result.temporalLogic).toBeDefined();
      expect(result.contradiction).toBeDefined();
    });

    it('should calculate overall score based on dimensions', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      // Overall score should be calculated from all dimensions
      expect(result.overallScore).toBeGreaterThan(0);
      expect(result.overallScore).toBeLessThanOrEqual(100);
    });

    it('should assign correct score level', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      expect(['优秀', '良好', '一般', '需改进']).toContain(result.level);
    });

    it('should collect all issues from all dimensions', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      expect(Array.isArray(result.allIssues)).toBe(true);
    });

    it('should generate suggestions', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      expect(Array.isArray(result.suggestions)).toBe(true);
      expect(result.suggestions.length).toBeGreaterThan(0);
    });

    it('should include raw results', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C，呼吸平稳。';

      const result = await analyzer.analyzeFragment(text);

      expect(result.rawResults).toBeDefined();
      expect(result.rawResults?.consistency).toBeDefined();
      expect(result.rawResults?.completeness).toBeDefined();
      expect(result.rawResults?.temporalLogic).toBeDefined();
      expect(result.rawResults?.contradiction).toBeDefined();
    });

    it('should handle context with noteId', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';
      const context = { noteId: 'note-001' };

      const result = await analyzer.analyzeFragment(text, context);

      expect(result.noteId).toBe('note-001');
    });

    it('should use serial analysis when parallel is disabled', async () => {
      const serialAnalyzer = new NoteAnalyzer({
        llmService: mockLLMService as unknown as LLMService,
        enableParallel: false,
      });

      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';

      const result = await serialAnalyzer.analyzeFragment(text);

      expect(result).toBeDefined();
      expect(result.overallScore).toBeGreaterThan(0);
    });
  });

  describe('checkConsistency', () => {
    it('should return consistency analysis', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。体温38.5°C。';

      const result = await analyzer.checkConsistency(text);

      expect(result.dimension).toBe('consistency');
      expect(result.score).toBe(85);
      expect(result.issues.length).toBe(1);
      expect(result.issues[0].severity).toBe('medium');
    });

    it('should handle LLM errors gracefully', async () => {
      mockLLMService.setShouldFail(true, new Error('API Error'));

      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';

      const result = await analyzer.checkConsistency(text);

      expect(result.dimension).toBe('consistency');
      expect(result.score).toBe(0);
      expect(result.summary).toContain('失败');
    });
  });

  describe('checkCompleteness', () => {
    it('should return completeness analysis', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';

      const result = await analyzer.checkCompleteness(text);

      expect(result.dimension).toBe('completeness');
      expect(result.score).toBe(78);
    });
  });

  describe('checkTemporalLogic', () => {
    it('should return temporal logic analysis', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';

      const result = await analyzer.checkTemporalLogic(text);

      expect(result.dimension).toBe('temporalLogic');
      expect(result.score).toBe(92);
    });
  });

  describe('checkContradictions', () => {
    it('should return contradiction analysis', async () => {
      const text = '患者，男，45岁，因"咳嗽、发热3天"入院。';

      const result = await analyzer.checkContradictions(text);

      expect(result.dimension).toBe('contradiction');
      expect(result.score).toBe(95);
    });
  });

  describe('calculateOverallScore', () => {
    it('should calculate weighted overall score', () => {
      const scores = {
        consistency: 80,
        completeness: 75,
        temporalLogic: 90,
        contradiction: 85,
      };

      const overall = analyzer.calculateOverallScore(scores);

      expect(overall).toBeGreaterThan(0);
      expect(overall).toBeLessThanOrEqual(100);
    });

    it('should return higher score for better consistency', () => {
      const scores1 = { consistency: 100, completeness: 100, temporalLogic: 100, contradiction: 100 };
      const scores2 = { consistency: 50, completeness: 50, temporalLogic: 50, contradiction: 50 };

      const overall1 = analyzer.calculateOverallScore(scores1);
      const overall2 = analyzer.calculateOverallScore(scores2);

      expect(overall1).toBeGreaterThan(overall2);
    });
  });

  describe('getStats', () => {
    it('should return analyzer configuration', () => {
      const stats = analyzer.getStats();

      expect(stats).toBeDefined();
      expect(stats.enableParallel).toBe(true);
    });
  });

  describe('singleton', () => {
    it('should return same instance with getNoteAnalyzer', () => {
      const instance1 = getNoteAnalyzer();
      const instance2 = getNoteAnalyzer();

      expect(instance1).toBe(instance2);
    });

    it('should reset instance with resetNoteAnalyzer', () => {
      const instance1 = getNoteAnalyzer();
      resetNoteAnalyzer();
      const instance2 = getNoteAnalyzer();

      expect(instance1).not.toBe(instance2);
    });
  });
});