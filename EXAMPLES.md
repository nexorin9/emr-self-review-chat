# EMR Self-Review Chat 使用案例详解

本文档提供病历实时自审对话系统的详细使用案例，帮助用户快速上手并深入了解各项功能。

## 目录

- [快速入门](#快速入门)
- [Web 界面使用](#web-界面使用)
- [CLI 命令行使用](#cli-命令行使用)
- [批量分析实战](#批量分析实战)
- [常见场景案例](#常见场景案例)
- [故障排除](#故障排除)

---

## 快速入门

### 环境准备

1. **安装 Node.js**（>= 18.0.0）

2. **克隆项目并安装依赖**
   ```bash
   cd emr-self-review-chat
   npm install
   ```

3. **配置 API Key**
   ```bash
   cp .env.example .env
   # 编辑 .env，填入您的 OpenAI API Key
   ```

4. **启动服务**
   ```bash
   # 开发模式（热重载）
   npm run dev

   # 生产模式
   npm run build
   npm start
   ```

---

## Web 界面使用

### 场景一：实时病历自审

**目标**：在书写病历时实时获得反馈

**操作步骤**：

1. 启动服务后访问 http://localhost:3000
2. 在左侧文本框输入病历内容：

```
患者男性，65岁，因胸痛2小时入院。
入院查体：BP 150/95mmHg，心率88次/分，
心肺未见异常。心电图示：ST段压低。
入院后给予硝酸甘油扩张冠状动脉，
阿司匹林抗血小板聚集治疗。
```

3. 点击「开始分析」或按 `Ctrl+Enter`
4. 观察右侧实时流式输出：
   - 可信度评分逐渐更新
   - 问题列表逐条显示
   - 整改建议实时生成

5. 查看完整报告后可选择：
   - 导出为 HTML（打印为 PDF）
   - 导出为 Markdown
   - 导出为 JSON
   - 复制到剪贴板

### 场景二：修改建议追问

**目标**：对某条建议进行追问

**操作步骤**：

1. 分析完成后，在建议区域点击具体建议
2. 系统会针对该建议进行更详细的解释
3. 可以继续追问直到满意

### 场景三：草稿恢复

**目标**：恢复意外关闭的草稿**

**操作步骤**：

1. 关闭浏览器标签页
2. 重新打开 http://localhost:3000
3. 系统自动检测 localStorage 中的草稿
4. 弹出提示「检测到未保存的草稿，是否恢复？」
5. 点击「恢复」继续编辑

---

## CLI 命令行使用

### 场景一：单病历快速分析

**场景**：信息科人员快速检查某份病历

```bash
# 直接传入病历文本
npm run cli -- analyze "患者男性，55岁，因口干、多饮、多尿3月余入院。既往体健。空腹血糖14.2mmol/L，餐后2小时血糖22.5mmol/L。"

# 输出示例（JSON 格式）
{
  "score": 82,
  "level": "良好",
  "issues": [
    {
      "type": "completeness",
      "severity": "warning",
      "message": "缺少糖尿病分型描述"
    }
  ],
  "suggestions": [
    "建议明确糖尿病分型（1型/2型）"
  ]
}
```

### 场景二：从文件分析病历

**场景**：病案室人员批量检查导出病历

```bash
# 分析 txt 文件
npm run cli -- analyze -f ./data/sample-input/sample-notes.txt

# 分析 CSV 文件
npm run cli -- analyze -f ./data/sample-input/sample-notes.csv

# 分析 JSON 文件
npm run cli -- analyze -f ./data/sample-input/sample-notes.json
```

### 场景三：自定义输出格式

```bash
# 输出 JSON（适合程序处理）
npm run cli -- analyze "病历文本" -o json

# 输出 Markdown（适合阅读）
npm run cli -- analyze "病历文本" -o markdown

# 输出纯文本（适合日志）
npm run cli -- analyze "病历文本" -o text
```

### 场景四：指定 LLM 模型

```bash
# 使用 GPT-4（更准确但更慢）
npm run cli -- analyze "病历文本" --model gpt-4

# 使用 GPT-3.5（更快但准确性略低）
npm run cli -- analyze "病历文本" --model gpt-3.5-turbo
```

---

## 批量分析实战

### 场景一：科室病历质量月报

**目标**：医务科对全院各科室病历进行月度质量检查

**数据准备**：

1. 从 HIS 导出本月病历为 CSV 格式
2. 确保 CSV 包含 `id` 和 `content` 列
3. 可选添加 `department`、`admissionDate` 等元数据

**执行批量分析**：

```bash
# 基础批量分析
npm run cli -- batch -f ./data/department-march.csv

# 显示详细进度
npm run cli -- batch -f ./data/department-march.csv --progress

# 输出到指定目录
npm run cli -- batch -f ./data/department-march.csv -o ./reports/2024-03/

# 生成汇总报告
npm run cli -- batch -f ./data/department-march.csv -o markdown --summary
```

**输出文件**：

```
reports/2024-03/
├── summary.md              # 汇总报告
├── EMR001.json             # 单病历报告
├── EMR002.json
├── ...
└── statistics.json         # 统计分析
```

### 场景二：DRG 分组前自查

**目标**：在 DRG 分组前检查病历完整性

**操作步骤**：

```bash
# 只分析完整性维度
npm run cli -- analyze "病历文本" --dimensions completeness

# 检查时间逻辑
npm run cli -- analyze "病历文本" --dimensions temporal

# 全维度分析
npm run cli -- analyze "病历文本" --dimensions all
```

### 场景三：问题病历追踪

**目标**：对存在问题被退回的病历进行复审

```bash
# 分析被标记的病历
npm run cli -- batch -f ./data/returned-notes.csv --filter issues

# 只看评分低于 60 的
npm run cli -- batch -f ./data/returned-notes.csv --min-score 60
```

---

## 常见场景案例

### 案例一：消化内科病历

**输入**：

```
患者张三，男，45岁，因反复上腹部疼痛伴反酸1月余入院。
入院查体：神志清，精神可，心肺未见异常，腹部平软，剑突下压痛，无反跳痛，肝脾肋下未触及。
胃镜检查提示：慢性胃窦炎，HP阳性。
入院后给予抑酸、保护胃黏膜及抗HP治疗，患者症状明显好转，住院7天后出院。
```

**分析输出**：

```json
{
  "score": 88,
  "level": "良好",
  "dimensions": {
    "consistency": 92,
    "completeness": 85,
    "temporalLogic": 90,
    "contradictions": 0
  },
  "issues": [
    {
      "type": "completeness",
      "severity": "info",
      "message": "建议补充家族史"
    }
  ],
  "suggestions": [
    "建议补充家族史：父母体健，否认家族性遗传病"
  ]
}
```

### 案例二：心血管内科病历

**输入**：

```
患者李四，女，62岁，因胸闷、心悸3天入院。
既往有高血压病史10年，糖尿病病史5年。
入院查体：BP 150/95mmHg，神志清，双肺呼吸音粗，未闻及干湿啰音，心率88次/分，律齐，各瓣膜区未闻及病理性杂音。
心电图示：窦性心律，ST-T改变。
诊断：冠心病，高血压病2级，2型糖尿病。
给予降压、降糖、抗血小板聚集治疗，患者病情稳定，住院10天后好转出院。
```

**分析输出**：

```json
{
  "score": 85,
  "level": "良好",
  "dimensions": {
    "consistency": 88,
    "completeness": 82,
    "temporalLogic": 85,
    "contradictions": 0
  },
  "issues": [
    {
      "type": "completeness",
      "severity": "warning",
      "message": "缺少血糖监测记录"
    },
    {
      "type": "temporal",
      "severity": "info",
      "message": "住院期间血压监测记录可补充"
    }
  ],
  "suggestions": [
    "建议补充住院期间血糖监测记录",
    "建议补充动态血压监测"
  ]
}
```

### 案例三：骨科病历（含时间逻辑问题）

**输入**：

```
患者王五，男，38岁，因车祸致左下肢疼痛、活动受限2小时入院（入院时间2024-01-20 10:00）。
入院查体：左下肢肿胀畸形，压痛明显，可及骨擦音，左下肢活动受限，足背动脉搏动弱。
X线片示：左胫腓骨粉碎性骨折（检查时间2024-01-20 10:30）。
急诊行左胫腓骨骨折切开复位内固定术（手术时间2024-01-20 14:00）。
术后抗炎、消肿治疗，伤口愈合良好，住院14天后出院（出院时间2024-02-03）。
```

**分析输出**：

```json
{
  "score": 90,
  "level": "优秀",
  "dimensions": {
    "consistency": 95,
    "completeness": 88,
    "temporalLogic": 92,
    "contradictions": 0
  },
  "issues": [],
  "suggestions": [
    "病历时间逻辑清晰，记录完整"
  ]
}
```

### 案例四：发现矛盾的病历

**输入**：

```
患者赵六，女，28岁，因停经42天，阴道少量出血3天入院。
入院查体：神志清，心肺未见异常，腹软，无压痛，妇科检查：宫颈光滑，子宫前位，略大，压痛阴性。
尿HCG阳性，B超示：宫内早孕，孕囊约2.0cm，可见胎心搏动。
诊断：宫内早孕，先兆流产。
给予黄体酮胶囊100mg bid po保胎治疗，绝对卧床休息，阴道出血停止，腹痛消失，住院5天后出院。
```

**分析输出**：

```json
{
  "score": 78,
  "level": "良好",
  "dimensions": {
    "consistency": 70,
    "completeness": 82,
    "temporalLogic": 85,
    "contradictions": 2
  },
  "issues": [
    {
      "type": "consistency",
      "severity": "warning",
      "message": "诊断为先兆流产，但描述中'阴道出血停止，腹痛消失'提示先兆流产诊断可能不成立"
    },
    {
      "type": "consistency",
      "severity": "warning",
      "message": "B超显示'可见胎心搏动'与'先兆流产'诊断存在矛盾"
    }
  ],
  "suggestions": [
    "建议复核诊断：若胎心搏动正常且症状消失，可能已转为'正常妊娠'",
    "建议明确出血原因，排除其他诊断"
  ]
}
```

---

## 故障排除

### 问题：API Key 无效

**症状**：报错 `401 Unauthorized` 或 `Invalid API Key`

**解决方案**：

1. 检查 `.env` 文件中 `OPENAI_API_KEY` 是否正确
2. 确认 API Key 有足够余额
3. 检查是否设置了正确的 `OPENAI_BASE_URL`

### 问题：响应速度慢

**症状**：分析需要等待很长时间

**解决方案**：

1. 使用 `gpt-3.5-turbo` 模型代替 `gpt-4`
2. 减少病历文本长度
3. 启用缓存避免重复分析

### 问题：WebSocket 连接失败

**症状**：Web 界面无法实时显示分析结果

**解决方案**：

1. 检查防火墙设置
2. 确认 WebSocket 端口未被占用
3. 使用 `ws://` 而非 `wss://`（仅开发环境）

### 问题：批量分析内存不足

**症状**：大批量分析时进程崩溃

**解决方案**：

1. 分批处理，每次不超过 100 条
2. 使用 `--chunk-size` 参数控制
3. 增加 Node.js 内存限制：`node --max-old-space-size=4096`

### 问题：导出 PDF 格式错乱

**症状**：导出的 PDF 排版混乱

**解决方案**：

1. 使用浏览器打印功能（Ctrl+P）
2. 选择「保存为 PDF」
3. 勾选「背景图形」选项

---

## 更多帮助

- 查看完整 API 文档：`npm run cli -- --help`
- 查看项目 GitHub：https://github.com/your-repo
- 提交 Issue：https://github.com/your-repo/issues
