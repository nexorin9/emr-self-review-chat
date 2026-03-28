/**
 * WebSocket 类型定义
 * 定义 WebSocket 消息接口和类型
 */

/**
 * WebSocket 消息类型枚举
 */
export enum WSMessageType {
  /** 客户端发送：发送文本进行分析 */
  ANALYZE = 'analyze',
  /** 客户端发送：获取分析历史 */
  GET_HISTORY = 'get_history',
  /** 客户端发送：ping 心跳 */
  PING = 'ping',
  /** 客户端发送：关闭会话 */
  CLOSE = 'close',
  /** 服务器响应：连接成功 */
  CONNECTED = 'connected',
  /** 服务器响应：分析结果（非流式） */
  ANALYZE_RESPONSE = 'analyze_response',
  /** 服务器响应：流式分析片段 */
  STREAM_CHUNK = 'stream_chunk',
  /** 服务器响应：流式分析完成 */
  STREAM_END = 'stream_end',
  /** 服务器响应：流式分析错误 */
  STREAM_ERROR = 'stream_error',
  /** 服务器响应：pong 心跳响应 */
  PONG = 'pong',
  /** 服务器响应：错误消息 */
  ERROR = 'error',
  /** 服务器响应：会话历史 */
  HISTORY = 'history',
}

/**
 * 客户端发送到服务器的消息接口
 */
export interface WSMessage {
  /** 消息类型 */
  type: WSMessageType;
  /** 会话 ID（可选，部分消息类型需要） */
  sessionId?: string;
  /** 分析文本（analyze 类型需要） */
  text?: string;
  /** 是否使用流式输出（默认 true） */
  streaming?: boolean;
  /** 时间戳 */
  timestamp?: number;
  /** 附加数据（用于扩展） */
  data?: Record<string, unknown>;
}

/**
 * WebSocket 响应基类
 */
export interface WSResponseBase {
  /** 关联的会话 ID */
  sessionId: string;
  /** 时间戳 */
  timestamp: number;
  /** 是否成功 */
  success: boolean;
}

/**
 * 连接成功响应
 */
export interface WSConnectedResponse extends WSResponseBase {
  type: WSMessageType.CONNECTED;
}

/**
 * 分析结果响应（非流式）
 */
export interface WSAnalyzeResponse extends WSResponseBase {
  type: WSMessageType.ANALYZE_RESPONSE;
  /** 分析结果文本 */
  result: string;
  /** 综合评分 */
  score?: number;
  /** 问题数量 */
  issueCount?: number;
}

/**
 * 流式分析片段响应
 */
export interface WSStreamChunk extends WSResponseBase {
  type: WSMessageType.STREAM_CHUNK;
  /** 分析片段内容 */
  chunk: string;
  /** 是否为最后一个片段 */
  isFinal?: boolean;
}

/**
 * 流式分析完成响应
 */
export interface WSStreamEnd extends WSResponseBase {
  type: WSMessageType.STREAM_END;
  /** 最终分析结果 */
  finalResult?: string;
  /** 综合评分 */
  score?: number;
  /** 问题数量 */
  issueCount?: number;
}

/**
 * 流式分析错误响应
 */
export interface WSStreamError extends WSResponseBase {
  type: WSMessageType.STREAM_ERROR;
  /** 错误消息 */
  error: string;
}

/**
 * 心跳响应
 */
export interface WSPongResponse extends WSResponseBase {
  type: WSMessageType.PONG;
}

/**
 * 错误响应
 */
export interface WSErrorResponse extends WSResponseBase {
  type: WSMessageType.ERROR;
  /** 错误消息 */
  error: string;
}

/**
 * 会话历史响应
 */
export interface WSHistoryResponse extends WSResponseBase {
  type: WSMessageType.HISTORY;
  /** 消息列表 */
  messages: Array<{
    id: string;
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: number;
  }>;
}

/**
 * WebSocket 响应类型（联合类型）
 */
export type WSResponse =
  | WSConnectedResponse
  | WSAnalyzeResponse
  | WSStreamChunk
  | WSStreamEnd
  | WSStreamError
  | WSPongResponse
  | WSErrorResponse
  | WSHistoryResponse;

/**
 * WebSocket 连接状态
 */
export interface WSConnectionState {
  /** 会话 ID */
  sessionId: string;
  /** WebSocket 实例 ID */
  wsId: string;
  /** 连接时间 */
  connectedAt: number;
  /** 最后活跃时间 */
  lastActiveAt: number;
  /** 是否已认证 */
  isAuthenticated: boolean;
  /** 订阅的分析类型 */
  subscriptions: Set<string>;
}

/**
 * WebSocket 处理器选项
 */
export interface WSHandlerOptions {
  /** 心跳间隔（毫秒），默认 30000 */
  heartbeatInterval?: number;
  /** 心跳超时（毫秒），默认 60000 */
  heartbeatTimeout?: number;
  /** 最大消息大小（字节），默认 10MB */
  maxMessageSize?: number;
}
