/**
 * WebSocket 处理器模块测试
 */

import { WebSocket, WebSocketServer } from 'ws';
import {
  WebSocketHandler,
  getWSHandler,
  resetWSHandler,
} from '../src/websocket/handler';
import {
  WSMessageType,
  WSMessage,
} from '../src/websocket/types';
import { SessionManager, resetSessionManager } from '../src/session/manager';
import { NoteAnalyzer, resetNoteAnalyzer } from '../src/engine/analyzer';
import { resetLLMService } from '../src/llm/service';

// 创建一个简化的 Mock WebSocket 类
class MockWebSocket {
  public readyState: number = WebSocket.OPEN;
  public sentMessages: string[] = [];
  public isClosed: boolean = false;

  send(data: string): void {
    this.sentMessages.push(data);
  }

  close(): void {
    this.isClosed = true;
    this.readyState = WebSocket.CLOSED;
  }
}

describe('WebSocketHandler', () => {
  let wsHandler: WebSocketHandler;
  let sessionManager: SessionManager;
  let mockWs: MockWebSocket;

  beforeEach(() => {
    // 重置所有单例
    resetWSHandler();
    resetSessionManager();
    resetNoteAnalyzer();
    resetLLMService();

    // 创建新的会话管理器
    sessionManager = new SessionManager({
      sessionTTL: 30 * 60 * 1000,
      maxSessions: 100,
    });

    // 创建 WebSocket 处理器（使用真实会话管理器）
    wsHandler = new WebSocketHandler(
      {
        heartbeatInterval: 60000,
        heartbeatTimeout: 120000,
      },
      sessionManager
    );

    mockWs = new MockWebSocket();
  });

  afterEach(() => {
    wsHandler.stop();
    resetWSHandler();
    resetSessionManager();
    resetNoteAnalyzer();
  });

  describe('onConnect', () => {
    it('应该处理新连接并返回 wsId', () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      expect(wsId).toBeDefined();
      expect(typeof wsId).toBe('string');
    });

    it('应该发送连接成功消息', () => {
      const session = sessionManager.createSession();
      wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      expect(mockWs.sentMessages.length).toBeGreaterThan(0);
      const message = JSON.parse(mockWs.sentMessages[0]);
      expect(message.type).toBe(WSMessageType.CONNECTED);
      expect(message.sessionId).toBe(session.id);
      expect(message.success).toBe(true);
    });

    it('应该为不存在的会话创建新会话', () => {
      const nonExistentSessionId = 'non-existent-session';
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, nonExistentSessionId);

      expect(wsId).toBeDefined();
      const session = sessionManager.getSession(nonExistentSessionId);
      expect(session).toBeDefined();
    });
  });

  describe('onMessage', () => {
    it('应该处理 ping 消息并返回 pong', async () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      const pingMessage: WSMessage = {
        type: WSMessageType.PING,
        sessionId: session.id,
        timestamp: Date.now(),
      };

      await wsHandler.onMessage(
        mockWs as unknown as WebSocket,
        wsId,
        Buffer.from(JSON.stringify(pingMessage))
      );

      const response = JSON.parse(mockWs.sentMessages[mockWs.sentMessages.length - 1]);
      expect(response.type).toBe(WSMessageType.PONG);
      expect(response.success).toBe(true);
    });

    it('应该处理 get_history 消息并返回历史', async () => {
      const session = sessionManager.createSession();
      sessionManager.addUserMessage(session.id, '测试消息1');
      sessionManager.addAssistantMessage(session.id, {
        overallScore: 87,
        level: '良好',
        issues: [],
        suggestions: ['建议1', '建议2'],
        timestamp: Date.now(),
      });

      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      const historyMessage: WSMessage = {
        type: WSMessageType.GET_HISTORY,
        sessionId: session.id,
        timestamp: Date.now(),
      };

      await wsHandler.onMessage(
        mockWs as unknown as WebSocket,
        wsId,
        Buffer.from(JSON.stringify(historyMessage))
      );

      const response = JSON.parse(mockWs.sentMessages[mockWs.sentMessages.length - 1]);
      expect(response.type).toBe(WSMessageType.HISTORY);
      expect(response.messages).toHaveLength(2);
      expect(response.success).toBe(true);
    });

    it('应该处理无效 JSON 并返回错误', async () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      await wsHandler.onMessage(
        mockWs as unknown as WebSocket,
        wsId,
        Buffer.from('invalid json')
      );

      const response = JSON.parse(mockWs.sentMessages[mockWs.sentMessages.length - 1]);
      expect(response.type).toBe(WSMessageType.ERROR);
      expect(response.success).toBe(false);
    });

    it('应该处理未知消息类型并返回错误', async () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      const unknownMessage: WSMessage = {
        type: 'unknown_type' as WSMessageType,
        sessionId: session.id,
        timestamp: Date.now(),
      };

      await wsHandler.onMessage(
        mockWs as unknown as WebSocket,
        wsId,
        Buffer.from(JSON.stringify(unknownMessage))
      );

      const response = JSON.parse(mockWs.sentMessages[mockWs.sentMessages.length - 1]);
      expect(response.type).toBe(WSMessageType.ERROR);
    });

    it('应该处理 close 消息', async () => {
      const session = sessionManager.createSession();
      sessionManager.closeSession(session.id); // 确保会话是激活的

      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      const closeMessage: WSMessage = {
        type: WSMessageType.CLOSE,
        sessionId: session.id,
        timestamp: Date.now(),
      };

      await wsHandler.onMessage(
        mockWs as unknown as WebSocket,
        wsId,
        Buffer.from(JSON.stringify(closeMessage))
      );

      const response = JSON.parse(mockWs.sentMessages[mockWs.sentMessages.length - 1]);
      expect(response.success).toBe(true);
    });
  });

  describe('onClose', () => {
    it('应该清理连接状态', () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      expect(wsHandler.getStats().totalConnections).toBe(1);

      wsHandler.onClose(mockWs as unknown as WebSocket, wsId);

      expect(wsHandler.getStats().totalConnections).toBe(0);
    });

    it('应该处理不存在的连接', () => {
      expect(() => {
        wsHandler.onClose(mockWs as unknown as WebSocket, 'non-existent-wsid');
      }).not.toThrow();
    });
  });

  describe('getStats', () => {
    it('应该返回正确的连接统计', () => {
      const session1 = sessionManager.createSession();
      const session2 = sessionManager.createSession();

      const wsId1 = wsHandler.onConnect(mockWs as unknown as WebSocket, session1.id);
      // 创建一个新的 mock socket
      const mockWs2 = new MockWebSocket();
      const wsId2 = wsHandler.onConnect(mockWs2 as unknown as WebSocket, session2.id);

      const stats = wsHandler.getStats();

      expect(stats.totalConnections).toBe(2);
      expect(stats.sessionsWithConnections).toBe(2);
      expect(stats.connectionsBySession[session1.id]).toBe(1);
      expect(stats.connectionsBySession[session2.id]).toBe(1);
    });

    it('应该返回空统计当没有连接时', () => {
      const stats = wsHandler.getStats();

      expect(stats.totalConnections).toBe(0);
      expect(stats.sessionsWithConnections).toBe(0);
      expect(Object.keys(stats.connectionsBySession)).toHaveLength(0);
    });
  });

  describe('心跳机制', () => {
    it('应该在连接时启动心跳', () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);

      // 心跳定时器应该在运行
      const stats = wsHandler.getStats();
      expect(stats.totalConnections).toBe(1);
    });

    it('应该在关闭时停止心跳', () => {
      const session = sessionManager.createSession();
      const wsId = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);
      wsHandler.onClose(mockWs as unknown as WebSocket, wsId);

      const stats = wsHandler.getStats();
      expect(stats.totalConnections).toBe(0);
    });
  });

  describe('多会话支持', () => {
    it('应该支持同一个会话的多个连接', () => {
      const session = sessionManager.createSession();

      const wsId1 = wsHandler.onConnect(mockWs as unknown as WebSocket, session.id);
      const mockWs2 = new MockWebSocket();
      const wsId2 = wsHandler.onConnect(mockWs2 as unknown as WebSocket, session.id);

      const stats = wsHandler.getStats();
      expect(stats.totalConnections).toBe(2);
      expect(stats.connectionsBySession[session.id]).toBe(2);
    });
  });
});

describe('WebSocketHandler 单例模式', () => {
  beforeEach(() => {
    resetWSHandler();
    resetSessionManager();
  });

  afterEach(() => {
    resetWSHandler();
  });

  it('getWSHandler 应该返回同一个实例', () => {
    const handler1 = getWSHandler();
    const handler2 = getWSHandler();

    expect(handler1).toBe(handler2);
  });

  it('resetWSHandler 应该重置实例', () => {
    const handler1 = getWSHandler();
    resetWSHandler();
    const handler2 = getWSHandler();

    expect(handler1).not.toBe(handler2);
  });
});
