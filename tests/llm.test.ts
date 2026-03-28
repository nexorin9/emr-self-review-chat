// Test for LLMService - focusing on testable functionality
// Note: Full chat API tests require integration environment

import { resetConfig } from '../src/config';

describe('LLMService', () => {
  beforeEach(() => {
    resetConfig();
    jest.resetModules();
  });

  describe('buildSystemPrompt', () => {
    it('应该构建基本系统提示词', async () => {
      // Dynamic import to avoid mock issues
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt();

      expect(prompt).toContain('病历质量审查助手');
      expect(prompt).toContain('一致性');
      expect(prompt).toContain('完整性');
      expect(prompt).toContain('时间逻辑');
    });

    it('应该包含自定义任务描述', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt({
        task: '检查病历中的药物剂量错误',
      });

      expect(prompt).toContain('检查病历中的药物剂量错误');
    });

    it('应该包含自定义规则列表', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt({
        rules: ['规则1：诊断与用药一致', '规则2：剂量在合理范围内'],
      });

      expect(prompt).toContain('规则1：诊断与用药一致');
      expect(prompt).toContain('规则2：剂量在合理范围内');
    });

    it('应该为JSON格式输出包含字段说明', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt({
        format: 'json',
      });

      expect(prompt).toContain('consistency');
      expect(prompt).toContain('completeness');
      expect(prompt).toContain('overallScore');
      expect(prompt).toContain('suggestions');
    });

    it('应该组合多个上下文选项', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt({
        task: '主要任务',
        rules: ['规则1', '规则2'],
        format: 'json',
      });

      expect(prompt).toContain('主要任务');
      expect(prompt).toContain('规则1');
      expect(prompt).toContain('规则2');
      expect(prompt).toContain('consistency');
    });

    it('应该正确格式化审查规则', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const prompt = service.buildSystemPrompt({
        rules: ['规则A', '规则B', '规则C'],
      });

      // 检查规则编号
      expect(prompt).toContain('1. 规则A');
      expect(prompt).toContain('2. 规则B');
      expect(prompt).toContain('3. 规则C');
    });
  });

  describe('updateOptions', () => {
    it('应该更新模型配置', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      service.updateOptions({ model: 'gpt-4' });

      expect(service.getOptions().model).toBe('gpt-4');
    });

    it('应该更新温度参数', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      service.updateOptions({ temperature: 0.3 });

      expect(service.getOptions().temperature).toBe(0.3);
    });

    it('应该更新最大token数', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      service.updateOptions({ maxTokens: 4000 });

      expect(service.getOptions().maxTokens).toBe(4000);
    });

    it('应该同时更新多个选项', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      service.updateOptions({
        model: 'gpt-4',
        temperature: 0.2,
        maxTokens: 3000,
      });

      const options = service.getOptions();
      expect(options.model).toBe('gpt-4');
      expect(options.temperature).toBe(0.2);
      expect(options.maxTokens).toBe(3000);
    });
  });

  describe('getOptions', () => {
    it('应该返回当前配置', async () => {
      const { LLMService } = await import('../src/llm/service');
      const service = new LLMService();
      const options = service.getOptions();

      expect(options).toHaveProperty('model');
      expect(options).toHaveProperty('temperature');
      expect(options).toHaveProperty('maxTokens');
      expect(typeof options.model).toBe('string');
      expect(typeof options.temperature).toBe('number');
      expect(typeof options.maxTokens).toBe('number');
    });
  });
});