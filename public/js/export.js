/**
 * 导出功能模块
 * 支持 PDF、Markdown、JSON、剪贴板复制
 */

/**
 * 导出格式类型
 */
const ExportFormat = {
  PDF: 'pdf',
  MARKDOWN: 'markdown',
  JSON: 'json',
  CLIPBOARD: 'clipboard',
};

/**
 * 分析结果数据结构（用于导出）
 * @typedef {Object} ExportableResult
 * @property {number} overallScore - 综合评分
 * @property {string} level - 评级
 * @property {Array<{dimension: string, category: string, description: string, severity: string}>} issues - 问题列表
 * @property {string[]} suggestions - 建议列表
 * @property {string} [noteId] - 病历ID
 */

/**
 * 获取当前页面的分析结果
 * @returns {ExportableResult|null}
 */
function getCurrentAnalysisResult() {
  const resultSection = document.getElementById('resultSection');
  if (!resultSection || resultSection.classList.contains('hidden')) {
    return null;
  }

  const overallScoreEl = document.getElementById('overallScore');
  const scoreLevelEl = document.getElementById('scoreLevel');
  const issuesListEl = document.getElementById('issuesList');
  const suggestionsListEl = document.getElementById('suggestionsList');

  if (!overallScoreEl || !scoreLevelEl) {
    return null;
  }

  const score = parseInt(overallScoreEl.textContent, 10) || 0;
  const level = scoreLevelEl.textContent || '--';

  // 解析问题列表
  const issues = [];
  if (issuesListEl) {
    const issueItems = issuesListEl.querySelectorAll('.issue-item');
    issueItems.forEach(item => {
      const text = item.textContent || '';
      const dimensionMatch = text.match(/\[(.*?)\]/);
      const dimension = dimensionMatch ? dimensionMatch[1] : '未知维度';
      const description = text.replace(/\[.*?\]\s*/, '').trim();
      const severity = item.classList.contains('high') ? 'high' :
                       item.classList.contains('medium') ? 'medium' : 'low';
      issues.push({ dimension, description, severity, category: '' });
    });
  }

  // 解析建议列表
  const suggestions = [];
  if (suggestionsListEl) {
    const suggestionItems = suggestionsListEl.querySelectorAll('.suggestion-item');
    suggestionItems.forEach(item => {
      const text = item.textContent || '';
      if (!text.includes('暂无') && !text.includes('no-')) {
        suggestions.push(text.replace(/^[•\s]+/, '').trim());
      }
    });
  }

  return {
    overallScore: score,
    level,
    issues,
    suggestions,
  };
}

/**
 * 生成 Markdown 格式的报告
 * @param {ExportableResult} result - 分析结果
 * @returns {string}
 */
function generateMarkdownReport(result) {
  if (!result) {
    return '# 病历自审报告\n\n暂无分析结果';
  }

  const scoreEmoji = result.overallScore >= 75 ? '✅' : result.overallScore >= 60 ? '⚠️' : '❌';
  const highCount = result.issues.filter(i => i.severity === 'high').length;
  const mediumCount = result.issues.filter(i => i.severity === 'medium').length;
  const lowCount = result.issues.filter(i => i.severity === 'low').length;

  let md = `# 📋 病历实时自审报告

## 基本信息

- **生成时间**：${new Date().toLocaleString('zh-CN')}
${result.noteId ? `- **病历ID**：${result.noteId}` : ''}
- **问题总数**：${result.issues.length}项
  - 🔴 高优先级：${highCount}项
  - 🟡 中优先级：${mediumCount}项
  - 🟢 低优先级：${lowCount}项

## 综合评分

| 评分 | 等级 |
|------|------|
| **${result.overallScore}** | ${result.level} |

${scoreEmoji} 该病历的综合可信度评分为 **${result.overallScore}** 分，等级为 **${result.level}**。

`;

  if (result.issues.length > 0) {
    md += `## 发现的问题（${result.issues.length}项）

`;
    result.issues.forEach((issue, index) => {
      const severityEmoji = { high: '🔴', medium: '🟡', low: '🟢' }[issue.severity] || '⚪';
      const severityText = { high: '高', medium: '中', low: '低' }[issue.severity] || '未知';
      md += `### ${index + 1}. ${issue.category || '问题'} ${severityEmoji}

- **维度**：${issue.dimension}
- **严重程度**：${severityText}
- **问题描述**：${issue.description}

`;
    });
  }

  if (result.suggestions.length > 0) {
    md += `## 💡 整改建议

`;
    result.suggestions.forEach((s, index) => {
      md += `${index + 1}. ${s}\n`;
    });
    md += '\n';
  }

  md += `---

*本报告由病历实时自审对话系统自动生成，仅供参考*\n`;

  return md;
}

