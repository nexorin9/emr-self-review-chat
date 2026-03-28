/**
 * 病历实时自审系统 - 前端 JavaScript
 */

// 全局状态
const state = {
  sessionId: null,
  ws: null,
  isConnected: false,
  streamingManager: null, // 流式分析管理器
};

// DOM 元素
const elements = {
  createSessionBtn: document.getElementById('createSessionBtn'),
  sessionInfo: document.getElementById('sessionInfo'),
  sessionId: document.getElementById('sessionId'),
  sessionStatus: document.getElementById('sessionStatus'),
  noteInput: document.getElementById('noteInput'),
  analyzeBtn: document.getElementById('analyzeBtn'),
  clearBtn: document.getElementById('clearBtn'),
  resultSection: document.getElementById('resultSection'),
  overallScore: document.getElementById('overallScore'),
  scoreLevel: document.getElementById('scoreLevel'),
  issuesList: document.getElementById('issuesList'),
  suggestionsList: document.getElementById('suggestionsList'),
  chatHistory: document.getElementById('chatHistory'),
  themeToggle: document.getElementById('themeToggle'),
  draftRecoveryBanner: document.getElementById('draftRecoveryBanner'),
  draftStatus: document.getElementById('draftStatus'),
  inputHistoryDropdown: document.getElementById('inputHistoryDropdown'),
};

// 自动保存草稿的定时器
let draftAutoSaveTimer = null;
const DRAFT_SAVE_INTERVAL = 2000; // 2秒后自动保存
const INPUT_HISTORY_KEY = 'emr_input_history';
const DRAFT_KEY = 'emr_draft';
const MAX_HISTORY_ITEMS = 10;

/**
 * 初始化
 */
function init() {
  // 初始化主题
  if (window.ThemeManager) {
    ThemeManager.init();
  }

  // 绑定事件
  bindEvents();

  // 检查是否有保存的会话
  loadSavedSession();

  // 检查草稿恢复
  checkDraftRecovery();

  // 检查输入历史
  loadInputHistory();
}

/**
 * 绑定事件
 */
function bindEvents() {
  elements.createSessionBtn.addEventListener('click', createSession);
  elements.analyzeBtn.addEventListener('click', analyzeNote);
  elements.clearBtn.addEventListener('click', clearInput);

  // 主题切换
  if (elements.themeToggle) {
    elements.themeToggle.addEventListener('click', () => {
      if (window.ThemeManager) {
        ThemeManager.toggle();
      }
    });
  }

  // 键盘快捷键
  document.addEventListener('keydown', handleKeyboardShortcuts);

  // 输入框内容变化 - 草稿自动保存
  if (elements.noteInput) {
    elements.noteInput.addEventListener('input', handleNoteInputChange);
  }

  // 输入历史按钮
  const historyBtn = document.getElementById('inputHistoryBtn');
  if (historyBtn) {
    historyBtn.addEventListener('click', toggleInputHistory);
  }

  // 点击其他地方关闭历史下拉
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.input-history-wrapper')) {
      closeInputHistory();
    }
  });

  // 导出按钮事件
  const exportPdfBtn = document.getElementById('exportPdfBtn');
  const exportMarkdownBtn = document.getElementById('exportMarkdownBtn');
  const exportJsonBtn = document.getElementById('exportJsonBtn');
  const copyClipboardBtn = document.getElementById('copyClipboardBtn');

  if (exportPdfBtn) {
    exportPdfBtn.addEventListener('click', () => {
      if (window.ExportUtils) {
        window.ExportUtils.exportResult(window.ExportUtils.ExportFormat.PDF);
      }
    });
  }

  if (exportMarkdownBtn) {
    exportMarkdownBtn.addEventListener('click', () => {
      if (window.ExportUtils) {
        window.ExportUtils.exportResult(window.ExportUtils.ExportFormat.MARKDOWN);
      }
    });
  }

  if (exportJsonBtn) {
    exportJsonBtn.addEventListener('click', () => {
      if (window.ExportUtils) {
        window.ExportUtils.exportResult(window.ExportUtils.ExportFormat.JSON);
      }
    });
  }

  if (copyClipboardBtn) {
    copyClipboardBtn.addEventListener('click', async () => {
      if (window.ExportUtils) {
        const success = await window.ExportUtils.copyToClipboard(
          window.ExportUtils.getCurrentAnalysisResult(),
          'markdown'
        );
        if (success) {
          window.ExportUtils.showExportToast('已复制到剪贴板');
        }
      }
    });
  }
}

