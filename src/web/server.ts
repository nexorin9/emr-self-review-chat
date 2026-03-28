/**
 * Express Web 服务器
 * 提供病历自审 Web 界面和 API
 */

import express, { Express, Request, Response, NextFunction } from 'express';
import path from 'path';
import { WebSocketServer, WebSocket } from 'ws';
import { getConfig } from '../config';
import { getSessionManager } from '../session/manager';
import { getCacheManager } from '../cache/manager';
import { getMonitoringCollector, MonitoringCollector } from '../monitoring/stats';

// 扩展 Express Request 类型以包含 sessionId
declare global {
  namespace Express {
    interface Request {
      sessionId?: string;
    }
  }
}

/**
 * Web 服务器选项
 */
export interface WebServerOptions {
  /** 端口号，默认从配置读取 */
  port?: number;
  /** 是否启用 WebSocket */
  enableWebSocket?: boolean;
}

/**
 * Web 服务器类
 */
export class WebServer {
  private app: Express;
  private server: ReturnType<Express['listen']> | null = null;
  private wss: WebSocketServer | null = null;
  private port: number;
  private enableWebSocket: boolean;

  constructor(options: WebServerOptions = {}) {
    const config = getConfig();
    this.app = express();
    this.port = options.port ?? config.PORT;
    this.enableWebSocket = options.enableWebSocket ?? true;

    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  /**
   * 创建 Express 应用
   */
  public createApp(): Express {
    return this.app;
  }

  /**
   * 配置中间件
   */
  private setupMiddleware(): void {
    // 解析 JSON 请求体
    this.app.use(express.json());

    // 解析 URL 编码的请求体
    this.app.use(express.urlencoded({ extended: true }));

    // 静态文件服务（public/ 目录）
    const publicPath = path.resolve(process.cwd(), 'public');
    this.app.use(express.static(publicPath));

    // 响应时间记录中间件
    this.app.use((req: Request, res: Response, next: NextFunction) => {
      const startTime = Date.now();

      // 监听响应完成事件
      res.on('finish', () => {
        const duration = Date.now() - startTime;
        const isError = res.statusCode >= 400;
        const collector = getMonitoringCollector();
        collector.recordResponse(duration, isError);
      });

      next();
    });

    // 请求日志中间件
    this.app.use((req: Request, _res: Response, next: NextFunction) => {
      console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
      next();
    });
  }

  /**
   * 配置路由
   */
  private setupRoutes(): void {
    // 根路由 - 渲染 index.ejs
    this.app.get('/', (_req: Request, res: Response) => {
      res.render('index', {
        title: '病历实时自审系统',
        description: '在病历书写过程中，LLM实时分析文本一致性、信息完整度、时间逻辑矛盾',
      });
    });

    // 创建会话
    this.app.post('/api/sessions', (req: Request, res: Response) => {
      try {
        const { noteId } = req.body;
        const sessionManager = getSessionManager();
        const session = sessionManager.createSession(noteId);

        res.status(201).json({
          success: true,
          data: {
            id: session.id,
            noteId: session.noteId,
            createdAt: session.createdAt,
          },
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '创建会话失败',
        });
      }
    });

    // 获取会话
    this.app.get('/api/sessions/:id', (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        const sessionManager = getSessionManager();
        const session = sessionManager.getSession(id);

        if (!session) {
          res.status(404).json({
            success: false,
            error: '会话不存在',
          });
          return;
        }

        res.json({
          success: true,
          data: {
            id: session.id,
            noteId: session.noteId,
            createdAt: session.createdAt,
            updatedAt: session.updatedAt,
            isActive: session.isActive,
            messageCount: session.messages.length,
          },
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取会话失败',
        });
      }
    });

    // 获取会话历史
    this.app.get('/api/sessions/:id/history', (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        const sessionManager = getSessionManager();
        const session = sessionManager.getSession(id);

        if (!session) {
          res.status(404).json({
            success: false,
            error: '会话不存在',
          });
          return;
        }

        res.json({
          success: true,
          data: session.messages,
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取会话历史失败',
        });
      }
    });

    // 删除会话
    this.app.delete('/api/sessions/:id', (req: Request, res: Response) => {
      try {
        const { id } = req.params;
        const sessionManager = getSessionManager();
        const deleted = sessionManager.deleteSession(id);

        if (!deleted) {
          res.status(404).json({
            success: false,
            error: '会话不存在',
          });
          return;
        }

        res.json({
          success: true,
          message: '会话已删除',
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '删除会话失败',
        });
      }
    });

    // 获取会话统计
    this.app.get('/api/stats', (_req: Request, res: Response) => {
      try {
        const sessionManager = getSessionManager();
        const stats = sessionManager.getStats();

        res.json({
          success: true,
          data: stats,
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取统计失败',
        });
      }
    });

    // 健康检查端点
    this.app.get('/health', (_req: Request, res: Response) => {
      const collector = getMonitoringCollector();
      res.json({
        status: 'healthy',
        uptime: collector.formatUptime(),
        timestamp: new Date().toISOString(),
      });
    });

    // 完整指标端点
    this.app.get('/metrics', (_req: Request, res: Response) => {
      try {
        const collector = getMonitoringCollector();
        const sessionManager = getSessionManager();
        const cacheManager = getCacheManager();

        const stats = collector.getStats(
          sessionManager.getStats(),
          cacheManager.getStats()
        );

        res.json({
          success: true,
          data: stats,
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取指标失败',
        });
      }
    });

