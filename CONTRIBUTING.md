# 贡献指南

感谢您对 EMR Self-Review Chat 项目的关注！本指南将帮助您了解如何参与项目贡献。

## 行为准则

- 保持礼貌和专业的沟通态度
- 尊重不同的意见和技术观点
- 关注项目的核心目标：帮助医院/医疗从业者提升病历质量

## 如何贡献

### 报告问题

如果您发现 Bug 或有功能建议，请通过 GitHub Issues 报告。报告时请包含：

- 清晰的标题和描述
- 复现步骤（如果是 Bug）
- 预期行为和实际行为
- 环境信息（Node.js 版本、操作系统等）

### 提交代码

1. **Fork 仓库**

2. **创建特性分支**

```bash
git checkout -b feature/your-feature-name
```

3. **开发并测试**

```bash
# 安装依赖
npm install

# 运行开发模式
npm run dev

# 运行测试
npm test

# 运行 lint
npm run lint
```

4. **提交更改**

```bash
git add .
git commit -m "feat: 添加您的新功能"
```

5. **推送到 Fork 的仓库**

```bash
git push origin feature/your-feature-name
```

6. **创建 Pull Request**

## 代码规范

### TypeScript

- 使用 TypeScript strict 模式
- 所有公共接口需要有 JSDoc 注释
- 导出函数需要声明返回类型

### 测试

- 新功能需要包含对应的单元测试
- 确保所有测试通过后再提交 PR
- 测试覆盖率不应低于现有水平

### Git 提交规范

使用语义化提交信息：

```
feat: 新功能
fix: 修复 Bug
docs: 文档更新
style: 代码格式调整（非功能性）
refactor: 重构代码
test: 测试相关
chore: 构建/工具相关
```

## 项目结构

```
emr-self-review-chat/
├── src/
│   ├── cache/          # 缓存管理
│   ├── cli/            # CLI 命令行工具
│   ├── engine/         # 病历分析引擎
│   ├── importers/      # 数据导入模块
│   ├── llm/            # LLM 服务封装
│   ├── prompts/        # 提示词模板
│   ├── reports/       # 报告生成
│   ├── session/        # 会话管理
│   ├── utils/          # 工具函数
│   ├── web/            # Web 服务器
│   └── websocket/      # WebSocket 处理
├── tests/             # 测试文件
├── templates/          # EJS 模板
└── public/            # 静态资源
```

## 开发环境设置

```bash
# 克隆项目
git clone https://github.com/your-fork/emr-self-review-chat.git
cd emr-self-review-chat

# 安装依赖
npm install

# 复制环境变量模板
cp .env.example .env

# 编辑 .env 填入您的 OpenAI API Key
```

## 关键模块说明

### LLM 服务 (`src/llm/service.ts`)

封装 OpenAI API 调用，支持流式和非流式响应。

### 提示词管理 (`src/prompts/`)

包含病历分析的各类提示词模板：
- 一致性检测
- 完整性检查
- 时间逻辑检查
- 矛盾识别

### 分析引擎 (`src/engine/`)

核心分析逻辑，调用 LLM 并整合多维度分析结果。

### 会话管理 (`src/session/`)

管理 WebSocket 会话状态，支持多并发连接。

## License

通过提交代码，您同意您的贡献将按照 MIT 许可证授权。
