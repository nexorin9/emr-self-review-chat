/**
 * 流式文本渲染工具
 * 实现逐字/逐词显示效果的流式文本渲染器
 */

/**
 * 流式渲染器类
 * 用于将流式文本逐字或逐词显示在指定DOM元素上
 */
class StreamingRenderer {
  /**
   * @param {Object} options - 配置选项
   * @param {HTMLElement} options.container - 文本容器元素
   * @param {number} options.charDelay - 每个字符的延迟（毫秒），默认 20
   * @param {number} options.wordDelay - 每个词的延迟（毫秒），默认 50
   * @param {boolean} options.useWordMode - 是否使用词模式（默认 false，逐字显示）
   * @param {Function} options.onComplete - 完成后回调
   * @param {Function} options.onError - 错误回调
   * @param {Function} options.onChunk - 每个chunk接收时的回调
   */
  constructor(options) {
    this.container = options.container;
    this.charDelay = options.charDelay ?? 20;
    this.wordDelay = options.wordDelay ?? 50;
    this.useWordMode = options.useWordMode ?? false;
    this.onComplete = options.onComplete ?? (() => {});
    this.onError = options.onError ?? (() => {});
    this.onChunk = options.onChunk ?? (() => {});

    this.currentText = '';
    this.isStreaming = false;
    this.abortController = null;
    this.timeoutId = null;
  }

  /**
   * 开始流式渲染
   * @param {string} initialText - 初始文本（可选）
   */
  start(initialText = '') {
    this.currentText = initialText;
    this.isStreaming = true;
    this.container.textContent = initialText;
    this.abortController = new AbortController();
  }

  /**
   * 处理接收到的chunk
   * @param {string} chunk - 新的文本片段
   * @param {boolean} isFinal - 是否为最后一个片段
   */
  processChunk(chunk, isFinal = false) {
    if (!this.isStreaming) {
      return;
    }

    this.onChunk(chunk, isFinal);
    this.currentText += chunk;
    this.container.textContent = this.currentText;

    // 自动滚动到底部
    this.scrollToBottom();

    if (isFinal) {
      this.complete();
    }
  }

  /**
   * 逐字渲染文本（打字机效果）
   * @param {string} text - 要渲染的文本
   * @returns {Promise} - 渲染完成Promise
   */
  async typewriteText(text) {
    return new Promise((resolve, reject) => {
      if (!this.isStreaming) {
        reject(new Error('渲染器未启动'));
        return;
      }

      const chars = text.split('');
      let index = 0;

      const typeNext = () => {
        if (!this.isStreaming || index >= chars.length) {
          resolve();
          return;
        }

        this.currentText += chars[index];
        this.container.textContent = this.currentText;
        this.scrollToBottom();
        index++;

        this.timeoutId = setTimeout(typeNext, this.charDelay);
      };

      typeNext();
    });
  }

  /**
   * 逐词渲染文本
   * @param {string} text - 要渲染的文本
   * @returns {Promise} - 渲染完成Promise
   */
  async typewriteWords(text) {
    return new Promise((resolve, reject) => {
      if (!this.isStreaming) {
        reject(new Error('渲染器未启动'));
        return;
      }

      // 按空格分割词，但保留空格
      const words = text.split(/(\s+)/);
      let index = 0;

      const typeNext = () => {
        if (!this.isStreaming || index >= words.length) {
          resolve();
          return;
        }

        this.currentText += words[index];
        this.container.textContent = this.currentText;
        this.scrollToBottom();
        index++;

        // 词后的延迟，标点符号额外延迟
        const currentWord = words[index - 1];
        let delay = this.wordDelay;
        if (currentWord && /[。！？，、；：""''（）【】《》]/.test(currentWord)) {
          delay = this.wordDelay * 3; // 标点符号停顿更长
        } else if (/[,!?;:"''\(\)\[\]]/.test(currentWord)) {
          delay = this.wordDelay * 2;
        }

        this.timeoutId = setTimeout(typeNext, delay);
      };

      typeNext();
    });
  }

  /**
   * 完成渲染
   */
  complete() {
    this.isStreaming = false;
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    this.onComplete(this.currentText);
  }

  /**
   * 停止渲染
   */
  stop() {
    this.isStreaming = false;
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = null;
    }
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  /**
   * 重置渲染器
   */
  reset() {
    this.stop();
    this.currentText = '';
    this.container.textContent = '';
  }

  /**
   * 滚动到底部
   */
  scrollToBottom() {
    if (this.container) {
      this.container.scrollTop = this.container.scrollHeight;
    }
  }

  /**
   * 获取当前文本
   * @returns {string}
   */
  getText() {
    return this.currentText;
  }

  /**
   * 是否正在渲染
   * @returns {boolean}
   */
  isActive() {
    return this.isStreaming;
  }
}

/**
 * 流式分析结果管理器
 * 管理流式分析过程中的UI更新
 */
class StreamingAnalysisManager {
  /**
   * @param {Object} options - 配置选项
   */
  constructor(options) {
    this.messageElement = options.messageElement; // 聊天消息元素
    this.contentElement = options.contentElement; // 内容显示元素
    this.resultSection = options.resultSection; // 结果区域（可选）
    this.onAnalysisComplete = options.onAnalysisComplete ?? (() => {});

    this.renderer = null;
    this.analysisData = {
      score: null,
      level: null,
      issues: [],
      suggestions: [],
      fullText: '',
    };
  }

