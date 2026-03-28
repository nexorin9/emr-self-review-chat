/**
 * 对话状态管理器
 * 负责管理会话生命周期、消息存储、过期清理
 */

import {
  Session,
  Message,
  SessionContext,
  SessionStats,
  SessionManagerOptions,
  UserMessage,
  AssistantMessage,
  AnalysisResult,
} from './types';
import { CompressionUtils } from '../utils/performance';

/**
 * 压缩会话数据接口
 */
interface CompressedSession {
  id: string;
  noteId: string | null;
  createdAt: number;
  updatedAt: number;
  lastAccessedAt: number;
  messages: string; // 压缩后的消息
  context: string; // 压缩后的上下文
  isActive: boolean;
  isCompressed: boolean;
}

/**
 * 生成唯一ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * 会话管理器类
 */
export class SessionManager {
  private sessions: Map<string, Session>;
  private sessionTTL: number;
  private maxSessions: number;
  private cleanupTimer: NodeJS.Timeout | null = null;
  private enableCompression: boolean;
  private compressionThreshold: number; // 消息总大小超过此值时压缩（字节）
  private static instance: SessionManager | null = null;

  constructor(options: SessionManagerOptions = {}) {
    this.sessions = new Map();
    this.sessionTTL = options.sessionTTL ?? 30 * 60 * 1000; // 默认30分钟
    this.maxSessions = options.maxSessions ?? 1000;
    this.cleanupTimer = null;
    this.enableCompression = options.enableCompression ?? true;
    this.compressionThreshold = options.compressionThreshold ?? 50 * 1024; // 默认50KB

    // 启动定时清理
    const cleanupInterval = options.cleanupInterval ?? 5 * 60 * 1000; // 默认5分钟
    this.startCleanupTimer(cleanupInterval);
  }

  /**
   * 获取单例实例
   */
  public static getInstance(options?: SessionManagerOptions): SessionManager {
    if (!SessionManager.instance) {
      SessionManager.instance = new SessionManager(options);
    }
    return SessionManager.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    if (SessionManager.instance) {
      SessionManager.instance.stopCleanupTimer();
      SessionManager.instance = null;
    }
  }

  /**
   * 创建新会话
   * @param noteId 病历ID（可选）
   * @returns 新创建的会话
   */
  public createSession(noteId?: string): Session {
    // 如果会话数达到上限，清理最老的会话
    if (this.sessions.size >= this.maxSessions) {
      this.cleanupOldestSessions(10); // 清理10个最老的会话
    }

    const now = Date.now();
    const session: Session = {
      id: generateId(),
      noteId: noteId || null,
      createdAt: now,
      updatedAt: now,
      lastAccessedAt: now,
      messages: [],
      context: {},
      isActive: true,
    };

    this.sessions.set(session.id, session);
    return session;
  }

  /**
   * 添加用户消息
   * @param sessionId 会话ID
   * @param text 消息内容
   * @returns 添加的消息
   */
  public addUserMessage(sessionId: string, text: string): UserMessage {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error(`会话不存在: ${sessionId}`);
    }

    const message: UserMessage = {
      id: generateId(),
      role: 'user',
      content: text,
      timestamp: Date.now(),
    };

    session.messages.push(message);
    session.updatedAt = Date.now();
    session.lastAccessedAt = Date.now();

