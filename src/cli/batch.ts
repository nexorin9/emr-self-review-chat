/**
 * CLI 批量分析模块
 * 支持批量分析多个病历文件，输出汇总报告
 */

import fs from 'fs';
import path from 'path';
import { AnalysisResult } from '../engine/analyzer';
import { getImportManager, ImportManager } from '../importers/manager';
import { analyzeNote, formatResult, CLIOptions } from './index';

export interface BatchProgress {
  current: number;
  total: number;
  percentage: number;
  currentFile?: string;
  successCount: number;
  failureCount: number;
}

export interface BatchResult {
  success: boolean;
  results: AnalysisResult[];
  failures: Array<{ index: number; error: string; content?: string }>;
  totalProcessed: number;
  totalSuccess: number;
  totalFailure: number;
  averageScore: number;
  totalIssues: number;
  highSeverityIssues: number;
  processingTime: number;
}

export interface BatchOptions {
  parallel?: boolean;
  maxConcurrency?: number;
  outputFormat?: 'json' | 'markdown' | 'text';
  includeContent?: boolean;
}

/**
 * 进度条类
 */
export class ProgressBar {
  private total: number;
  private current: number;
  private width: number;
  private startTime: number;
  private currentFile?: string;

  constructor(total: number, width: number = 40) {
    this.total = total;
    this.current = 0;
    this.width = width;
    this.startTime = Date.now();
  }

  /**
   * 更新进度
   */
  update(current: number, currentFile?: string): void {
    this.current = current;
    this.currentFile = currentFile;
    this.render();
  }

  /**
   * 渲染进度条
   */
  private render(): void {
    const percentage = this.total > 0 ? Math.round((this.current / this.total) * 100) : 0;
    const filled = Math.round((this.current / this.total) * this.width);
    const empty = this.width - filled;

    const elapsed = Date.now() - this.startTime;
    const estimatedTotal = this.current > 0 ? (elapsed / this.current) * this.total : 0;
    const remaining = Math.max(0, estimatedTotal - elapsed);
    const remainingStr = this.formatTime(remaining);
    const elapsedStr = this.formatTime(elapsed);

    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    const fileInfo = this.currentFile ? ` | ${this.currentFile}` : '';

    process.stdout.write(
      `\r[${bar}] ${percentage}% (${this.current}/${this.total}) ${elapsedStr}<${remainingStr}${fileInfo}`
    );
  }

