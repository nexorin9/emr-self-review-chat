/**
 * CLI - 命令行界面
 * 支持从文件或stdin读取病历文本，输出分析结果到stdout或文件
 */

import { Command } from 'commander';
import fs from 'fs';
import path from 'path';
import { getNoteAnalyzer, NoteAnalyzer, AnalysisResult } from '../engine/analyzer';
import { loadEnv, getConfig } from '../config';

export interface CLIOptions {
  input?: string;
  output?: string;
  format: 'json' | 'markdown' | 'text';
  batch?: boolean;
  parallel?: boolean;
}

/**
 * 从文件读取病历文本
 */
export function readFromFile(filePath: string): string {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }

  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf-8');

  // 根据扩展名处理不同格式
  if (ext === '.json') {
    try {
      const jsonData = JSON.parse(content);
      // 支持 { notes: [] } 或 [{ content: '' }]
      if (Array.isArray(jsonData)) {
        return jsonData.map((item: { content?: string }, i: number) =>
          item.content || JSON.stringify(item)
        ).join('\n---\n');
      } else if (jsonData.notes && Array.isArray(jsonData.notes)) {
        return jsonData.notes.map((item: { content?: string }) =>
          item.content || JSON.stringify(item)
        ).join('\n---\n');
      } else if (jsonData.content) {
        return jsonData.content;
      }
      return JSON.stringify(jsonData);
    } catch {
      throw new Error(`JSON 解析失败: ${filePath}`);
    }
  } else if (ext === '.csv') {
    // CSV: 假设第一列为病历内容
    const lines = content.split('\n').filter(line => line.trim());
    if (lines.length === 0) {
      throw new Error(`CSV 文件为空: ${filePath}`);
    }
    // 简单处理：返回第一列内容（跳过表头）
    return lines.slice(1).join('\n');
  } else {
    // 纯文本或其他格式
    return content;
  }
}

/**
 * 从标准输入读取病历文本
 */
export function readFromStdin(): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';

    if (process.stdin.isTTY) {
      reject(new Error('标准输入为空，请通过管道传入病历文本或使用 --input 指定文件'));
      return;
    }

    process.stdin.setEncoding('utf-8');

    process.stdin.on('data', (chunk: string) => {
      data += chunk;
    });

    process.stdin.on('end', () => {
      if (!data.trim()) {
        reject(new Error('标准输入为空'));
        return;
      }
      resolve(data);
    });

    process.stdin.on('error', reject);
  });
}

/**
 * 分析病历文本
 */
export async function analyzeNote(
  text: string,
  options: Partial<CLIOptions> = {}
): Promise<AnalysisResult> {
  // 初始化配置
  loadEnv();
  const config = getConfig();

  // 检查 API Key
  if (!config.OPENAI_API_KEY) {
    throw new Error('未设置 OPENAI_API_KEY 环境变量，请在 .env 文件中配置');
  }

  const analyzerOptions: { enableParallel?: boolean } = {};
  if (options.parallel !== undefined) {
    analyzerOptions.enableParallel = options.parallel;
  }

  const analyzer = getNoteAnalyzer(analyzerOptions);
  const result = await analyzer.analyzeFragment(text);

  return result;
}

/**
 * 格式化分析结果
 */
export function formatResult(result: AnalysisResult, format: 'json' | 'markdown' | 'text'): string {
  switch (format) {
    case 'json':
      return formatAsJSON(result);
    case 'markdown':
      return formatAsMarkdown(result);
    case 'text':
    default:
      return formatAsText(result);
  }
}

/**
 * JSON 格式化
 */
function formatAsJSON(result: AnalysisResult): string {
  return JSON.stringify(result, null, 2);
}

/**
 * Markdown 格式化
 */