/**
 * 生成 JSON 格式的报告
 * @param {ExportableResult} result - 分析结果
 * @returns {string}
 */
function generateJSONReport(result) {
  if (!result) {
    return JSON.stringify({ error: '暂无分析结果' }, null, 2);
  }

  const highCount = result.issues.filter(i => i.severity === 'high').length;
  const mediumCount = result.issues.filter(i => i.severity === 'medium').length;
  const lowCount = result.issues.filter(i => i.severity === 'low').length;

  const output = {
    report: {
      version: '1.0',
      generatedAt: new Date().toISOString(),
    },
    metadata: {
      noteId: result.noteId,
      totalIssues: result.issues.length,
      issueSeverity: {
        high: highCount,
        medium: mediumCount,
        low: lowCount,
      },
    },
    overall: {
      score: result.overallScore,
      level: result.level,
    },
    issues: result.issues.map(issue => ({
      dimension: issue.dimension,
      category: issue.category,
      description: issue.description,
      severity: issue.severity,
    })),
    suggestions: result.suggestions.map(s => ({ text: s })),
  };

  return JSON.stringify(output, null, 2);
}

/**
 * 导出为 PDF（使用浏览器打印功能）
 * @param {ExportableResult} result - 分析结果
 */
function exportToPDF(result) {
  if (!result) {
    alert('暂无分析结果可导出');
    return;
  }

  // 生成 Markdown 报告内容
  const markdownContent = generateMarkdownReport(result);

  // 创建一个新的窗口来打印
  const printWindow = window.open('', '_blank');
  if (!printWindow) {
    alert('无法打开打印窗口，请检查浏览器弹窗设置');
    return;
  }

  // 获取评分对应的颜色
  const scoreColor = result.overallScore >= 90 ? '#10b981' :
                     result.overallScore >= 75 ? '#22c55e' :
                     result.overallScore >= 60 ? '#f59e0b' : '#ef4444';

  const highCount = result.issues.filter(i => i.severity === 'high').length;
  const mediumCount = result.issues.filter(i => i.severity === 'medium').length;
  const lowCount = result.issues.filter(i => i.severity === 'low').length;

  // 生成 HTML 用于打印
  printWindow.document.write(`<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>病历自审报告 - ${new Date().toLocaleString('zh-CN')}</title>
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      max-width: 800px;
      margin: 40px auto;
      padding: 20px;
      line-height: 1.6;
      color: #333;
    }
    h1 { color: #1a56db; border-bottom: 2px solid #1a56db; padding-bottom: 10px; }
    h2 { color: #374151; margin-top: 30px; }
    h3 { color: #4b5563; margin-top: 20px; }
    table { border-collapse: collapse; width: 100%; margin: 15px 0; }
    th, td { border: 1px solid #d1d5db; padding: 10px; text-align: left; }
    th { background-color: #f3f4f6; }
    .score-section {
      background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
      color: white;
      padding: 30px;
      border-radius: 10px;
      text-align: center;
      margin: 20px 0;
    }
    .score-value { font-size: 48px; font-weight: bold; }
    .score-level { font-size: 24px; margin-top: 10px; }
    .issue { background: #fef3c7; border-left: 4px solid #f59e0b; padding: 15px; margin: 10px 0; border-radius: 5px; }
    .issue.high { background: #fee2e2; border-left-color: #ef4444; }
    .issue.medium { background: #fef3c7; border-left-color: #f59e0b; }
    .issue.low { background: #d1fae5; border-left-color: #10b981; }
    .suggestion { background: #dbeafe; border-left: 4px solid #3b82f6; padding: 15px; margin: 10px 0; border-radius: 5px; }
    .summary-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 15px; margin: 20px 0; }
    .summary-item { text-align: center; padding: 15px; border-radius: 8px; }
    .summary-item.high { background: #fee2e2; }
    .summary-item.medium { background: #fef3c7; }
    .summary-item.low { background: #d1fae5; }
    .summary-item .count { font-size: 32px; font-weight: bold; }
    .summary-item .label { font-size: 14px; color: #6b7280; }
    .footer { margin-top: 40px; padding-top: 20px; border-top: 1px solid #e5e7eb; color: #9ca3af; text-align: center; }
    @media print {
      body { margin: 0; padding: 20px; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <h1>📋 病历实时自审报告</h1>

  <div style="margin: 20px 0; color: #6b7280;">
    生成时间：${new Date().toLocaleString('zh-CN')}
  </div>

  <div class="score-section">
    <div class="score-value" style="color: ${scoreColor}">${result.overallScore}</div>
    <div class="score-level">${result.level}</div>
    <div style="margin-top: 15px; font-size: 18px;">综合可信度评分</div>
  </div>

  <div class="summary-grid">
    <div class="summary-item high">
      <div class="count">${highCount}</div>
      <div class="label">高优先级问题</div>
    </div>
    <div class="summary-item medium">
      <div class="count">${mediumCount}</div>
      <div class="label">中优先级问题</div>
    </div>
    <div class="summary-item low">
      <div class="count">${lowCount}</div>
      <div class="label">低优先级问题</div>
    </div>
  </div>

  ${result.issues.length > 0 ? `
  <h2>⚠️ 发现的问题（${result.issues.length}项）</h2>
  ${result.issues.map((issue, i) => `
    <div class="issue ${issue.severity}">
      <strong>#${i + 1} [${issue.dimension}] ${issue.category || ''}</strong>
      <p style="margin: 5px 0 0 0;">${issue.description}</p>
    </div>
  `).join('')}
  ` : ''}

  ${result.suggestions.length > 0 ? `
  <h2>💡 整改建议</h2>
  ${result.suggestions.map((s, i) => `
    <div class="suggestion">${i + 1}. ${s}</div>
  `).join('')}
  ` : ''}

  <div class="footer">
    <p>本报告由病历实时自审对话系统自动生成，仅供参考</p>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 500);
    };
  </script>
</body>
</html>`);

  printWindow.document.close();
}