/**
 * 键盘快捷键处理
 */
function handleKeyboardShortcuts(e) {
  // Ctrl+Enter 提交分析
  if (e.ctrlKey && e.key === 'Enter' && !elements.analyzeBtn.disabled) {
    e.preventDefault();
    analyzeNote();
    return;
  }

  // Ctrl+S 保存草稿
  if (e.ctrlKey && e.key === 's') {
    e.preventDefault();
    saveDraftNow();
    return;
  }

  // Escape 关闭历史下拉
  if (e.key === 'Escape') {
    closeInputHistory();
  }
}

/**
 * 处理输入变化 - 草稿自动保存
 */
function handleNoteInputChange() {
  // 显示保存状态
  updateDraftStatus('saving');

  // 清除之前的定时器
  if (draftAutoSaveTimer) {
    clearTimeout(draftAutoSaveTimer);
  }

  // 设置新的定时器
  draftAutoSaveTimer = setTimeout(() => {
    saveDraft();
  }, DRAFT_SAVE_INTERVAL);
}

/**
 * 更新草稿保存状态显示
 */
function updateDraftStatus(status) {
  if (!elements.draftStatus) return;

  const statusIcon = elements.draftStatus.querySelector('.status-icon');
  const statusText = elements.draftStatus.querySelector('.status-text');

  if (status === 'saving') {
    elements.draftStatus.className = 'draft-status saving';
    if (statusIcon) statusIcon.textContent = '⏳';
    if (statusText) statusText.textContent = '保存中...';
  } else if (status === 'saved') {
    elements.draftStatus.className = 'draft-status saved';
    if (statusIcon) statusIcon.textContent = '✓';
    if (statusText) statusText.textContent = '已保存';
  } else if (status === 'idle') {
    elements.draftStatus.className = 'draft-status';
    if (statusIcon) statusIcon.textContent = '';
    if (statusText) statusText.textContent = '';
  }
}

/**
 * 立即保存草稿
 */
function saveDraftNow() {
  if (draftAutoSaveTimer) {
    clearTimeout(draftAutoSaveTimer);
  }
  saveDraft();
}

/**
 * 保存草稿到 localStorage
 */
function saveDraft() {
  const text = elements.noteInput.value.trim();
  if (!text) {
    localStorage.removeItem(DRAFT_KEY);
    updateDraftStatus('idle');
    return;
  }

  const draft = {
    text: text,
    timestamp: Date.now(),
    sessionId: state.sessionId,
  };

  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  updateDraftStatus('saved');
}

/**
 * 检查草稿恢复
 */
function checkDraftRecovery() {
  const savedDraft = localStorage.getItem(DRAFT_KEY);
  if (!savedDraft) return;

  try {
    const draft = JSON.parse(savedDraft);
    // 检查草稿是否在24小时内
    const isExpired = Date.now() - draft.timestamp > 24 * 60 * 60 * 1000;
    if (isExpired) {
      localStorage.removeItem(DRAFT_KEY);
      return;
    }

    // 显示恢复提示
    if (elements.draftRecoveryBanner) {
      elements.draftRecoveryBanner.classList.add('show');

      const recoverBtn = document.getElementById('recoverDraftBtn');
      const discardBtn = document.getElementById('discardDraftBtn');

      if (recoverBtn) {
        recoverBtn.addEventListener('click', () => recoverDraft(draft));
      }
      if (discardBtn) {
        discardBtn.addEventListener('click', () => discardDraft());
      }
    }
  } catch (e) {
    console.error('解析草稿失败:', e);
    localStorage.removeItem(DRAFT_KEY);
  }
}

/**
 * 恢复草稿
 */
function recoverDraft(draft) {
  if (elements.noteInput) {
    elements.noteInput.value = draft.text;
  }
  if (elements.draftRecoveryBanner) {
    elements.draftRecoveryBanner.classList.remove('show');
  }
  updateDraftStatus('idle');
}

/**
 * 丢弃草稿
 */
function discardDraft() {
  localStorage.removeItem(DRAFT_KEY);
  if (elements.draftRecoveryBanner) {
    elements.draftRecoveryBanner.classList.remove('show');
  }
  updateDraftStatus('idle');
}

/**
 * 加载输入历史
 */
function loadInputHistory() {
  const history = getInputHistory();
  renderInputHistory(history);
}

/**
 * 获取输入历史
 */
function getInputHistory() {
  try {
    const history = localStorage.getItem(INPUT_HISTORY_KEY);
    return history ? JSON.parse(history) : [];
  } catch (e) {
    return [];
  }
}