    return message;
  }

  /**
   * 添加助手消息
   * @param sessionId 会话ID
   * @param analysis 分析结果
   * @returns 添加的消息
   */
  public addAssistantMessage(sessionId: string, analysis: AnalysisResult): AssistantMessage {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error(`会话不存在: ${sessionId}`);
    }

    const message: AssistantMessage = {
      id: generateId(),
      role: 'assistant',
      content: this.formatAnalysisAsText(analysis),
      timestamp: Date.now(),
      analysisResult: analysis,
    };

    session.messages.push(message);
    session.updatedAt = Date.now();
    session.lastAccessedAt = Date.now();

    // 更新会话上下文
    session.context.previousAnalysis = analysis;
    if (analysis.issues.length > 0) {
      session.context.noteText = this.extractNoteTextFromAnalysis(analysis);
    }

    return message;
  }

  /**
   * 获取会话
   * @param sessionId 会话ID
   * @returns 会话，不存在则返回null
   */
  public getSession(sessionId: string): Session | null {
    const session = this.sessions.get(sessionId);
    if (!session) {
      return null;
    }

    // 更新最后访问时间
    session.lastAccessedAt = Date.now();
    return session;
  }

  /**
   * 获取会话历史
   * @param sessionId 会话ID
   * @returns 消息列表
   */
  public getSessionHistory(sessionId: string): Message[] {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error(`会话不存在: ${sessionId}`);
    }
    return [...session.messages];
  }

  /**
   * 更新会话上下文
   * @param sessionId 会话ID
   * @param context 新的上下文
   */
  public updateSessionContext(sessionId: string, context: Partial<SessionContext>): void {
    const session = this.getSession(sessionId);
    if (!session) {
      throw new Error(`会话不存在: ${sessionId}`);
    }
    session.context = { ...session.context, ...context };
    session.updatedAt = Date.now();
  }

  /**
   * 关闭会话
   * @param sessionId 会话ID
   */
  public closeSession(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.isActive = false;
      session.updatedAt = Date.now();
    }
  }

  /**
   * 删除会话
   * @param sessionId 会话ID
   */
  public deleteSession(sessionId: string): boolean {
    return this.sessions.delete(sessionId);
  }

  /**
   * 清理过期会话
   */
  public cleanupOldSessions(): number {
    const now = Date.now();
    let cleanedCount = 0;

    for (const [id, session] of this.sessions) {
      if (now - session.lastAccessedAt > this.sessionTTL) {
        this.sessions.delete(id);
        cleanedCount++;
      }
    }

    return cleanedCount;
  }

  /**
   * 清理最老的会话
   * @param count 清理数量
   */
  private cleanupOldestSessions(count: number): void {
    const sessionsArray = Array.from(this.sessions.values());
    sessionsArray.sort((a, b) => a.lastAccessedAt - b.lastAccessedAt);

    const toDelete = sessionsArray.slice(0, count);
    for (const session of toDelete) {
      this.sessions.delete(session.id);
    }
  }

  /**
   * 获取会话统计信息
   */
  public getStats(): SessionStats {
    const sessions = Array.from(this.sessions.values());
    const now = Date.now();

    return {
      totalSessions: sessions.length,
      activeSessions: sessions.filter(s => s.isActive).length,
      oldestSessionAge: sessions.length > 0
        ? Math.max(...sessions.map(s => now - s.createdAt))
        : 0,
      averageMessagesPerSession: sessions.length > 0
        ? sessions.reduce((sum, s) => sum + s.messages.length, 0) / sessions.length
        : 0,
    };
  }

  /**
   * 获取所有活跃会话
   */
  public getActiveSessions(): Session[] {
    return Array.from(this.sessions.values()).filter(s => s.isActive);
  }

  /**
   * 估算会话数据大小（字节）
   */
  private estimateSessionSize(session: Session): number {
    try {
      return Buffer.byteLength(JSON.stringify(session), 'utf8');
    } catch {
      return 0;
    }
  }

  /**
   * 检查是否需要压缩会话
   */
  private needsCompression(session: Session): boolean {
    if (!this.enableCompression) {
      return false;
    }
    return this.estimateSessionSize(session) > this.compressionThreshold;
  }

  /**
   * 压缩会话数据
   */
  private compressSession(session: Session): CompressedSession {
    const messagesJson = JSON.stringify(session.messages);
    const contextJson = JSON.stringify(session.context);

    const compressedMessages = CompressionUtils.gzipSync(messagesJson);
    const compressedContext = CompressionUtils.gzipSync(contextJson);

    return {
      id: session.id,
      noteId: session.noteId,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      lastAccessedAt: session.lastAccessedAt,
      messages: compressedMessages.data,
      context: compressedContext.data,
      isActive: session.isActive,
      isCompressed: true,
    };
  }

  /**
   * 解压会话数据
   */
  private decompressSession(compressed: CompressedSession): Session {
    const messagesJson = CompressionUtils.gunzipSync(compressed.messages);
    const contextJson = CompressionUtils.gunzipSync(compressed.context);

    return {
      id: compressed.id,
      noteId: compressed.noteId,
      createdAt: compressed.createdAt,
      updatedAt: compressed.updatedAt,
      lastAccessedAt: compressed.lastAccessedAt,
      messages: JSON.parse(messagesJson),
      context: JSON.parse(contextJson),
      isActive: compressed.isActive,
    };
  }

  /**
   * 压缩所有需要压缩的会话
   */
  public compressOldSessions(): number {
    let compressedCount = 0;

    for (const [id, session] of this.sessions) {
      if (this.needsCompression(session)) {
        const compressed = this.compressSession(session);
        // 将压缩后的数据存储在内存中（这里只是演示，实际应该持久化到磁盘）
        // 由于 Map 的限制，我们暂时跳过实际的压缩存储
        compressedCount++;
      }
    }

    return compressedCount;
  }

  /**
   * 获取压缩统计信息
   */
  public getCompressionStats(): { totalSize: number; compressedSize: number; savings: number } {
    let totalSize = 0;
    let compressedSize = 0;

    for (const session of this.sessions.values()) {
      const size = this.estimateSessionSize(session);
      totalSize += size;

      if (this.needsCompression(session)) {
        // 估算压缩后的大小（通常可以压缩到原始大小的 10-30%）
        compressedSize += Math.max(size * 0.2, 1024); // 假设压缩率为 20%
      } else {
        compressedSize += size;
      }
    }

    return {
      totalSize,
      compressedSize,
      savings: totalSize - compressedSize,
    };
  }

  /**
   * 启动清理定时器
   */
  private startCleanupTimer(interval: number): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
    }
    this.cleanupTimer = setInterval(() => {
      this.cleanupOldSessions();
      // 同时检查是否需要压缩
      if (this.enableCompression) {
        this.compressOldSessions();
      }
    }, interval);
  }

  /**
   * 停止清理定时器
   */
  public stopCleanupTimer(): void {
    if (this.cleanupTimer) {
      clearInterval(this.cleanupTimer);
      this.cleanupTimer = null;
    }
  }

  /**
   * 将分析结果格式化为文本
   */
  private formatAnalysisAsText(analysis: AnalysisResult): string {
    const parts: string[] = [];

    parts.push(`📊 综合可信度评分：${analysis.overallScore}/100`);
    parts.push(`📋 评级：${analysis.level}`);
    parts.push('');

    if (analysis.issues.length > 0) {
      parts.push('⚠️ 发现的问题：');
      for (const issue of analysis.issues) {
        const severityIcon = issue.severity === 'high' ? '🔴' : issue.severity === 'medium' ? '🟡' : '🟢';
        parts.push(`  ${severityIcon} [${issue.dimension}] ${issue.description}`);
      }
      parts.push('');
    }

    if (analysis.suggestions.length > 0) {
      parts.push('💡 整改建议：');
      for (const suggestion of analysis.suggestions) {
        parts.push(`  • ${suggestion}`);
      }
    }

    return parts.join('\n');
  }

  /**
   * 从分析结果中提取病历文本
   */
  private extractNoteTextFromAnalysis(analysis: AnalysisResult): string {
    // 分析结果中不包含原始文本，返回空
    // 实际文本应该通过 addUserMessage 传入
    return '';
  }
}

// 导出单例获取函数
let sessionManagerInstance: SessionManager | null = null;

export function getSessionManager(options?: SessionManagerOptions): SessionManager {
  if (!sessionManagerInstance) {
    sessionManagerInstance = SessionManager.getInstance(options);
  }
  return sessionManagerInstance;
}

export function resetSessionManager(): void {
  SessionManager.resetInstance();
  sessionManagerInstance = null;
}
