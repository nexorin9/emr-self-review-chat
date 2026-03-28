# EMR Self-Review Chat（病历实时自审对话系统）

[![npm version](https://img.shields.io/npm/v/emr-self-review-chat.svg)](https://www.npmjs.com/package/emr-self-review-chat)
[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js >=18.0.0](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org/)

在病历书写过程中，LLM 实时分析文本一致性、信息完整度、时间逻辑矛盾，生成「自评可信度报告」和实时整改建议，变事后质控为书写过程中的实时人机协同自审。

## 系统架构

```
┌─────────────────────────────────────────────────────────────────┐
│                        EMR Self-Review Chat                      │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────┐     │
│  │   Web UI     │    │   CLI        │    │   API        │     │
│  │  (EJS+JS)    │    │ (Commander)  │    │ (Express)    │     │
│  └──────┬───────┘    └──────┬───────┘    └──────┬───────┘     │
│         │                   │                   │              │
│         └───────────────────┼───────────────────┘              │
│                             │                                  │
│                    ┌────────▼────────┐                        │
│                    │  WebSocket Hub  │                        │
│                    └────────┬────────┘                        │
│                             │                                  │
│         ┌───────────────────┼───────────────────┐              │
│         │                   │                   │              │
│  ┌──────▼───────┐   ┌──────▼───────┐   ┌──────▼───────┐     │
│  │   Session    │   │    Cache     │   │     LLM      │     │
│  │   Manager    │   │   Manager    │   │   Service    │     │
│  └──────────────┘   └──────────────┘   └──────┬───────┘     │
│                                                │              │
│                                 ┌──────────────▼──────────────┐ │
│                                 │       Note Analyzer        │ │
│                                 │  ┌─────────────────────┐    │ │
│                                 │  │ Consistency Check  │    │ │
│                                 │  │ Completeness Check  │    │ │
│                                 │  │ Temporal Logic      │    │ │
│                                 │  │ Contradiction Detect│    │ │
│                                 │  └─────────────────────┘    │ │
│                                 └─────────────────────────────┘ │
│                                                                  │
│                                 ┌─────────────────────────────┐ │
│                                 │     OpenAI API (GPT-4)     │ │
│                                 └─────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────┘
```

## 功能特性

- **实时自审**：输入病历文本片段，输出实时分析结果和对话式整改建议
- **多维检测**：一致性检测、矛盾识别、信息缺口提示、时间逻辑检查
- **流式输出**：WebSocket 实时流式返回分析结果
- **多种模式**：Web 界面、CLI 命令行、API 接口
- **批量分析**：支持 CSV/JSON 批量导入病历分析
- **可信度评分**：0-100 分综合评分，优秀/良好/一般/需改进等级
- **导出报告**：HTML、Markdown、JSON 多格式导出

## 技术栈

- **后端**：Node.js + TypeScript + Express + WebSocket
- **前端**：EJS 模板 + 原生 JavaScript
- **LLM**：OpenAI API (GPT-4/GPT-3.5)
- **CLI**：Commander.js

## 快速开始

### 环境要求

- Node.js >= 18.0.0
- OpenAI API Key

### 安装

```bash
npm install
```

### 配置

复制 `.env.example` 为 `.env`，填入您的 OpenAI API Key：

```bash
cp .env.example .env
```

编辑 `.env`：

```env
OPENAI_API_KEY=your_api_key_here
OPENAI_BASE_URL=https://api.openai.com/v1
LLM_MODEL=gpt-4
LLM_TEMPERATURE=0.3
LLM_MAX_TOKENS=2000
PORT=3000
```

### 启动 Web 服务

```bash
npm run dev
```

访问 http://localhost:3000

## 使用流程

```
┌──────────────────────────────────────────────────────────────────┐
│                      Web 模式使用流程                             │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. 启动服务                                                     │
│     └─> npm run dev                                              │
│                                                                   │
│  2. 打开浏览器访问 http://localhost:3000                         │
│     └─> 显示病历自审主界面                                        │
│                                                                   │
│  3. 输入病历文本                                                  │
│     └─> 在左侧文本框输入或粘贴病历内容                            │
│     └─> 支持 Ctrl+Enter 快捷提交                                  │
│     └─> 自动保存草稿到 localStorage                               │
│                                                                   │
│  4. 实时分析                                                      │
│     └─> 点击「开始分析」按钮                                      │
│     └─> WebSocket 建立连接                                        │
│     └─> 流式接收分析结果（打字机效果）                            │
│                                                                   │
│  5. 查看结果                                                      │
│     └─> 可信度评分（0-100分）                                    │
│     └─> 问题列表（一致性/完整性/时间逻辑/矛盾）                   │
│     └─> 整改建议                                                  │
│                                                                   │
│  6. 导出报告                                                      │
│     └─> 支持 PDF / Markdown / JSON / 剪贴板复制                   │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────┐
│                      CLI 模式使用流程                             │
├──────────────────────────────────────────────────────────────────┤
│                                                                   │
│  1. 单病历分析                                                    │
│     └─> npm run cli -- analyze "病历文本"                        │
│     └─> npm run cli -- analyze -f ./data/sample-input/xxx.txt     │
│                                                                   │
│  2. 批量分析                                                      │
│     └─> npm run cli -- batch -f ./data/batch-input/xxx.json       │
│     └─> npm run cli -- batch -f ./data/batch-input/xxx.csv        │
│                                                                   │
│  3. 查看帮助                                                      │
│     └─> npm run cli -- --help                                    │
│                                                                   │
└──────────────────────────────────────────────────────────────────┘
```

### 使用 CLI

```bash
# 单个病历分析
npm run cli -- analyze "患者男性，65岁，因胸痛2小时入院..."

# 从文件读取
npm run cli -- analyze -f ./data/sample-input/sample-notes.txt

# 批量分析
npm run cli -- batch -f ./data/batch-input/batch-sample.json

# 输出格式
npm run cli -- analyze "病历文本" -o markdown
npm run cli -- analyze "病历文本" -o json
```

### API 接口

```bash
# 创建会话
POST /api/sessions

# 获取会话
GET /api/sessions/:id

# WebSocket 实时分析
WS /ws/sessions/:id
```

## 项目结构

```
emr-self-review-chat/
├── src/
│   ├── cache/          # LLM 响应缓存
│   ├── cli/            # CLI 命令行工具
│   ├── engine/         # 病历分析引擎
│   ├── importers/      # 数据导入模块
│   ├── llm/            # LLM 服务封装
│   ├── prompts/        # 提示词模板
│   ├── reports/        # 报告生成
│   ├── session/        # 会话管理
│   ├── utils/          # 工具函数
│   ├── web/            # Web 服务器
│   └── websocket/      # WebSocket 处理
├── templates/          # EJS 模板
├── public/             # 静态资源
├── data/                # 数据目录
├── tests/               # 测试文件
└── package.json
```

## 用法示例

### Web 模式（实时交互）

启动 Web 服务后，访问 http://localhost:3000：

1. 在左侧文本框输入病历内容
2. 点击「开始分析」或使用 `Ctrl+Enter`
3. 右侧实时显示分析结果（流式输出）
4. 可查看可信度评分、问题列表、整改建议
5. 支持导出为 HTML/Markdown/JSON 格式

### CLI 模式（单病历分析）

```bash
# 直接传入病历文本
npm run cli -- analyze "患者男性，65岁，因胸痛2小时入院..."

# 从文件读取病历
npm run cli -- analyze -f ./data/sample-input/sample-notes.txt

# 指定输出格式（默认 markdown）
npm run cli -- analyze "病历文本" -o json
npm run cli -- analyze "病历文本" -o text

# 指定 LLM 模型
npm run cli -- analyze "病历文本" --model gpt-4

# 查看帮助
npm run cli -- --help
```

### CLI 模式（批量分析）

```bash
# 批量分析 JSON 文件
npm run cli -- batch -f ./data/batch-input/batch-sample.json

# 批量分析 CSV 文件
npm run cli -- batch -f ./data/batch-input/batch-sample.csv

# 指定输出目录
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o ./output/

# 输出格式
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o json
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o markdown

# 显示进度条
npm run cli -- batch -f ./data/batch-input/batch-sample.json --progress
```

### API 接口

```bash
# 创建会话
curl -X POST http://localhost:3000/api/sessions

# 获取会话状态
curl http://localhost:3000/api/sessions/{sessionId}

# 健康检查
curl http://localhost:3000/health

# 缓存统计
curl http://localhost:3000/cache-stats
```

## 输入格式

### 纯文本格式（每行一个病历）

```txt
患者男性，65岁，因胸痛2小时入院...
患者女性，42岁，因发热咳嗽3天入院...
```

### CSV 格式（单栏）

```csv
content
患者男性，65岁，因胸痛2小时入院...
患者女性，42岁，因发热咳嗽3天入院...
```

### CSV 格式（多栏）

```csv
id,content,patientName,admissionDate,department
EMR001,患者周八，男，52岁...,周八,2024-02-01,神经内科
EMR002,患者吴九，女，35岁...,吴九,2024-02-03,急诊内科
```

### JSON 格式（数组）

```json
{
  "notes": [
    {
      "id": "EMR001",
      "content": "患者张三，男，45岁，因反复上腹部疼痛伴反酸1月余入院..."
    },
    {
      "id": "EMR002",
      "content": "患者李四，女，62岁，因胸闷、心悸3天入院..."
    }
  ]
}
```

### JSON 格式（批量含元数据）

```json
{
  "notes": [
    {
      "id": "BATCH001",
      "content": "患者王甲，男，50岁，因反复胸闷...",
      "patientName": "王甲",
      "admissionDate": "2024-02-10",
      "department": "心血管内科"
    }
  ],
  "metadata": {
    "hospital": "示例医院",
    "exportDate": "2024-02-25"
  }
}
```

## 输出格式

### JSON 完整报告

```json
{
  "sessionId": "uuid-xxx",
  "score": 85,
  "level": "良好",
  "levelColor": "#52c41a",
  "dimensions": {
    "consistency": 90,
    "completeness": 80,
    "temporalLogic": 85,
    "contradictions": 0
  },
  "issues": [
    {
      "type": "completeness",
      "severity": "warning",
      "position": "现病史",
      "message": "缺少既往史描述",
      "suggestion": "建议补充：高血压病史10年，规律服药"
    },
    {
      "type": "consistency",
      "severity": "info",
      "position": "诊断",
      "message": "诊断与检查结果一致"
    }
  ],
  "suggestions": [
    "建议补充既往史：高血压病史10年，规律服药",
    "建议完善心电图检查"
  ],
  "summary": "病历整体质量良好，主要缺失为既往史描述",
  "analyzedAt": "2024-03-29T10:30:00Z"
}
```

### Markdown 报告

```markdown
# 病历自审可信度报告

## 基本信息
- **评分**: 85/100（良好）
- **分析时间**: 2024-03-29 10:30:00

## 分项评分
| 维度 | 得分 |
|------|------|
| 一致性 | 90 |
| 完整性 | 80 |
| 时间逻辑 | 85 |
| 矛盾检测 | 0 扣分 |

## 发现问题

### ⚠️ 完整性问题
- **位置**: 现病史
- **问题**: 缺少既往史描述
- **建议**: 建议补充高血压病史10年，规律服药

## 整改建议
1. 补充既往史：高血压病史10年，规律服药
2. 建议完善心电图检查

---
*由 EMR Self-Review Chat 自动生成*
```

### 流式输出（WebSocket）

WebSocket 连接后，服务器逐步发送分析结果：

```json
{"type": "start"}
{"type": "score", "data": {"score": 85, "level": "良好"}}
{"type": "issue", "data": {"type": "completeness", "message": "缺少既往史描述"}}
{"type": "suggestion", "data": "建议补充既往史..."}
{"type": "done"}
```

## 示例数据

项目提供了脱敏示例数据，位于 `data/` 目录：

```
data/
├── sample-input/          # 单病历示例
│   ├── sample-notes.json  # JSON 格式（5条）
│   ├── sample-notes.csv   # CSV 格式（5条）
│   └── sample-notes.txt   # 纯文本格式（5条）
└── batch-input/           # 批量分析示例
    ├── batch-sample.json  # 批量 JSON（5条）
    ├── batch-sample.csv   # 批量 CSV（5条）
    └── batch-sample.txt   # 批量纯文本（5条）
```

使用示例数据测试：

```bash
# 单病历测试
npm run cli -- analyze -f ./data/sample-input/sample-notes.json

# 批量测试
npm run cli -- batch -f ./data/batch-input/batch-sample.json -o markdown
```

## 开发

```bash
# 运行测试
npm test

# 代码检查
npm run lint

# 编译 TypeScript
npm run build
```

## Docker 部署

### 前置要求

- Docker >= 20.10
- Docker Compose >= 2.0 (可选，用于编排)

### 快速启动

1. **克隆项目并进入目录**

```bash
git clone <repository-url>
cd emr-self-review-chat
```

2. **配置环境变量**

```bash
cp .env.example .env
# 编辑 .env 文件，填入您的 OpenAI API Key
```

3. **构建并启动容器**

```bash
# 仅启动 Web 服务
docker-compose up -d

# 或使用 Docker build + run
docker build -t emr-self-review-chat .
docker run -d -p 3000:3000 --env-file .env emr-self-review-chat
```

4. **访问服务**

- Web 界面: http://localhost:3000
- 健康检查: http://localhost:3000/health
- API 文档: http://localhost:3000

### Docker Compose 命令

```bash
# 启动服务（后台运行）
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down

# 重新构建镜像
docker-compose up -d --build

# 完全清理（包括数据卷）
docker-compose down -v
```

### 使用 Docker 运行 CLI

```bash
# 单病历分析
docker-compose run --rm emr-review-cli cli analyze "患者男性，65岁，因胸痛2小时入院..."

# 批量分析
docker-compose run --rm emr-review-cli cli batch /app/data/batch-input/batch-sample.json

# 交互式 CLI 模式
docker-compose run --rm -it emr-review-cli cli analyze -i /app/data/sample-input/sample-notes.txt
```

### 可选：启用 Redis（用于会话扩展）

默认情况下，Redis 是禁用的。如需启用 Redis 支持：

1. 在 `.env` 中设置 `REDIS_ENABLED=true`
2. 启动包含 Redis 的服务：

```bash
docker-compose --profile with-redis up -d
```

### 自定义配置

通过环境变量或 `.env` 文件配置：

| 环境变量 | 默认值 | 说明 |
|---------|--------|------|
| `OPENAI_API_KEY` | - | **必填** OpenAI API Key |
| `OPENAI_BASE_URL` | https://api.openai.com/v1 | OpenAI API 地址 |
| `LLM_MODEL` | gpt-3.5-turbo | LLM 模型 |
| `LLM_TEMPERATURE` | 0.7 | LLM 温度参数 |
| `LLM_MAX_TOKENS` | 2000 | 最大 token 数 |
| `PORT` | 3000 | 服务端口 |
| `APP_PORT` | 3000 | 宿主机映射端口 |
| `REDIS_ENABLED` | false | 是否启用 Redis |
| `REDIS_HOST` | redis | Redis 主机地址 |
| `REDIS_PORT` | 6379 | Redis 端口 |

### 数据持久化

Docker Compose 会自动创建以下数据卷：

- `emr-data` - 应用数据（缓存等）
- `emr-logs` - 日志文件
- `redis-data` - Redis 数据（启用时）

### 清理 Docker 资源

```bash
# 删除所有容器、镜像和网络
docker-compose down -v --rmi all

# 清理未使用的 Docker 资源
docker system prune -a
```

### 故障排除

**容器启动失败**

```bash
# 查看详细日志
docker-compose logs emr-review

# 检查容器状态
docker ps -a
```

**端口冲突**

如果 3000 端口已被占用，修改 `.env` 中的 `APP_PORT`：

```env
APP_PORT=3001
```

**内存不足**

Node.js 默认内存限制为 512MB，如需调整，修改 `Dockerfile` 中的 `NODE_OPTIONS`。

## 常见问题（FAQ）

### 一般问题

**Q: 需要配置 OpenAI API Key 吗？**
A: 是的，本项目需要有效的 OpenAI API Key 才能正常工作。请在 `.env` 文件中配置 `OPENAI_API_KEY`。

**Q: 支持哪些 LLM 模型？**
A: 支持所有 OpenAI API 兼容模型，默认使用 `gpt-3.5-turbo`。可在 `.env` 中通过 `LLM_MODEL` 配置其他模型如 `gpt-4`。

**Q: 病历数据会被保存吗？**
A: 默认情况下，病历数据仅存储在内存中的会话里，会话结束后（30分钟无活动）自动清除。可选启用文件缓存存储分析结果。

**Q: 如何处理敏感病历数据？**
A: 系统内置基础脱敏功能，可自动将姓名替换为 `[患者X]`、脱敏手机号和身份证号。对于高度敏感数据，建议使用 Docker 离线部署。

### 使用问题

**Q: Web 界面加载缓慢或无响应？**
A: 1) 检查 LLM API 响应速度；2) 刷新页面重新连接；3) 清理浏览器缓存；4) 检查网络连接。