function formatAsMarkdown(result: AnalysisResult): string {
  const lines: string[] = [];

  // 标题
  lines.push('# 病历自审报告\n');

  // 总体评分
  lines.push(`## 综合评分: ${result.overallScore} (${result.level})`);
  lines.push('');

  // 各维度评分
  lines.push('## 各维度评分\n');
  lines.push(`- **一致性**: ${result.consistency.score}/100`);
  lines.push(`- **完整性**: ${result.completeness.score}/100`);
  lines.push(`- **时间逻辑**: ${result.temporalLogic.score}/100`);
  lines.push(`- **矛盾检测**: ${result.contradiction.score}/100`);
  lines.push('');

  // 问题汇总
  if (result.allIssues.length > 0) {
    lines.push('## 发现问题\n');
    for (const issue of result.allIssues) {
      const severityEmoji = issue.severity === 'high' ? '🔴' : issue.severity === 'medium' ? '🟡' : '🟢';
      lines.push(`### ${severityEmoji} [${issue.dimension}] ${issue.category}`);
      lines.push(issue.description);
      if (issue.position) {
        lines.push(`位置: ${issue.position}`);
      }
      lines.push('');
    }
  } else {
    lines.push('## 问题汇总\n');
    lines.push('✅ 未发现明显问题');
    lines.push('');
  }

  // 整改建议
  lines.push('## 整改建议\n');
  for (const suggestion of result.suggestions) {
    lines.push(`- ${suggestion}`);
  }

  return lines.join('\n');
}

/**
 * 纯文本格式化
 */
function formatAsText(result: AnalysisResult): string {
  const lines: string[] = [];

  lines.push('=' .repeat(50));
  lines.push('病历自审报告');
  lines.push('=' .repeat(50));
  lines.push('');

  lines.push(`综合评分: ${result.overallScore}/100 (${result.level})`);
  lines.push('');
  lines.push('各维度评分:');
  lines.push(`  一致性: ${result.consistency.score}/100`);
  lines.push(`  完整性: ${result.completeness.score}/100`);
  lines.push(`  时间逻辑: ${result.temporalLogic.score}/100`);
  lines.push(`  矛盾检测: ${result.contradiction.score}/100`);
  lines.push('');

  if (result.allIssues.length > 0) {
    lines.push(`发现问题: ${result.allIssues.length} 个`);
    lines.push('');

    for (const issue of result.allIssues) {
      const severityTag = `[${issue.severity.toUpperCase()}]`;
      lines.push(`${severityTag} [${issue.dimension}] ${issue.category}`);
      lines.push(`  ${issue.description}`);
      if (issue.position) {
        lines.push(`  位置: ${issue.position}`);
      }
      lines.push('');
    }
  } else {
    lines.push('未发现明显问题');
    lines.push('');
  }

  lines.push('-' .repeat(50));
  lines.push('整改建议:');
  for (const suggestion of result.suggestions) {
    lines.push(`  • ${suggestion}`);
  }
  lines.push('=' .repeat(50));

  return lines.join('\n');
}

/**
 * 输出结果到文件或 stdout
 */
export function outputResult(
  result: string,
  outputPath?: string
): void {
  if (outputPath) {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, result, 'utf-8');
    console.log(`结果已保存到: ${outputPath}`);
  } else {
    console.log(result);
  }
}

/**
 * 批量分析模式
 */
export async function processBatchFile(
  inputPath: string,
  options: CLIOptions
): Promise<AnalysisResult[]> {
  const content = readFromFile(inputPath);
  const notes = content.split(/---\n/).map(n => n.trim()).filter(n => n);

  if (notes.length === 0) {
    throw new Error('未在文件中找到有效的病历内容');
  }

  console.log(`发现 ${notes.length} 个病历，开始分析...\n`);

  const results: AnalysisResult[] = [];
  for (let i = 0; i < notes.length; i++) {
    process.stdout.write(`[${i + 1}/${notes.length}] 分析中...`);
    try {
      const result = await analyzeNote(notes[i], options);
      results.push(result);
      process.stdout.write(` 完成 (评分: ${result.overallScore})\n`);
    } catch (error) {
      process.stdout.write(` 失败: ${(error as Error).message}\n`);
      // 即使失败也继续处理下一个
    }
  }

  return results;
}

/**
 * 生成批量分析汇总报告
 */