/**
 * 保存输入到历史
 */
function saveToHistory(text) {
  if (!text.trim()) return;

  let history = getInputHistory();

  // 移除重复项
  history = history.filter(item => item.text !== text);

  // 添加到开头
  history.unshift({
    text: text,
    timestamp: Date.now(),
  });

  // 限制数量
  if (history.length > MAX_HISTORY_ITEMS) {
    history = history.slice(0, MAX_HISTORY_ITEMS);
  }

  localStorage.setItem(INPUT_HISTORY_KEY, JSON.stringify(history));
  renderInputHistory(history);
}

/**
 * 渲染输入历史下拉
 */
function renderInputHistory(history) {
  if (!elements.inputHistoryDropdown) return;

  if (history.length === 0) {
    elements.inputHistoryDropdown.innerHTML = '<div class="input-history-empty">暂无历史记录</div>';
    return;
  }

  const html = history.map((item, index) => `
    <div class="input-history-item" data-index="${index}">
      <div class="history-text">${escapeHtml(item.text)}</div>
      <div class="history-date">${formatTime(item.timestamp)}</div>
    </div>
  `).join('');

  elements.inputHistoryDropdown.innerHTML = html;

  // 绑定点击事件
  elements.inputHistoryDropdown.querySelectorAll('.input-history-item').forEach(item => {
    item.addEventListener('click', () => {
      const index = parseInt(item.dataset.index, 10);
      useHistoryItem(history[index]);
    });
  });
}

/**
 * 使用历史记录项
 */
function useHistoryItem(item) {
  if (elements.noteInput) {
    elements.noteInput.value = item.text;
  }
  closeInputHistory();
}

/**
 * 切换输入历史显示
 */
function toggleInputHistory() {
  if (elements.inputHistoryDropdown) {
    elements.inputHistoryDropdown.classList.toggle('show');
  }
}

/**
 * 关闭输入历史下拉
 */
function closeInputHistory() {
  if (elements.inputHistoryDropdown) {
    elements.inputHistoryDropdown.classList.remove('show');
  }
}

/**
 * HTML 转义
 */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/**
 * 格式化时间
 */
function formatTime(timestamp) {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now - date;

  if (diff < 60000) {
    return '刚刚';
  } else if (diff < 3600000) {
    const mins = Math.floor(diff / 60000);
    return `${mins} 分钟前`;
  } else if (diff < 86400000) {
    const hours = Math.floor(diff / 3600000);
    return `${hours} 小时前`;
  } else {
    return date.toLocaleDateString('zh-CN');
  }
}

/**
 * 创建新会话
 */
async function createSession() {
  try {
    const response = await fetch('/api/sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({}),
    });

    const result = await response.json();

    if (result.success) {
      state.sessionId = result.data.id;
      updateSessionUI(result.data);
      saveSession(result.data.id);
      connectWebSocket();
    } else {
      alert('创建会话失败: ' + result.error);
    }
  } catch (error) {
    console.error('创建会话错误:', error);
    alert('创建会话失败，请检查服务器是否运行');
  }
}

/**
 * 更新会话 UI
 */
function updateSessionUI(session) {
  elements.sessionInfo.classList.remove('hidden');
  elements.sessionId.textContent = session.id;
  elements.sessionStatus.textContent = '活跃';
  elements.sessionStatus.className = 'status active';
  elements.analyzeBtn.disabled = false;
}

/**
 * 连接到 WebSocket
 */