/**
 * 导出为 Markdown 文件
 * @param {ExportableResult} result - 分析结果
 */
function exportToMarkdown(result) {
  if (!result) {
    alert('暂无分析结果可导出');
    return;
  }

  const markdown = generateMarkdownReport(result);
  const blob = new Blob([markdown], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `病历自审报告_${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 导出为 JSON 文件
 * @param {ExportableResult} result - 分析结果
 */
function exportToJSON(result) {
  if (!result) {
    alert('暂无分析结果可导出');
    return;
  }

  const json = generateJSONReport(result);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = url;
  a.download = `病历自审报告_${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * 复制到剪贴板
 * @param {ExportableResult} result - 分析结果
 * @param {string} [format] - 格式：'markdown' | 'json'，默认 markdown
 * @returns {Promise<boolean>}
 */
async function copyToClipboard(result, format = 'markdown') {
  if (!result) {
    alert('暂无分析结果可复制');
    return false;
  }

  let content;
  if (format === 'json') {
    content = generateJSONReport(result);
  } else {
    content = generateMarkdownReport(result);
  }

  try {
    await navigator.clipboard.writeText(content);
    return true;
  } catch (err) {
    // 降级方案：使用传统方法
    const textarea = document.createElement('textarea');
    textarea.value = content;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
      document.body.removeChild(textarea);
      return true;
    } catch (e) {
      document.body.removeChild(textarea);
      console.error('复制失败:', e);
      return false;
    }
  }
}

/**
 * 导出功能入口
 * @param {string} format - 导出格式：'pdf' | 'markdown' | 'json' | 'clipboard'
 */
function exportResult(format) {
  const result = getCurrentAnalysisResult();

  switch (format) {
    case ExportFormat.PDF:
      exportToPDF(result);
      break;
    case ExportFormat.MARKDOWN:
      exportToMarkdown(result);
      break;
    case ExportFormat.JSON:
      exportToJSON(result);
      break;
    case ExportFormat.CLIPBOARD:
      copyToClipboard(result, 'markdown').then(success => {
        if (success) {
          showExportToast('已复制到剪贴板');
        }
      });
      break;
    default:
      console.error('未知的导出格式:', format);
  }
}

/**
 * 显示导出提示
 * @param {string} message - 提示消息
 */
function showExportToast(message) {
  // 检查是否已存在 toast
  let toast = document.querySelector('.export-toast');
  if (toast) {
    toast.remove();
  }

  toast = document.createElement('div');
  toast.className = 'export-toast';
  toast.textContent = message;
  toast.style.cssText = `
    position: fixed;
    bottom: 20px;
    right: 20px;
    background: #10b981;
    color: white;
    padding: 12px 24px;
    border-radius: 8px;
    box-shadow: 0 4px 12px rgba(0,0,0,0.15);
    z-index: 10000;
    animation: slideIn 0.3s ease;
  `;

  // 添加动画样式
  const style = document.createElement('style');
  style.textContent = `
    @keyframes slideIn {
      from { transform: translateX(100%); opacity: 0; }
      to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
      from { transform: translateX(0); opacity: 1; }
      to { transform: translateX(100%); opacity: 0; }
    }
  `;
  document.head.appendChild(style);

  document.body.appendChild(toast);

  // 3秒后自动移除
  setTimeout(() => {
    toast.style.animation = 'slideOut 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// 导出到全局
window.ExportUtils = {
  exportResult,
  exportToPDF,
  exportToMarkdown,
  exportToJSON,
  copyToClipboard,
  getCurrentAnalysisResult,
  generateMarkdownReport,
  generateJSONReport,
  ExportFormat,
};