  /**
   * 格式化时间
   */
  private formatTime(ms: number): string {
    const seconds = Math.floor(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);

    if (hours > 0) {
      return `${hours}h${minutes % 60}m`;
    } else if (minutes > 0) {
      return `${minutes}m${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }

  /**
   * 清除进度条
   */
  clear(): void {
    process.stdout.write('\r' + ' '.repeat(120) + '\r');
  }

  /**
   * 完成时显示统计
   */
  finish(successCount: number, failureCount: number): void {
    this.clear();
    const elapsed = Date.now() - this.startTime;
    console.log(`\n完成！耗时: ${this.formatTime(elapsed)}`);
    console.log(`成功: ${successCount} | 失败: ${failureCount} | 总计: ${this.total}`);
  }
}

/**
 * 批量分析单个文件
 */
export async function processBatchFile(
  inputPath: string,
  options: BatchOptions = {}
): Promise<BatchResult> {
  const startTime = Date.now();

  // 使用 ImportManager 进行格式检测和导入
  const importManager = getImportManager({ anonymize: true });
  const importResult = await importManager.importFromFile(inputPath);

  if (importResult.records.length === 0) {
    return {
      success: false,
      results: [],
      failures: [],
      totalProcessed: 0,
      totalSuccess: 0,
      totalFailure: 0,
      averageScore: 0,
      totalIssues: 0,
      highSeverityIssues: 0,
      processingTime: Date.now() - startTime,
    };
  }

  const total = importResult.records.length;
  const progress = new ProgressBar(total);
  const results: AnalysisResult[] = [];
  const failures: Array<{ index: number; error: string; content?: string }> = [];

  // 设置并发数
  const maxConcurrency = options.maxConcurrency || (options.parallel !== false ? 3 : 1);

  if (maxConcurrency === 1) {
    // 串行处理
    for (let i = 0; i < importResult.records.length; i++) {
      const record = importResult.records[i];
      progress.update(i + 1, record.id);

      try {
        const result = await analyzeNote(record.content, { parallel: options.parallel });
        results.push(result);
      } catch (error) {
        failures.push({
          index: i,
          error: (error as Error).message,
          content: options.includeContent ? record.content : undefined,
        });
      }
    }
  } else {
    // 并发处理
    const chunks: Array<typeof importResult.records> = [];
    for (let i = 0; i < importResult.records.length; i += maxConcurrency) {
      chunks.push(importResult.records.slice(i, i + maxConcurrency));
    }

    let processedCount = 0;
    for (const chunk of chunks) {
      const promises = chunk.map(async (record, idx) => {
        const globalIndex = processedCount + idx;
        progress.update(globalIndex + 1, record.id);

        try {
          const result = await analyzeNote(record.content, { parallel: true });
          return { success: true, result, index: globalIndex };
        } catch (error) {
          return {
            success: false,
            error: (error as Error).message,
            content: options.includeContent ? record.content : undefined,
            index: globalIndex,
          };
        }
      });

      const chunkResults = await Promise.all(promises);
      for (const item of chunkResults) {
        if ('result' in item && item.result) {
          results.push(item.result);
        } else {
          failures.push({
            index: item.index,
            error: (item as { error?: string }).error || 'Unknown error',
            content: (item as { content?: string }).content,
          });
        }
      }
      processedCount += chunk.length;
    }
  }

  progress.finish(results.length, failures.length);

  // 计算统计
  const averageScore = results.length > 0
    ? results.reduce((sum, r) => sum + r.overallScore, 0) / results.length
    : 0;
  const totalIssues = results.reduce((sum, r) => sum + r.allIssues.length, 0);
  const highSeverityIssues = results.reduce(
    (sum, r) => sum + r.allIssues.filter(i => i.severity === 'high').length,
    0
  );

  return {
    success: failures.length === 0,
    results,
    failures,
    totalProcessed: total,
    totalSuccess: results.length,
    totalFailure: failures.length,
    averageScore: Math.round(averageScore * 10) / 10,
    totalIssues,
    highSeverityIssues,
    processingTime: Date.now() - startTime,
  };
}

/**
 * 批量分析目录中的所有文件
 */
export async function processBatchDirectory(
  inputDir: string,
  options: BatchOptions = {}
): Promise<Map<string, BatchResult>> {
  const results = new Map<string, BatchResult>();

  // 检查目录是否存在
  if (!fs.existsSync(inputDir)) {
    throw new Error(`目录不存在: ${inputDir}`);
  }

  if (!fs.statSync(inputDir).isDirectory()) {
    throw new Error(`不是有效目录: ${inputDir}`);
  }

  // 获取所有支持的文件
  const supportedExts = ['.json', '.csv', '.txt'];
  const files = fs.readdirSync(inputDir)
    .filter(file => {
      const ext = path.extname(file).toLowerCase();
      return supportedExts.includes(ext) && !file.startsWith('.');
    })
    .sort();

  if (files.length === 0) {
    console.log('目录中没有找到支持的文件 (.json, .csv, .txt)');
    return results;
  }

  console.log(`\n发现 ${files.length} 个文件开始批量分析...\n`);

  for (const file of files) {
    const filePath = path.join(inputDir, file);
    console.log(`\n处理文件: ${file}`);

    try {
      const result = await processBatchFile(filePath, options);
      results.set(file, result);
    } catch (error) {
      results.set(file, {
        success: false,
        results: [],
        failures: [],
        totalProcessed: 0,
        totalSuccess: 0,
        totalFailure: 0,
        averageScore: 0,
        totalIssues: 0,
        highSeverityIssues: 0,
        processingTime: 0,
      });
    }
  }

  return results;
}

/**
 * 生成汇总报告
 */
export function generateBatchSummary(
  batchResult: BatchResult,
  format: 'json' | 'markdown' | 'text' = 'text'
): string {
  switch (format) {
    case 'json':
      return generateJsonSummary(batchResult);
    case 'markdown':
      return generateMarkdownSummary(batchResult);
    default:
      return generateTextSummary(batchResult);
  }
}

/**
 * 生成 JSON 格式汇总
 */
function generateJsonSummary(result: BatchResult): string {
  const summary = {
    success: result.success,
    statistics: {
      totalProcessed: result.totalProcessed,
      totalSuccess: result.totalSuccess,
      totalFailure: result.totalFailure,
      averageScore: result.averageScore,
      totalIssues: result.totalIssues,
      highSeverityIssues: result.highSeverityIssues,
      processingTimeMs: result.processingTime,
      processingTimeFormatted: formatDuration(result.processingTime),
    },
    results: result.results.map((r, i) => ({
      index: i + 1,
      score: r.overallScore,
      level: r.level,
      issueCount: r.allIssues.length,
      highSeverityCount: r.allIssues.filter(i => i.severity === 'high').length,
    })),
    failures: result.failures.map(f => ({
      index: f.index + 1,
      error: f.error,
    })),
  };

  return JSON.stringify(summary, null, 2);
}

/**
 * 生成 Markdown 格式汇总
 */
function generateMarkdownSummary(result: BatchResult): string {
  const lines: string[] = [];

  lines.push('# 批量分析汇总报告\n');
  lines.push(`**处理时间**: ${formatDuration(result.processingTime)}`);
  lines.push('');

  // 统计信息
  lines.push('## 统计信息\n');
  lines.push(`| 指标 | 值 |`);
  lines.push(`| --- | --- |`);
  lines.push(`| 总计处理 | ${result.totalProcessed} |`);
  lines.push(`| 成功 | ${result.totalSuccess} |`);
  lines.push(`| 失败 | ${result.totalFailure} |`);
  lines.push(`| 平均评分 | ${result.averageScore}/100 |`);
  lines.push(`| 发现问题 | ${result.totalIssues} |`);
  lines.push(`| 高优先级问题 | ${result.highSeverityIssues} |`);
  lines.push('');

  // 评分分布
  if (result.results.length > 0) {
    lines.push('## 评分分布\n');
    const scoreRanges = [
      { label: '优秀 (90-100)', min: 90, max: 100, count: 0 },
      { label: '良好 (75-89)', min: 75, max: 89, count: 0 },
      { label: '一般 (60-74)', min: 60, max: 74, count: 0 },
      { label: '需改进 (<60)', min: 0, max: 59, count: 0 },
    ];

    for (const r of result.results) {
      for (const range of scoreRanges) {
        if (r.overallScore >= range.min && r.overallScore <= range.max) {
          range.count++;
          break;
        }
      }
    }

    lines.push('| 等级 | 数量 |');
    lines.push('| --- | --- |');
    for (const range of scoreRanges) {
      const bar = '█'.repeat(range.count);
      lines.push(`| ${range.label} | ${range.count} ${bar} |`);
    }
    lines.push('');

    // 各病历详情
    lines.push('## 各病历详情\n');
    lines.push('| # | 评分 | 等级 | 问题数 | 高优先级 |');
    lines.push('| --- | --- | --- | --- | --- |');
    for (let i = 0; i < result.results.length; i++) {
      const r = result.results[i];
      const highCount = r.allIssues.filter(i => i.severity === 'high').length;
      lines.push(`| ${i + 1} | ${r.overallScore} | ${r.level} | ${r.allIssues.length} | ${highCount} |`);
    }
    lines.push('');
  }

  // 失败列表
  if (result.failures.length > 0) {
    lines.push('## 失败记录\n');
    for (const f of result.failures) {
      lines.push(`- **[${f.index + 1}]**: ${f.error}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

/**
 * 生成纯文本格式汇总
 */
function generateTextSummary(result: BatchResult): string {
  const lines: string[] = [];

  lines.push('=' .repeat(60));
  lines.push('批量分析汇总报告');
  lines.push('=' .repeat(60));
  lines.push('');
  lines.push(`处理时间: ${formatDuration(result.processingTime)}`);
  lines.push('');
  lines.push('【统计信息】');
  lines.push(`  总计处理: ${result.totalProcessed}`);
  lines.push(`  成功: ${result.totalSuccess}`);
  lines.push(`  失败: ${result.totalFailure}`);
  lines.push(`  平均评分: ${result.averageScore}/100`);
  lines.push(`  发现问题: ${result.totalIssues}`);
  lines.push(`  高优先级问题: ${result.highSeverityIssues}`);
  lines.push('');

  // 评分分布
  if (result.results.length > 0) {
    lines.push('【评分分布】');
    const scoreRanges = [
      { label: '优秀 (90-100)', min: 90, max: 100, count: 0 },
      { label: '良好 (75-89)', min: 75, max: 89, count: 0 },
      { label: '一般 (60-74)', min: 60, max: 74, count: 0 },
      { label: '需改进 (<60)', min: 0, max: 59, count: 0 },
    ];

    for (const r of result.results) {
      for (const range of scoreRanges) {
        if (r.overallScore >= range.min && r.overallScore <= range.max) {
          range.count++;
          break;
        }
      }
    }

    for (const range of scoreRanges) {
      const bar = '█'.repeat(Math.min(range.count, 20));
      lines.push(`  ${range.label}: ${range.count} ${bar}`);
    }
    lines.push('');

    // 各病历详情
    lines.push('【各病历详情】');
    lines.push('-'.repeat(60));
    for (let i = 0; i < result.results.length; i++) {
      const r = result.results[i];
      const highCount = r.allIssues.filter(item => item.severity === 'high').length;
      lines.push(`[${i + 1}] 评分: ${r.overallScore}/100 (${r.level}) - 问题: ${r.allIssues.length}个 (高优先级: ${highCount})`);
    }
    lines.push('');
  }

  // 失败列表
  if (result.failures.length > 0) {
    lines.push('【失败记录】');
    for (const f of result.failures) {
      lines.push(`  [${f.index + 1}] ${f.error}`);
    }
    lines.push('');
  }

  lines.push('=' .repeat(60));

  return lines.join('\n');
}

/**
 * 格式化时长
 */
function formatDuration(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);

  if (hours > 0) {
    return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
  } else if (minutes > 0) {
    return `${minutes}m ${seconds % 60}s`;
  } else {
    return `${seconds}s`;
  }
}

/**
 * 输出结果到文件
 */
export function outputBatchResults(
  result: BatchResult,
  outputPath?: string,
  format: 'json' | 'markdown' | 'text' = 'text'
): void {
  const summary = generateBatchSummary(result, format);

  if (outputPath) {
    const dir = path.dirname(outputPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(outputPath, summary, 'utf-8');
    console.log(`\n汇总报告已保存到: ${outputPath}`);
  } else {
    console.log('\n' + summary);
  }
}

/**
 * 输出目录批量处理结果
 */
export function outputDirectoryResults(
  results: Map<string, BatchResult>,
  outputDir?: string,
  format: 'json' | 'markdown' | 'text' = 'text'
): void {
  // 输出每个文件的报告
  for (const [filename, result] of results) {
    const baseName = path.basename(filename, path.extname(filename));
    const outputPath = outputDir
      ? path.join(outputDir, `${baseName}-report.${format === 'markdown' ? 'md' : format}`)
      : undefined;

    outputBatchResults(result, outputPath, format);
  }

  // 生成总报告
  const totalStats = {
    totalFiles: results.size,
    totalProcessed: 0,
    totalSuccess: 0,
    totalFailure: 0,
    averageScore: 0,
    totalIssues: 0,
    highSeverityIssues: 0,
  };

  let scoreSum = 0;
  let fileCount = 0;

  for (const [filename, result] of results) {
    totalStats.totalProcessed += result.totalProcessed;
    totalStats.totalSuccess += result.totalSuccess;
    totalStats.totalFailure += result.totalFailure;
    totalStats.totalIssues += result.totalIssues;
    totalStats.highSeverityIssues += result.highSeverityIssues;

    if (result.results.length > 0) {
      scoreSum += result.averageScore * result.results.length;
      fileCount += result.results.length;
    }
  }

  totalStats.averageScore = fileCount > 0 ? Math.round((scoreSum / fileCount) * 10) / 10 : 0;

  // 输出总报告
  const summaryLines: string[] = [];
  summaryLines.push('='.repeat(60));
  summaryLines.push('批量目录分析总报告');
  summaryLines.push('='.repeat(60));
  summaryLines.push('');
  summaryLines.push(`处理文件数: ${totalStats.totalFiles}`);
  summaryLines.push(`总计处理: ${totalStats.totalProcessed}`);
  summaryLines.push(`成功: ${totalStats.totalSuccess}`);
  summaryLines.push(`失败: ${totalStats.totalFailure}`);
  summaryLines.push(`平均评分: ${totalStats.averageScore}/100`);
  summaryLines.push(`发现问题: ${totalStats.totalIssues}`);
  summaryLines.push(`高优先级问题: ${totalStats.highSeverityIssues}`);
  summaryLines.push('='.repeat(60));

  if (outputDir) {
    const summaryPath = path.join(outputDir, `summary.${format === 'markdown' ? 'md' : format}`);
    fs.writeFileSync(summaryPath, summaryLines.join('\n'), 'utf-8');
    console.log(`\n总报告已保存到: ${summaryPath}`);
  } else {
    console.log('\n' + summaryLines.join('\n'));
  }
}

export default {
  ProgressBar,
  processBatchFile,
  processBatchDirectory,
  generateBatchSummary,
  outputBatchResults,
  outputDirectoryResults,
};