    // 缓存统计端点
    this.app.get('/cache-stats', (_req: Request, res: Response) => {
      try {
        const cacheManager = getCacheManager();
        const stats = cacheManager.getStats();

        res.json({
          success: true,
          data: stats,
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取缓存统计失败',
        });
      }
    });

    // 活跃会话数端点
    this.app.get('/sessions/count', (_req: Request, res: Response) => {
      try {
        const sessionManager = getSessionManager();
        const stats = sessionManager.getStats();

        res.json({
          success: true,
          data: {
            totalSessions: stats.totalSessions,
            activeSessions: stats.activeSessions,
            averageMessagesPerSession: stats.averageMessagesPerSession,
          },
        });
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error instanceof Error ? error.message : '获取会话数失败',
        });
      }
    });

    // WebSocket 升级端点
    this.app.use('/ws/sessions/:id', (req: Request, _res: Response, next: NextFunction) => {
      req.sessionId = req.params.id;
      next();
    });
  }

  /**
   * 配置 WebSocket
   * 注意：完整的 WebSocket 处理将在 Task #8 中实现
   */
  private setupWebSocket(): void {
    if (!this.enableWebSocket) {
      return;
    }

    this.wss = new WebSocketServer({
      noServer: true,
    });

    this.wss.on('connection', (ws: WebSocket, sessionId: string) => {
      console.log(`[WebSocket] 客户端连接: ${sessionId}`);

      ws.on('message', (data: Buffer) => {
        try {
          const message = JSON.parse(data.toString());
          this.handleWebSocketMessage(ws, sessionId, message);
        } catch (error) {
          ws.send(JSON.stringify({
            type: 'error',
            error: '无效的 JSON 格式',
          }));
        }
      });

      ws.on('close', () => {
        console.log(`[WebSocket] 客户端断开: ${sessionId}`);
      });

      ws.on('error', (error: Error) => {
        console.error(`[WebSocket] 错误: ${sessionId}`, error);
      });

      // 发送连接成功消息
      ws.send(JSON.stringify({
        type: 'connected',
        sessionId,
        timestamp: Date.now(),
      }));
    });
  }

  /**
   * 处理 WebSocket 升级请求
   * @param request HTTP 请求对象
   * @param socket Socket 对象
   * @param head 升级头部
   * @param sessionId 会话 ID
   */
  public handleWebSocketUpgrade(request: unknown, socket: unknown, head: Buffer, sessionId: string): void {
    if (!this.wss) {
      return;
    }

    this.wss.handleUpgrade(request as never, socket as never, head, (ws) => {
      this.wss?.emit('connection', ws, sessionId);
    });
  }

  /**
   * 处理 WebSocket 消息
   */
  private handleWebSocketMessage(ws: WebSocket, sessionId: string, message: Record<string, unknown>): void {
    const { type, text } = message;

    switch (type) {
      case 'analyze':
        // 后续 Task #8 会实现具体的分析逻辑
        ws.send(JSON.stringify({
          type: 'analyze_response',
          sessionId,
          text: '分析功能待实现',
          timestamp: Date.now(),
        }));
        break;

      case 'ping':
        ws.send(JSON.stringify({
          type: 'pong',
          timestamp: Date.now(),
        }));
        break;

      default:
        ws.send(JSON.stringify({
          type: 'error',
          error: `未知消息类型: ${type}`,
        }));
    }
  }

  /**
   * 配置错误处理
   */
  private setupErrorHandling(): void {
    // 404 处理
    this.app.use((_req: Request, res: Response) => {
      res.status(404).json({
        success: false,
        error: '页面或资源未找到',
      });
    });

    // 全局错误处理
    this.app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
      console.error('[Error]', err);

      res.status(500).json({
        success: false,
        error: '服务器内部错误',
        message: process.env.NODE_ENV === 'development' ? err.message : undefined,
      });
    });
  }

  /**
   * 启动服务器
   */
  public async start(): Promise<void> {
    return new Promise((resolve) => {
      // 配置 EJS 模板引擎
      const viewsPath = path.resolve(process.cwd(), 'templates');
      this.app.set('view engine', 'ejs');
      this.app.set('views', viewsPath);

      // 配置 WebSocket
      if (this.enableWebSocket) {
        this.setupWebSocket();
      }

      this.server = this.app.listen(this.port, () => {
        console.log(`[Server] 病历自审服务器已启动`);
        console.log(`[Server] HTTP: http://localhost:${this.port}`);
        console.log(`[Server] WebSocket: ws://localhost:${this.port}/ws/sessions/:id`);
        resolve();
      });

      // 处理服务器错误
      this.server.on('error', (error: Error) => {
        console.error('[Server] 启动失败:', error);
      });
    });
  }

  /**
   * 停止服务器
   */
  public async stop(): Promise<void> {
    return new Promise((resolve) => {
      if (this.wss) {
        this.wss.close();
        this.wss = null;
      }

      if (this.server) {
        this.server.close(() => {
          console.log('[Server] 服务器已停止');
          resolve();
        });
      } else {
        resolve();
      }
    });
  }

  /**
   * 获取服务器实例（用于测试）
   */
  public getServer(): ReturnType<Express['listen']> | null {
    return this.server;
  }
}

/**
 * 创建 Web 服务器实例
 */
let webServerInstance: WebServer | null = null;

export function createWebServer(options?: WebServerOptions): WebServer {
  if (!webServerInstance) {
    webServerInstance = new WebServer(options);
  }
  return webServerInstance;
}

export function getWebServer(): WebServer | null {
  return webServerInstance;
}

export function resetWebServer(): void {
  if (webServerInstance) {
    webServerInstance.stop();
    webServerInstance = null;
  }
}

