/**
 * 会话管理模块测试
 */

import {
  SessionManager,
  getSessionManager,
  resetSessionManager,
} from '../src/session/manager';
import {
  Session,
  Message,
  AnalysisResult,
} from '../src/session/types';

describe('SessionManager', () => {
  let sessionManager: SessionManager;

  beforeEach(() => {
    // 重置单例，创建新实例
    resetSessionManager();
    sessionManager = new SessionManager({
      sessionTTL: 30 * 60 * 1000, // 30分钟
      maxSessions: 100,
      cleanupInterval: 5 * 60 * 1000,
    });
  });

  afterEach(() => {
    sessionManager.stopCleanupTimer();
    resetSessionManager();
  });

  describe('createSession', () => {
    it('应该创建一个新会话', () => {
      const session = sessionManager.createSession('note-001');

      expect(session).toBeDefined();
      expect(session.id).toBeDefined();
      expect(session.noteId).toBe('note-001');
      expect(session.messages).toHaveLength(0);
      expect(session.isActive).toBe(true);
      expect(session.createdAt).toBeDefined();
      expect(session.updatedAt).toBeDefined();
    });

    it('应该创建没有noteId的会话', () => {
      const session = sessionManager.createSession();

      expect(session).toBeDefined();
      expect(session.noteId).toBeNull();
    });

    it('应该为不同会话生成不同的ID', () => {
      const session1 = sessionManager.createSession();
      const session2 = sessionManager.createSession();

      expect(session1.id).not.toBe(session2.id);
    });
  });

  describe('getSession', () => {
    it('应该返回已存在的会话', () => {
      const created = sessionManager.createSession('note-001');
      const retrieved = sessionManager.getSession(created.id);

      expect(retrieved).toBeDefined();
      expect(retrieved?.id).toBe(created.id);
      expect(retrieved?.noteId).toBe('note-001');
    });

    it('应该返回null对于不存在的会话', () => {
      const result = sessionManager.getSession('non-existent-id');

      expect(result).toBeNull();
    });
  });

  describe('addUserMessage', () => {
    it('应该添加用户消息到会话', () => {
      const session = sessionManager.createSession('note-001');
      const message = sessionManager.addUserMessage(session.id, '这是测试消息');

      expect(message).toBeDefined();
      expect(message.role).toBe('user');
      expect(message.content).toBe('这是测试消息');
      expect(message.id).toBeDefined();
      expect(message.timestamp).toBeDefined();
    });

    it('应该增加会话中的消息数量', () => {
      const session = sessionManager.createSession();
      expect(session.messages).toHaveLength(0);

      sessionManager.addUserMessage(session.id, '消息1');
      sessionManager.addUserMessage(session.id, '消息2');

      const updated = sessionManager.getSession(session.id);
      expect(updated?.messages).toHaveLength(2);
    });

    it('应该更新会话的updatedAt和lastAccessedAt', () => {
      const session = sessionManager.createSession();
      const originalUpdatedAt = session.updatedAt;

      // 等待一小段时间
      const startTime = Date.now();
      while (Date.now() - startTime < 10) {}

      sessionManager.addUserMessage(session.id, '测试消息');

      const updated = sessionManager.getSession(session.id);
      expect(updated!.updatedAt).toBeGreaterThanOrEqual(originalUpdatedAt);
    });

    it('应该抛出错误当会话不存在时', () => {
      expect(() => {
        sessionManager.addUserMessage('non-existent', '测试消息');
      }).toThrow('会话不存在');
    });
  });

  describe('addAssistantMessage', () => {
    it('应该添加助手消息到会话', () => {
      const session = sessionManager.createSession();
      const analysis: AnalysisResult = {
        overallScore: 85,
        level: '良好',
        issues: [],
        suggestions: ['建议1'],
        timestamp: Date.now(),
      };

      const message = sessionManager.addAssistantMessage(session.id, analysis);

      expect(message).toBeDefined();
      expect(message.role).toBe('assistant');
      expect(message.analysisResult).toBeDefined();
      expect(message.analysisResult?.overallScore).toBe(85);
    });

    it('应该包含分析结果的文本描述', () => {
      const session = sessionManager.createSession();
      const analysis: AnalysisResult = {
        overallScore: 85,
        level: '良好',
        issues: [
          { dimension: 'consistency', category: '信息不一致', description: '主诉与现病史不一致', severity: 'medium' },
        ],
        suggestions: ['建议1'],
        timestamp: Date.now(),
      };

      const message = sessionManager.addAssistantMessage(session.id, analysis);

      expect(message.content).toContain('85');
      expect(message.content).toContain('良好');
      expect(message.content).toContain('主诉与现病史不一致');
    });

    it('应该更新会话上下文', () => {
      const session = sessionManager.createSession();
      const analysis: AnalysisResult = {
        overallScore: 85,
        level: '良好',
        issues: [],
        suggestions: [],
        timestamp: Date.now(),
      };

      sessionManager.addAssistantMessage(session.id, analysis);

      const updated = sessionManager.getSession(session.id);
      expect(updated?.context.previousAnalysis).toBeDefined();
    });
  });

  describe('getSessionHistory', () => {
    it('应该返回完整的消息历史', () => {
      const session = sessionManager.createSession();
      sessionManager.addUserMessage(session.id, '用户消息1');
      sessionManager.addUserMessage(session.id, '用户消息2');

      const analysis: AnalysisResult = {
        overallScore: 90,
        level: '优秀',
        issues: [],
        suggestions: [],
        timestamp: Date.now(),
      };
      sessionManager.addAssistantMessage(session.id, analysis);

      const history = sessionManager.getSessionHistory(session.id);

      expect(history).toHaveLength(3);
      expect(history[0].role).toBe('user');
      expect(history[1].role).toBe('user');
      expect(history[2].role).toBe('assistant');
    });

    it('应该返回消息的副本而非原始引用', () => {
      const session = sessionManager.createSession();
      sessionManager.addUserMessage(session.id, '测试消息');

      const history = sessionManager.getSessionHistory(session.id);
      history.push({ id: 'fake', role: 'user', content: '篡改', timestamp: Date.now() });

      const current = sessionManager.getSession(session.id);
      expect(current?.messages).toHaveLength(1);
    });
  });

  describe('closeSession', () => {
    it('应该将会话标记为非活跃', () => {
      const session = sessionManager.createSession();
      expect(session.isActive).toBe(true);

      sessionManager.closeSession(session.id);

      const updated = sessionManager.getSession(session.id);
      expect(updated?.isActive).toBe(false);
    });
  });

  describe('deleteSession', () => {
    it('应该删除会话', () => {
      const session = sessionManager.createSession();
      const sessionId = session.id;

      const deleted = sessionManager.deleteSession(sessionId);
      expect(deleted).toBe(true);

      const retrieved = sessionManager.getSession(sessionId);
      expect(retrieved).toBeNull();
    });

    it('应该返回false当会话不存在时', () => {
      const deleted = sessionManager.deleteSession('non-existent');

      expect(deleted).toBe(false);
    });
  });

  describe('cleanupOldSessions', () => {
    it('应该清理过期会话', () => {
      // 创建一个短TTL的会话管理器
      const shortTTLManager = new SessionManager({
        sessionTTL: 100, // 100毫秒
        maxSessions: 10,
        cleanupInterval: 1000,
      });

      const session1 = shortTTLManager.createSession('note-001');
      const session2 = shortTTLManager.createSession('note-002');

      // 等待会话过期
      return new Promise<void>(resolve => {
        setTimeout(() => {
          const cleaned = shortTTLManager.cleanupOldSessions();
          expect(cleaned).toBe(2);

          expect(shortTTLManager.getSession(session1.id)).toBeNull();
          expect(shortTTLManager.getSession(session2.id)).toBeNull();

          shortTTLManager.stopCleanupTimer();
          resolve();
        }, 150);
      });
    });

    it('不应该清理未过期的会话', () => {
      const session = sessionManager.createSession();

      const cleaned = sessionManager.cleanupOldSessions();

      expect(cleaned).toBe(0);
      expect(sessionManager.getSession(session.id)).toBeDefined();
    });
  });

  describe('getStats', () => {
    it('应该返回正确的统计信息', () => {
      sessionManager.createSession('note-001');
      sessionManager.createSession('note-002');
      const session3 = sessionManager.createSession('note-003');

      const stats = sessionManager.getStats();

      expect(stats.totalSessions).toBe(3);
      expect(stats.activeSessions).toBe(3);
      expect(stats.averageMessagesPerSession).toBe(0);
    });

    it('应该计算平均消息数', () => {
      const session1 = sessionManager.createSession();
      const session2 = sessionManager.createSession();

      sessionManager.addUserMessage(session1.id, '消息1');
      sessionManager.addUserMessage(session2.id, '消息1');
      sessionManager.addUserMessage(session2.id, '消息2');

      const stats = sessionManager.getStats();

      expect(stats.averageMessagesPerSession).toBe(1.5); // (1+2)/2 = 1.5
      expect(stats.totalSessions).toBe(2);
    });
  });

  describe('getActiveSessions', () => {
    it('应该返回所有活跃会话', () => {
      const session1 = sessionManager.createSession();
      const session2 = sessionManager.createSession();

      sessionManager.closeSession(session2.id);

      const activeSessions = sessionManager.getActiveSessions();

      expect(activeSessions).toHaveLength(1);
      expect(activeSessions[0].id).toBe(session1.id);
    });
  });

  describe('updateSessionContext', () => {
    it('应该更新会话上下文', () => {
      const session = sessionManager.createSession();

      sessionManager.updateSessionContext(session.id, {
        noteText: '病历文本',
        focusDimensions: ['consistency', 'completeness'],
      });

      const updated = sessionManager.getSession(session.id);
      expect(updated?.context.noteText).toBe('病历文本');
      expect(updated?.context.focusDimensions).toEqual(['consistency', 'completeness']);
    });
  });

  describe('单例模式', () => {
    it('getSessionManager应该返回相同实例', () => {
      const instance1 = getSessionManager();
      const instance2 = getSessionManager();

      expect(instance1).toBe(instance2);
    });

    it('resetSessionManager应该重置单例', () => {
      const instance1 = getSessionManager();
      resetSessionManager();
      const instance2 = getSessionManager();

      expect(instance1).not.toBe(instance2);
    });
  });

  describe('会话上限', () => {
    it('应该清理最老的会话当达到上限时', () => {
      const limitedManager = new SessionManager({
        sessionTTL: 30 * 60 * 1000,
        maxSessions: 5,
      });

      // 创建6个会话
      const sessions = [];
      for (let i = 0; i < 6; i++) {
        sessions.push(limitedManager.createSession(`note-${i}`));
      }

      // 第一个创建的会话应该被清理
      expect(limitedManager.getSession(sessions[0].id)).toBeNull();
      // 其他会话应该还在
      for (let i = 1; i < 6; i++) {
        expect(limitedManager.getSession(sessions[i].id)).toBeDefined();
      }

      limitedManager.stopCleanupTimer();
    });
  });
});