  /**
   * 开始新的流式分析
   */
  startAnalysis() {
    // 重置分析数据
    this.analysisData = {
      score: null,
      level: null,
      issues: [],
      suggestions: [],
      fullText: '',
    };

    // 创建渲染器
    this.renderer = new StreamingRenderer({
      container: this.contentElement,
      charDelay: 15,
      useWordMode: false,
      onComplete: (text) => this.handleComplete(text),
      onError: (error) => this.handleError(error),
    });

    this.renderer.start();
  }

  /**
   * 处理流式chunk
   * @param {string} chunk - 文本chunk
   * @param {boolean} isFinal - 是否完成
   */
  handleChunk(chunk, isFinal) {
    if (!this.renderer) {
      return;
    }

    this.analysisData.fullText += chunk;
    this.renderer.processChunk(chunk, isFinal);
  }

  /**
   * 处理流式结束
   * @param {Object} data - 结束时的数据（STREAM_END消息的数据）
   */
  handleStreamEnd(data) {
    // 解析最终结果中的结构化数据
    if (data.finalResult) {
      this.parseFinalResult(data.finalResult);
    }

    if (data.score !== undefined) {
      this.analysisData.score = data.score;
    }

    if (data.issueCount !== undefined) {
      this.analysisData.issueCount = data.issueCount;
    }

    this.onAnalysisComplete(this.analysisData);
  }

  /**
   * 解析最终结果文本
   * @param {string} finalResult - 最终结果文本
   */
  parseFinalResult(finalResult) {
    // 从格式化文本中提取信息
    const lines = finalResult.split('\n');

    for (const line of lines) {
      // 提取评分
      const scoreMatch = line.match(/综合可信度评分[：:]\s*(\d+)/);
      if (scoreMatch) {
        this.analysisData.score = parseInt(scoreMatch[1], 10);
      }

      // 提取评级
      const levelMatch = line.match(/评级[：:]\s*([^\s]+)/);
      if (levelMatch) {
        this.analysisData.level = levelMatch[1];
      }

      // 提取问题
      const issueMatch = line.match(/[🔴🟡🟢]\s*\[([^\]]+)\]\s*(.+)/);
      if (issueMatch) {
        this.analysisData.issues.push({
          dimension: issueMatch[1],
          description: issueMatch[2],
        });
      }

      // 提取建议
      const suggestionMatch = line.match(/[💡•]\s*(.+)/);
      if (suggestionMatch && !line.includes('整改建议')) {
        this.analysisData.suggestions.push(suggestionMatch[1]);
      }
    }
  }

  /**
   * 处理渲染完成
   * @param {string} text - 完整文本
   */
  handleComplete(text) {
    console.log('流式渲染完成:', text.length, '字符');
  }

  /**
   * 处理错误
   * @param {Error} error - 错误对象
   */
  handleError(error) {
    console.error('流式渲染错误:', error);
  }

  /**
   * 获取分析数据
   * @returns {Object}
   */
  getAnalysisData() {
    return this.analysisData;
  }

  /**
   * 清理资源
   */
  cleanup() {
    if (this.renderer) {
      this.renderer.stop();
      this.renderer = null;
    }
  }
}

/**
 * 创建流式消息元素
 * @param {HTMLElement} container - 容器元素
 * @param {string} role - 角色 ('user' 或 'assistant')
 * @returns {HTMLElement} - 创建的消息元素
 */
function createStreamingMessageElement(container, role = 'assistant') {
  // 移除暂无记录提示
  const noHistory = container.querySelector('.no-history');
  if (noHistory) {
    noHistory.remove();
  }

  const messageDiv = document.createElement('div');
  messageDiv.className = `chat-message ${role}`;

  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content streaming-content';

  messageDiv.appendChild(contentDiv);
  container.appendChild(messageDiv);

  // 滚动到底部
  container.scrollTop = container.scrollHeight;

  return {
    messageElement: messageDiv,
    contentElement: contentDiv,
  };
}

/**
 * 导出全局函数
 */
window.StreamingRenderer = StreamingRenderer;
window.StreamingAnalysisManager = StreamingAnalysisManager;
window.createStreamingMessageElement = createStreamingMessageElement;