function connectWebSocket() {
  if (!state.sessionId) {
    return;
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws/sessions/${state.sessionId}`;

  state.ws = new WebSocket(wsUrl);

  state.ws.onopen = () => {
    console.log('WebSocket 已连接');
    state.isConnected = true;
  };

  state.ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      handleWebSocketMessage(message);
    } catch (error) {
      console.error('解析 WebSocket 消息失败:', error);
    }
  };

  state.ws.onclose = () => {
    console.log('WebSocket 已断开');
    state.isConnected = false;
  };

  state.ws.onerror = (error) => {
    console.error('WebSocket 错误:', error);
  };
}

/**
 * 处理 WebSocket 消息
 */
function handleWebSocketMessage(message) {
  switch (message.type) {
    case 'connected':
      console.log('WebSocket 连接成功:', message);
      break;

    case 'analyze_response':
      displayAnalysisResult(message);
      break;

    // 流式分析相关消息
    case 'stream_chunk':
      handleStreamChunk(message);
      break;

    case 'stream_end':
      handleStreamEnd(message);
      break;

    case 'stream_error':
      handleStreamError(message);
      break;

    case 'pong':
      // 心跳响应
      break;

    case 'error':
      console.error('服务器错误:', message.error);
      alert('分析出错: ' + message.error);
      break;

    default:
      console.log('未知消息类型:', message.type);
  }
}

/**
 * 处理流式分析片段
 * @param {Object} message - 流式chunk消息
 */
function handleStreamChunk(message) {
  if (!state.streamingManager) {
    // 首次chunk，创建流式消息元素
    const { messageElement, contentElement } = createStreamingMessageElement(
      elements.chatHistory,
      'assistant'
    );

    state.streamingManager = new StreamingAnalysisManager({
      messageElement: messageElement,
      contentElement: contentElement,
      resultSection: elements.resultSection,
      onAnalysisComplete: (data) => {
        console.log('流式分析完成:', data);
      },
    });

    state.streamingManager.startAnalysis();
  }

  // 处理接收到的chunk
  state.streamingManager.handleChunk(message.chunk, message.isFinal);
}

/**
 * 处理流式分析结束
 * @param {Object} message - 流式结束消息
 */
function handleStreamEnd(message) {
  if (state.streamingManager) {
    // 传入结构化数据
    state.streamingManager.handleStreamEnd({
      finalResult: message.finalResult,
      score: message.score,
      issueCount: message.issueCount,
    });

    // 显示分析结果区域
    displayAnalysisResultFromStreaming(state.streamingManager.getAnalysisData());

    // 清理流式管理器
    state.streamingManager.cleanup();
    state.streamingManager = null;
  } else if (message.finalResult) {
    // 没有流式管理器但有最终结果（某些情况下直接返回）
    displayAnalysisResultFromStreaming({
      fullText: message.finalResult,
      score: message.score,
      issueCount: message.issueCount,
    });
  }
}

/**
 * 处理流式分析错误
 * @param {Object} message - 流式错误消息
 */
function handleStreamError(message) {
  console.error('流式分析错误:', message.error);

  // 清理流式管理器
  if (state.streamingManager) {
    state.streamingManager.cleanup();
    state.streamingManager = null;
  }

  alert('流式分析出错: ' + message.error);
}

/**
 * 从流式分析数据显示结果
 * @param {Object} data - 分析数据
 */
function displayAnalysisResultFromStreaming(data) {
  elements.resultSection.classList.remove('hidden');

  // 更新分数
  const score = data.score ?? 0;
  elements.overallScore.textContent = score;
  elements.scoreLevel.textContent = data.level ?? '--';

  // 根据分数设置颜色
  updateScoreColor(score);

  // 解析并显示问题列表
  if (data.issues && data.issues.length > 0) {
    elements.issuesList.innerHTML = data.issues.map((issue) => `
      <div class="issue-item ${issue.severity || 'medium'}">
        <strong>[${issue.dimension || '未知维度'}]</strong> ${issue.description || ''}
      </div>
    `).join('');
  } else if (data.issueCount !== undefined && data.issueCount > 0) {
    elements.issuesList.innerHTML = `<p class="no-issues">发现 ${data.issueCount} 个问题（详见上方分析文本）</p>`;
  } else {
    elements.issuesList.innerHTML = '<p class="no-issues">未发现问题</p>';
  }

  // 显示建议列表
  if (data.suggestions && data.suggestions.length > 0) {
    elements.suggestionsList.innerHTML = data.suggestions.map((s) => `
      <div class="suggestion-item">• ${s}</div>
    `).join('');
  } else {
    elements.suggestionsList.innerHTML = '<p class="no-suggestions">暂无建议</p>';
  }
}

/**
 * 分析病历
 */
async function analyzeNote() {
  const text = elements.noteInput.value.trim();

  if (!text) {
    alert('请输入病历文本');
    return;
  }

  if (!state.sessionId) {
    alert('请先创建会话');
    return;
  }

  // 保存到历史记录
  saveToHistory(text);

  // 清空草稿（已分析的内容不再需要保存）
  localStorage.removeItem(DRAFT_KEY);

  // 添加用户消息到历史
  addChatMessage('user', text);

  // 发送分析请求
  if (state.ws && state.isConnected) {
    state.ws.send(JSON.stringify({
      type: 'analyze',
      text: text,
    }));
  } else {
    // 如果 WebSocket 未连接，使用 HTTP API
    try {
      const response = await fetch(`/api/sessions/${state.sessionId}/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ text }),
      });

      const result = await response.json();
      if (result.success) {
        displayAnalysisResult(result.data);
      } else {
        alert('分析失败: ' + result.error);
      }
    } catch (error) {
      console.error('分析请求错误:', error);
      alert('分析请求失败');
    }
  }
}

