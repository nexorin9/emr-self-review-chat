/**
 * WebSocket 处理器
 * 负责处理 WebSocket 连接、消息、心跳和流式分析
 */

import { WebSocket, WebSocketServer } from 'ws';
import {
  WSMessage,
  WSMessageType,
  WSResponse,
  WSConnectionState,
  WSHandlerOptions,
} from './types';
import { getSessionManager, SessionManager } from '../session/manager';
import { AnalysisResult as SessionAnalysisResult } from '../session/types';
import { getNoteAnalyzer, NoteAnalyzer, AnalysisContext, AnalysisResult as EngineAnalysisResult } from '../engine/analyzer';
import { getLLMService, LLMService } from '../llm/service';

/**
 * 生成唯一 ID
 */
function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 11)}`;
}

/**
 * 将引擎分析结果转换为会话分析结果格式
 */
function transformAnalysisResult(analysis: EngineAnalysisResult): SessionAnalysisResult {
  return {
    overallScore: analysis.overallScore,
    level: analysis.level,
    issues: analysis.allIssues.map(issue => ({
      dimension: issue.dimension,
      category: issue.category,
      description: issue.description,
      severity: issue.severity,
    })),
    suggestions: analysis.suggestions,
    timestamp: analysis.timestamp,
  };
}

/**
 * WebSocket 消息处理结果
 */
interface MessageHandlerResult {
  response?: WSResponse;
  isStreaming?: boolean;
}

/**
 * WebSocket 处理器类
 */
export class WebSocketHandler {
  private wss: WebSocketServer | null = null;
  private connections: Map<string, WSConnectionState> = new Map();
  private sessionToWsMap: Map<string, Set<string>> = new Map();
  private heartbeatTimers: Map<string, NodeJS.Timeout> = new Map();
  private sessionManager: SessionManager;
  private noteAnalyzer: NoteAnalyzer;
  private llmService: LLMService;
  private options: Required<WSHandlerOptions>;
  private static instance: WebSocketHandler | null = null;

  constructor(
    options: WSHandlerOptions = {},
    sessionManager?: SessionManager,
    noteAnalyzer?: NoteAnalyzer,
    llmService?: LLMService
  ) {
    this.options = {
      heartbeatInterval: options.heartbeatInterval ?? 30000,
      heartbeatTimeout: options.heartbeatTimeout ?? 60000,
      maxMessageSize: options.maxMessageSize ?? 10 * 1024 * 1024,
    };
    this.sessionManager = sessionManager || getSessionManager();
    this.noteAnalyzer = noteAnalyzer || getNoteAnalyzer();
    this.llmService = llmService || getLLMService();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(options?: WSHandlerOptions): WebSocketHandler {
    if (!WebSocketHandler.instance) {
      WebSocketHandler.instance = new WebSocketHandler(options);
    }
    return WebSocketHandler.instance;
  }

  /**
   * 重置单例实例（用于测试）
   */
  public static resetInstance(): void {
    if (WebSocketHandler.instance) {
      WebSocketHandler.instance.stop();
      WebSocketHandler.instance = null;
    }
  }

  /**
   * 初始化 WebSocket 服务器
   */
  public initialize(wss: WebSocketServer): void {
    this.wss = wss;
  }

  /**
   * 处理新连接
   */
  public onConnect(ws: WebSocket, sessionId: string): string {
    const wsId = generateId();
    const now = Date.now();

    // 创建连接状态
    const state: WSConnectionState = {
      sessionId,
      wsId,
      connectedAt: now,
      lastActiveAt: now,
      isAuthenticated: false,
      subscriptions: new Set(['analyze']),
    };

    // 存储连接
    this.connections.set(wsId, state);

    // 建立 session 到 ws 的映射
    if (!this.sessionToWsMap.has(sessionId)) {
      this.sessionToWsMap.set(sessionId, new Set());
    }
    this.sessionToWsMap.get(sessionId)!.add(wsId);

    // 确保会话存在
    let session = this.sessionManager.getSession(sessionId);
    if (!session) {
      session = this.sessionManager.createSession(sessionId);
    }

    // 启动心跳
    this.startHeartbeat(ws, wsId);

    // 发送连接成功消息
    this.send(ws, {
      type: WSMessageType.CONNECTED,
      sessionId,
      timestamp: now,
      success: true,
    });

    console.log(`[WebSocket] 客户端连接: ${sessionId} (wsId: ${wsId})`);
    return wsId;
  }

  /**
   * 处理接收到的消息
   */
  public async onMessage(ws: WebSocket, wsId: string, data: Buffer): Promise<MessageHandlerResult> {
    const state = this.connections.get(wsId);
    if (!state) {
      // 无法确定 sessionId，使用空字符串
      const errorResponse = this.createError(wsId, '连接状态不存在');
      this.send(ws, errorResponse);
      return { response: errorResponse };
    }

    // 更新最后活跃时间
    state.lastActiveAt = Date.now();

    // 解析消息
    let message: WSMessage;
    try {
      const rawMessage = JSON.parse(data.toString());
      message = this.parseMessage(rawMessage);
    } catch (error) {
      const errorResponse = this.createError(state.sessionId, '无效的 JSON 格式');
      this.send(ws, errorResponse);
      return { response: errorResponse };
    }

    // 更新连接状态
    state.lastActiveAt = Date.now();

    // 处理不同类型的消息
    switch (message.type) {
      case WSMessageType.ANALYZE:
        return this.handleAnalyze(ws, state, message);

      case WSMessageType.GET_HISTORY: {
        const result = this.handleGetHistory(state);
        if (result.response) {
          this.send(ws, result.response);
        }
        return result;
      }

      case WSMessageType.PING: {
        const result = this.handlePing(state);
        if (result.response) {
          this.send(ws, result.response);
        }
        return result;
      }

      case WSMessageType.CLOSE: {
        const result = this.handleClose(state);
        if (result.response) {
          this.send(ws, result.response);
        }
        return result;
      }

      default: {
        const errorResponse = this.createError(state.sessionId, `未知消息类型: ${message.type}`);
        this.send(ws, errorResponse);
        return { response: errorResponse };
      }
    }
  }

  /**
   * 处理连接关闭
   */
  public onClose(ws: WebSocket, wsId: string): void {
    const state = this.connections.get(wsId);
    if (!state) {
      return;
    }

    // 清理心跳定时器
    this.stopHeartbeat(wsId);

    // 从 session 映射中移除
    const wsSet = this.sessionToWsMap.get(state.sessionId);
    if (wsSet) {
      wsSet.delete(wsId);
      if (wsSet.size === 0) {
        this.sessionToWsMap.delete(state.sessionId);
      }
    }

    // 移除连接
    this.connections.delete(wsId);

    console.log(`[WebSocket] 客户端断开: ${state.sessionId} (wsId: ${wsId})`);
  }

  /**
   * 处理 WebSocket 错误
   */
  public onError(ws: WebSocket, wsId: string, error: Error): void {
    const state = this.connections.get(wsId);
    console.error(`[WebSocket] 错误 (wsId: ${wsId}, sessionId: ${state?.sessionId}):`, error);

    // 发送错误消息
    if (state) {
      this.send(ws, this.createError(state.sessionId, `WebSocket 错误: ${error.message}`));
    }
  }

  /**
   * 流式分析病历文本
   */
  public async streamAnalysis(
    sessionId: string,
    text: string,
    ws: WebSocket
  ): Promise<void> {
    const context: AnalysisContext = { noteId: sessionId };

    try {
      // 1. 先发送开始信号
      this.send(ws, {
        type: WSMessageType.STREAM_CHUNK,
        sessionId,
        chunk: '开始分析...',
        timestamp: Date.now(),
        success: true,
        isFinal: false,
      });

      // 2. 使用流式 LLM 调用
      const messages = [
        { role: 'user' as const, content: text },
      ];

      let fullResponse = '';
      let chunkCount = 0;

      for await (const chunk of this.llmService.streamChat(messages)) {
        fullResponse += chunk;
        chunkCount++;

        // 每收到一定数量的片段，发送一次更新
        if (chunkCount % 5 === 0) {
          this.send(ws, {
            type: WSMessageType.STREAM_CHUNK,
            sessionId,
            chunk: fullResponse,
            timestamp: Date.now(),
            success: true,
            isFinal: false,
          });
        }
      }

      // 3. 发送最终片段
      this.send(ws, {
        type: WSMessageType.STREAM_CHUNK,
        sessionId,
        chunk: fullResponse,
        timestamp: Date.now(),
        success: true,
        isFinal: true,
      });

      // 4. 添加到会话历史
      this.sessionManager.addUserMessage(sessionId, text);
      const analysis = await this.noteAnalyzer.analyzeFragment(text, context);
      this.sessionManager.addAssistantMessage(sessionId, transformAnalysisResult(analysis));

      // 5. 发送完成信号
      this.send(ws, {
        type: WSMessageType.STREAM_END,
        sessionId,
        finalResult: this.formatAnalysisResult(analysis),
        score: analysis.overallScore,
        issueCount: analysis.allIssues.length,
        timestamp: Date.now(),
        success: true,
      });
    } catch (error) {
      console.error(`[WebSocket] 流式分析错误 (sessionId: ${sessionId}):`, error);
      this.send(ws, {
        type: WSMessageType.STREAM_ERROR,
        sessionId,
        error: `分析失败: ${(error as Error).message}`,
        timestamp: Date.now(),
        success: false,
      });
    }
  }

  /**
   * 启动心跳
   */
  private startHeartbeat(ws: WebSocket, wsId: string): void {
    // 清除现有心跳
    this.stopHeartbeat(wsId);

    // 启动定期 ping
    const timer = setInterval(() => {
      const state = this.connections.get(wsId);
      if (!state) {
        this.stopHeartbeat(wsId);
        return;
      }

      // 检查是否超时
      if (Date.now() - state.lastActiveAt > this.options.heartbeatTimeout) {
        console.log(`[WebSocket] 心跳超时，关闭连接: ${wsId}`);
        this.stopHeartbeat(wsId);
        ws.close();
        return;
      }

      // 发送心跳
      this.send(ws, {
        type: WSMessageType.PONG,
        sessionId: state.sessionId,
        timestamp: Date.now(),
        success: true,
      });
    }, this.options.heartbeatInterval);

    this.heartbeatTimers.set(wsId, timer);
  }

  /**
   * 停止心跳
   */
  private stopHeartbeat(wsId: string): void {
    const timer = this.heartbeatTimers.get(wsId);
    if (timer) {
      clearInterval(timer);
      this.heartbeatTimers.delete(wsId);
    }
  }

  /**
   * 处理分析消息
   */
  private async handleAnalyze(
    ws: WebSocket,
    state: WSConnectionState,
    message: WSMessage
  ): Promise<MessageHandlerResult> {
    if (!message.text) {
      return {
        response: this.createError(state.sessionId, '分析文本不能为空'),
      };
    }

    const isStreaming = message.streaming ?? true;

    if (isStreaming) {
      // 流式分析
      await this.streamAnalysis(state.sessionId, message.text, ws);
      return { isStreaming: true };
    } else {
      // 非流式分析
      try {
        const context: AnalysisContext = { noteId: state.sessionId };
        const analysis = await this.noteAnalyzer.analyzeFragment(message.text, context);

        // 添加到会话历史
        this.sessionManager.addUserMessage(state.sessionId, message.text);
        this.sessionManager.addAssistantMessage(state.sessionId, transformAnalysisResult(analysis));

        return {
          response: {
            type: WSMessageType.ANALYZE_RESPONSE,
            sessionId: state.sessionId,
            timestamp: Date.now(),
            success: true,
            result: this.formatAnalysisResult(analysis),
            score: analysis.overallScore,
            issueCount: analysis.allIssues.length,
          },
        };
      } catch (error) {
        return {
          response: this.createError(state.sessionId, `分析失败: ${(error as Error).message}`),
        };
      }
    }
  }

  /**
   * 处理获取历史消息
   */
  private handleGetHistory(state: WSConnectionState): MessageHandlerResult {
    try {
      const history = this.sessionManager.getSessionHistory(state.sessionId);
      return {
        response: {
          type: WSMessageType.HISTORY,
          sessionId: state.sessionId,
          timestamp: Date.now(),
          success: true,
          messages: history.map((msg) => ({
            id: msg.id,
            role: msg.role,
            content: msg.content,
            timestamp: msg.timestamp,
          })),
        },
      };
    } catch (error) {
      return {
        response: this.createError(state.sessionId, `获取历史失败: ${(error as Error).message}`),
      };
    }
  }

  /**
   * 处理心跳
   */
  private handlePing(state: WSConnectionState): MessageHandlerResult {
    return {
      response: {
        type: WSMessageType.PONG,
        sessionId: state.sessionId,
        timestamp: Date.now(),
        success: true,
      },
    };
  }

  /**
   * 处理关闭
   */
  private handleClose(state: WSConnectionState): MessageHandlerResult {
    this.sessionManager.closeSession(state.sessionId);
    return {
      response: {
        type: WSMessageType.CONNECTED,
        sessionId: state.sessionId,
        timestamp: Date.now(),
        success: true,
      },
    };
  }

  /**
   * 格式化分析结果
   */
  private formatAnalysisResult(analysis: {
    overallScore: number;
    level: string;
    allIssues: Array<{
      dimension: string;
      description: string;
      severity: string;
    }>;
    suggestions: string[];
  }): string {
    const parts: string[] = [];

    parts.push(`📊 综合可信度评分：${analysis.overallScore}/100`);
    parts.push(`📋 评级：${analysis.level}`);
    parts.push('');

    if (analysis.allIssues.length > 0) {
      parts.push(`⚠️ 发现 ${analysis.allIssues.length} 个问题：`);
      for (const issue of analysis.allIssues.slice(0, 10)) {
        const severityIcon =
          issue.severity === 'high' ? '🔴' : issue.severity === 'medium' ? '🟡' : '🟢';
        parts.push(`  ${severityIcon} [${issue.dimension}] ${issue.description}`);
      }
      if (analysis.allIssues.length > 10) {
        parts.push(`  ... 还有 ${analysis.allIssues.length - 10} 个问题`);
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
   * 发送消息到客户端
   */
  private send(ws: WebSocket, message: WSResponse): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  /**
   * 创建错误响应
   */
  private createError(sessionId: string, error: string): WSResponse {
    return {
      type: WSMessageType.ERROR,
      sessionId,
      timestamp: Date.now(),
      success: false,
      error,
    };
  }

  /**
   * 解析消息
   */
  private parseMessage(raw: Record<string, unknown>): WSMessage {
    return {
      type: raw.type as WSMessageType,
      sessionId: raw.sessionId as string | undefined,
      text: raw.text as string | undefined,
      streaming: raw.streaming as boolean | undefined,
      timestamp: raw.timestamp as number | undefined,
      data: raw.data as Record<string, unknown> | undefined,
    };
  }

  /**
   * 获取连接统计
   */
  public getStats(): {
    totalConnections: number;
    sessionsWithConnections: number;
    connectionsBySession: Record<string, number>;
  } {
    const connectionsBySession: Record<string, number> = {};
    let sessionsWithConnections = 0;

    for (const [sessionId, wsSet] of this.sessionToWsMap) {
      connectionsBySession[sessionId] = wsSet.size;
      if (wsSet.size > 0) {
        sessionsWithConnections++;
      }
    }

    return {
      totalConnections: this.connections.size,
      sessionsWithConnections,
      connectionsBySession,
    };
  }

  /**
   * 停止 WebSocket 处理器
   */
  public stop(): void {
    // 清除所有心跳
    for (const wsId of this.heartbeatTimers.keys()) {
      this.stopHeartbeat(wsId);
    }

    // 关闭所有连接
    for (const [wsId, state] of this.connections) {
      // 注意：这里无法直接关闭 WebSocket，需要在外部处理
      console.log(`[WebSocket] 清理连接: ${state.sessionId} (wsId: ${wsId})`);
    }

    // 清空映射
    this.connections.clear();
    this.sessionToWsMap.clear();
    this.wss = null;
  }
}

// 导出单例获取函数
let wsHandlerInstance: WebSocketHandler | null = null;

export function getWSHandler(options?: WSHandlerOptions): WebSocketHandler {
  if (!wsHandlerInstance) {
    wsHandlerInstance = WebSocketHandler.getInstance(options);
  }
  return wsHandlerInstance;
}

export function resetWSHandler(): void {
  WebSocketHandler.resetInstance();
  wsHandlerInstance = null;
}