export function generateSummaryReport(results: AnalysisResult[], format: 'json' | 'markdown' | 'text'): string {
  const total = results.length;
  if (total === 0) {
    return format === 'json' ? '{"error": "没有成功分析的病历"}' : '没有成功分析的病历';
  }

  const avgScore = results.reduce((sum, r) => sum + r.overallScore, 0) / total;
  const totalIssues = results.reduce((sum, r) => sum + r.allIssues.length, 0);
  const highSeverityCount = results.reduce(
    (sum, r) => sum + r.allIssues.filter(i => i.severity === 'high').length,
    0
  );

  if (format === 'json') {
    return JSON.stringify({
      summary: {
        totalNotes: total,
        averageScore: Math.round(avgScore * 10) / 10,
        totalIssues,
        highSeverityIssues: highSeverityCount,
      },
      results: results.map((r, i) => ({
        index: i + 1,
        score: r.overallScore,
        level: r.level,
        issueCount: r.allIssues.length,
      })),
    }, null, 2);
  }

  const lines: string[] = [];
  lines.push('=' .repeat(50));
  lines.push('批量分析汇总报告');
  lines.push('=' .repeat(50));
  lines.push('');
  lines.push(`分析病历数: ${total}`);
  lines.push(`平均评分: ${avgScore.toFixed(1)}/100`);
  lines.push(`发现问题总数: ${totalIssues}`);
  lines.push(`高优先级问题: ${highSeverityCount}`);
  lines.push('');
  lines.push('-' .repeat(50));
  lines.push('各病历评分:');
  lines.push('');

  for (let i = 0; i < results.length; i++) {
    const r = results[i];
    lines.push(`[${i + 1}] 评分: ${r.overallScore}/100 (${r.level}) - ${r.allIssues.length} 个问题`);
  }

  lines.push('=' .repeat(50));

  return lines.join('\n');
}

/**
 * 创建 CLI 程序
 */
export function createCLI(): Command {
  const program = new Command();

  program
    .name('emr-review')
    .description('病历实时自审对话系统 - CLI 工具')
    .version('1.0.0');

  // 单病历分析命令
  program
    .command('analyze')
    .alias('a')
    .description('分析单个病历文本')
    .option('-i, --input <path>', '输入文件路径')
    .option('-o, --output <path>', '输出文件路径')
    .option('-f, --format <type>', '输出格式 (json|markdown|text)', 'text')
    .option('--no-parallel', '禁用并行分析')
    .action(async (options) => {
      try {
        let text: string;

        if (options.input) {
          text = readFromFile(options.input);
        } else {
          text = await readFromStdin();
        }

        const result = await analyzeNote(text, {
          parallel: options.parallel,
        });

        const formatted = formatResult(result, options.format as 'json' | 'markdown' | 'text');
        outputResult(formatted, options.output);
      } catch (error) {
        console.error('分析失败:', (error as Error).message);
        process.exit(1);
      }
    });

  // 批量分析命令
  program
    .command('batch <inputPath>')
    .alias('b')
    .description('批量分析多个病历 (支持 CSV/JSON/纯文本格式)')
    .option('-o, --output <path>', '输出文件路径 (汇总报告)')
    .option('-f, --format <type>', '输出格式 (json|markdown|text)', 'text')
    .option('--no-parallel', '禁用并行分析')
    .action(async (inputPath, options) => {
      try {
        const results = await processBatchFile(inputPath, {
          ...options,
          batch: true,
        });

        const summary = generateSummaryReport(results, options.format as 'json' | 'markdown' | 'text');
        outputResult(summary, options.output);
      } catch (error) {
        console.error('批量分析失败:', (error as Error).message);
        process.exit(1);
      }
    });

  // 直接从 stdin 读取分析 (默认命令)
  program
    .command('*', { noHelp: true })
    .action(() => {
      // 如果没有传入任何命令，尝试从 stdin 读取
      readFromStdin()
        .then(async (text) => {
          const result = await analyzeNote(text);
          console.log(formatResult(result, 'text'));
        })
        .catch((error) => {
          console.error('错误:', error.message);
          console.log('\n用法:');
          console.log('  echo "病历文本" | emr-review');
          console.log('  emr-review analyze -i input.txt');
          console.log('  emr-review batch input.json');
          process.exit(1);
        });
    });

  return program;
}

/**
 * 运行 CLI
 */
export function runCLI(args: string[] = process.argv): void {
  const program = createCLI();
  program.parse(args);
}

// 如果直接运行此文件
if (require.main === module) {
  runCLI();
}

export default { runCLI };