/**
 * 显示分析结果
 */
function displayAnalysisResult(result) {
  elements.resultSection.classList.remove('hidden');

  // 更新分数
  elements.overallScore.textContent = result.overallScore ?? '--';
  elements.scoreLevel.textContent = result.level ?? '--';

  // 根据分数设置颜色
  const score = result.overallScore ?? 0;
  updateScoreColor(score);

  // 更新问题列表
  if (result.issues && result.issues.length > 0) {
    elements.issuesList.innerHTML = result.issues.map((issue) => `
      <div class="issue-item ${issue.severity || 'medium'}">
        <strong>[${issue.dimension || '未知维度'}]</strong> ${issue.description || ''}
      </div>
    `).join('');
  } else {
    elements.issuesList.innerHTML = '<p class="no-issues">未发现问题</p>';
  }

  // 更新建议列表
  if (result.suggestions && result.suggestions.length > 0) {
    elements.suggestionsList.innerHTML = result.suggestions.map((s) => `
      <div class="suggestion-item">• ${s}</div>
    `).join('');
  } else {
    elements.suggestionsList.innerHTML = '<p class="no-suggestions">暂无建议</p>';
  }

  // 添加助手消息到历史
  addChatMessage('assistant', formatAnalysisAsText(result));
}

/**
 * 根据分数更新颜色
 */
function updateScoreColor(score) {
  if (score >= 80) {
    elements.overallScore.style.color = '#10b981';
  } else if (score >= 60) {
    elements.overallScore.style.color = '#f59e0b';
  } else {
    elements.overallScore.style.color = '#ef4444';
  }
}

/**
 * 格式化分析结果为文本
 */
function formatAnalysisAsText(result) {
  const parts = [];

  parts.push(`📊 综合可信度评分：${result.overallScore || '--'}/100`);
  parts.push(`📋 评级：${result.level || '--'}`);
  parts.push('');

  if (result.issues && result.issues.length > 0) {
    parts.push('⚠️ 发现的问题：');
    result.issues.forEach((issue) => {
      parts.push(`  • [${issue.dimension || '未知'}] ${issue.description || ''}`);
    });
    parts.push('');
  }

  if (result.suggestions && result.suggestions.length > 0) {
    parts.push('💡 整改建议：');
    result.suggestions.forEach((s) => {
      parts.push(`  • ${s}`);
    });
  }

  return parts.join('\n');
}

/**
 * 添加聊天消息
 */
function addChatMessage(role, content) {
  const messageDiv = document.createElement('div');
  messageDiv.className = `chat-message ${role}`;

  const contentDiv = document.createElement('div');
  contentDiv.className = 'message-content';
  contentDiv.textContent = content;

  messageDiv.appendChild(contentDiv);

  // 移除"暂无对话记录"
  const noHistory = elements.chatHistory.querySelector('.no-history');
  if (noHistory) {
    noHistory.remove();
  }

  elements.chatHistory.appendChild(messageDiv);

  // 滚动到底部
  elements.chatHistory.scrollTop = elements.chatHistory.scrollHeight;
}

/**
 * 清空输入
 */
function clearInput() {
  elements.noteInput.value = '';
  elements.resultSection.classList.add('hidden');
  // 清空草稿
  localStorage.removeItem(DRAFT_KEY);
  updateDraftStatus('idle');
}

/**
 * 保存会话到 localStorage
 */
function saveSession(sessionId) {
  localStorage.setItem('emr_session_id', sessionId);
}

/**
 * 加载保存的会话
 */
function loadSavedSession() {
  const savedSessionId = localStorage.getItem('emr_session_id');

  if (savedSessionId) {
    state.sessionId = savedSessionId;

    // 验证会话是否还存在
    fetch(`/api/sessions/${savedSessionId}`)
      .then((res) => res.json())
      .then((result) => {
        if (result.success) {
          updateSessionUI(result.data);
          connectWebSocket();
        } else {
          // 会话已失效，清除保存
          localStorage.removeItem('emr_session_id');
        }
      })
      .catch(() => {
        // 请求失败，清除保存
        localStorage.removeItem('emr_session_id');
      });
  }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', init);