**Q: CLI 批量分析失败？**
A: 1) 确认输入文件格式正确（JSON/CSV/TXT）；2) 检查文件路径是否正确；3) 查看错误提示信息。

**Q: WebSocket 连接失败？**
A: 1) 确认服务已启动；2) 检查端口是否被占用；3) 确认防火墙未阻止连接；4) 尝试刷新页面重新连接。

**Q: 分析结果不准确？**
A: 1) 适当调低 `LLM_TEMPERATURE` 参数（建议 0.3-0.5）；2) 提供更完整的病历上下文；3) 检查病历是否存在多义词或特殊符号。

### 性能问题

**Q: 内存占用过高？**
A: 1) 使用 `npm run start:light` 启动（256MB 限制）；2) 清理过期会话；3) 限制批量分析的并发数。

**Q: 如何提高分析速度？**
A: 1) 使用更短的病历文本；2) 启用缓存避免重复分析；3) 使用 `gpt-3.5-turbo` 而非 `gpt-4`。

## 故障排除

### 服务无法启动

**问题**: 执行 `npm run dev` 报错

**解决方案**:
1. 确认 Node.js 版本 >= 18.0.0：`node -v`
2. 确认依赖已安装：`npm install`
3. 检查端口占用：`lsof -i :3000`（Mac）或 `netstat -ano | findstr :3000`（Windows）
4. 查看详细错误信息：

