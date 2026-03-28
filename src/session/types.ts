/**
 * 会话状态管理类型定义
 */

/**
 * 消息类型
 */
export interface Message {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
}

/**
 * 用户消息
 */
export interface UserMessage extends Message {
  role: 'user';
}

/**
 * 助手消息
 */
export interface AssistantMessage extends Message {
  role: 'assistant';
  analysisResult?: AnalysisResult;
}

/**
 * 系统消息
 */
export interface SystemMessage extends Message {
  role: 'system';
}

/**
 * 分析结果（简化版，用于会话中）
 */
export interface AnalysisResult {
  overallScore: number;
  level: string;
  issues: Array<{
    dimension: string;
    category: string;
    description: string;
    severity: string;
  }>;
  suggestions: string[];
  timestamp: number;
}

/**
 * 会话状态
 */
export interface Session {
  id: string;
  noteId: string | null;
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
  messages: Message[];
  context: SessionContext;
  isActive: boolean;
}

/**
 * 会话上下文
 */
export interface SessionContext {
  noteText?: string;
  focusDimensions?: string[];
  previousAnalysis?: AnalysisResult;
}

/**
 * 会话统计信息
 */
export interface SessionStats {
  totalSessions: number;
  activeSessions: number;
  oldestSessionAge: number;
  averageMessagesPerSession: number;
}

/**
 * 会话管理器选项
 */
export interface SessionManagerOptions {
  /** 会话TTL（毫秒），默认30分钟 */
  sessionTTL?: number;
  /** 最大会话数，默认1000 */
  maxSessions?: number;
  /** 清理间隔（毫秒），默认5分钟 */
  cleanupInterval?: number;
  /** 是否启用会话数据压缩，默认 true */
  enableCompression?: boolean;
  /** 触发压缩的消息大小阈值（字节），默认 50KB */
  compressionThreshold?: number;
}
