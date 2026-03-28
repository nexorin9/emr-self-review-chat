import OpenAI, { APIError } from 'openai';
import { getConfig } from '../config';

export interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface LLMServiceOptions {
  model?: string;
  temperature?: number;
  maxTokens?: number;
  baseURL?: string;
  apiKey?: string;
}

export class LLMService {
  private client: OpenAI;
  private model: string;
  private temperature: number;
  private maxTokens: number;
  private maxRetries: number = 3;
  private retryDelay: number = 1000;

  constructor(options: LLMServiceOptions = {}) {
    const config = getConfig();

    this.model = options.model || config.LLM_MODEL;
    this.temperature = options.temperature ?? config.LLM_TEMPERATURE;
    this.maxTokens = options.maxTokens || config.LLM_MAX_TOKENS;
    this.maxRetries = 3;
    this.retryDelay = 1000;

    this.client = new OpenAI({
      baseURL: options.baseURL || config.OPENAI_BASE_URL,
      apiKey: options.apiKey || config.OPENAI_API_KEY,
    });
  }

  /**
   * 构建系统提示词
   */
  buildSystemPrompt(context?: {
    task?: string;
    rules?: string[];
    format?: 'json' | 'text';
  }): string {
    const parts: string[] = [
      '你是一个专业的病历质量审查助手。',
      '你的任务是分析病历文本的一致性、完整性、时间逻辑和矛盾之处。',
    ];

    if (context?.task) {
      parts.push(`当前任务：${context.task}`);
    }

    if (context?.rules && context.rules.length > 0) {
      parts.push('审查规则：');
      context.rules.forEach((rule, i) => {
        parts.push(`${i + 1}. ${rule}`);
      });
    }

    if (context?.format === 'json') {
      parts.push('请以JSON格式输出分析结果，包含以下字段：');
      parts.push('- consistency: 一致性评分 (0-100)');
      parts.push('- completeness: 完整性评分 (0-100)');
      parts.push('- temporalLogic: 时间逻辑评分 (0-100)');
      parts.push('- contradictions: 矛盾列表 (数组)');
      parts.push('- issues: 问题列表 (数组，每个问题包含 type, description, position)');
      parts.push('- suggestions: 整改建议 (数组)');
      parts.push('- overallScore: 综合可信度评分 (0-100)');
    }

    return parts.join('\n');
  }

  /**
   * 非流式聊天（返回完整响应字符串）
   */
  async chat(messages: Message[]): Promise<string> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const response = await this.client.chat.completions.create({
          model: this.model,
          messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
          temperature: this.temperature,
          max_tokens: this.maxTokens,
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
          throw new Error('LLM返回空响应');
        }

        return content;
      } catch (error) {
        lastError = error as Error;

        if (this.isRetryableError(error as APIError)) {
          if (attempt < this.maxRetries - 1) {
            await this.delay(this.retryDelay * Math.pow(2, attempt));
            continue;
          }
        }

        throw this.normalizeError(error as Error);
      }
    }

    throw lastError || new Error('LLM调用失败');
  }

  /**
   * 流式聊天（返回 AsyncIterable，可逐字迭代）
   */
  async *streamChat(messages: Message[]): AsyncIterable<string> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < this.maxRetries; attempt++) {
      try {
        const stream = await this.client.chat.completions.create({
          model: this.model,
          messages: messages as OpenAI.Chat.ChatCompletionMessageParam[],
          temperature: this.temperature,
          max_tokens: this.maxTokens,
          stream: true,
        });

        for await (const chunk of stream) {
          const content = chunk.choices[0]?.delta?.content;
          if (content) {
            yield content;
          }
        }

        return;
      } catch (error) {
        lastError = error as Error;

        if (this.isRetryableError(error as APIError)) {
          if (attempt < this.maxRetries - 1) {
            await this.delay(this.retryDelay * Math.pow(2, attempt));
            continue;
          }
        }

        throw this.normalizeError(error as Error);
      }
    }

    throw lastError || new Error('LLM流式调用失败');
  }

  /**
   * 判断是否为可重试的错误
   */
  private isRetryableError(error: APIError): boolean {
    if (error.status === 429) {
      // 速率限制错误
      return true;
    }

    if (error.status !== undefined && error.status >= 500) {
      // 服务器错误
      return true;
    }

    if (error.code === 'ECONNRESET' || error.code === 'ETIMEDOUT') {
      // 网络错误
      return true;
    }

    return false;
  }

  /**
   * 规范化错误信息
   */
  private normalizeError(error: Error): Error {
    const openaiError = error as APIError;

    if (openaiError.status) {
      switch (openaiError.status) {
        case 401:
          return new Error('LLM API认证失败：请检查API密钥是否正确');
        case 403:
          return new Error('LLM API访问被拒绝：请检查API密钥权限');
        case 429:
          return new Error('LLM API请求过于频繁：请稍后重试');
        case 500:
          return new Error('LLM服务器内部错误：请稍后重试');
        case 503:
          return new Error('LLM服务暂时不可用：请稍后重试');
        default:
          return new Error(`LLM API错误 (${openaiError.status})：${openaiError.message}`);
      }
    }

    if (openaiError.code === 'ECONNRESET') {
      return new Error('网络连接被重置：请检查网络连接后重试');
    }

    if (openaiError.code === 'ETIMEDOUT') {
      return new Error('网络请求超时：请检查网络连接后重试');
    }

    return new Error(`LLM调用失败：${error.message}`);
  }

  /**
   * 延迟工具函数
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * 更新配置
   */
  updateOptions(options: Partial<LLMServiceOptions>): void {
    if (options.model) {
      this.model = options.model;
    }
    if (options.temperature !== undefined) {
      this.temperature = options.temperature;
    }
    if (options.maxTokens) {
      this.maxTokens = options.maxTokens;
    }
  }

  /**
   * 获取当前配置
   */
  getOptions(): { model: string; temperature: number; maxTokens: number } {
    return {
      model: this.model,
      temperature: this.temperature,
      maxTokens: this.maxTokens,
    };
  }
}

// 导出单例工厂函数
let llmServiceInstance: LLMService | null = null;

export function getLLMService(options?: LLMServiceOptions): LLMService {
  if (!llmServiceInstance) {
    llmServiceInstance = new LLMService(options);
  }
  return llmServiceInstance;
}

export function resetLLMService(): void {
  llmServiceInstance = null;
}