```bash
npm run dev --verbose
```

### API Key 无效

**问题**: 提示 "Invalid API key" 或认证失败

**解决方案**:
1. 确认 `.env` 文件中 API Key 正确（无多余空格）
2. 确认 API Key 有余额
3. 确认使用的 API Key 与配置的 base URL 匹配
4. 测试 API Key 是否有效：

```bash
curl -H "Authorization: Bearer YOUR_API_KEY" https://api.openai.com/v1/models
```

### WebSocket 连接问题

**问题**: 页面无法建立 WebSocket 连接

**解决方案**:
1. 确认服务器正在运行
2. 检查浏览器控制台错误信息
3. 确认代理服务器未拦截 WebSocket 升级请求
4. 尝试使用 Incognito/Private 模式访问

### 缓存相关问题

**问题**: 分析结果与预期不符或显示缓存命中但内容不同

**解决方案**:
1. 清除缓存目录：`rm -rf data/cache/`
2. 重启服务
3. 如使用文件缓存，检查缓存目录写入权限

### Docker 相关问题

**问题**: Docker 容器启动失败

**解决方案**:
1. 确认 Docker daemon 正在运行：`docker ps`
2. 查看容器日志：`docker-compose logs emr-review`
3. 检查端口占用：修改 `.env` 中的 `APP_PORT`
4. 清理后重新构建：

```bash
docker-compose down -v
docker-compose build --no-cache
docker-compose up -d
```

## License

MIT

---

## 支持作者

如果您觉得这个项目对您有帮助，欢迎打赏支持！
Wechat:gdgdmp
![Buy Me a Coffee](buymeacoffee.png)

**Buy me a coffee (crypto)**

| 币种 | 地址 |
|------|------|
| BTC | `bc1qc0f5tv577z7yt59tw8sqaq3tey98xehy32frzd` |
| ETH / USDT | `0x3b7b6c47491e4778157f0756102f134d05070704` |
| SOL | `6Xuk373zc6x6XWcAAuqvbWW92zabJdCmN3CSwpsVM6sd` |
