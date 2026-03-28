/**
 * 数据导入管理器
 * 支持 CSV、JSON、纯文本 三种格式导入
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  ImportFormat,
  ImportOptions,
  ImportResult,
  MedicalRecord,
  FormatDetectionResult,
  CSVImportOptions,
  JSONImportOptions,
  TextImportOptions,
  Importer,
} from './types';

// 导入器单例
let importerInstance: ImportManager | null = null;

/**
 * CSV 导入器
 */
export class CSVImporter implements Importer {
  private options: CSVImportOptions;

  constructor(options: CSVImportOptions = {}) {
    this.options = {
      contentColumn: 0,
      hasHeader: true,
      delimiter: ',',
      quoteChar: '"',
      ...options,
    };
  }

  /**
   * 导入 CSV 数据
   */
  async import(data: string | Buffer): Promise<ImportResult> {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const lines = this.parseCSV(content);
    const records: MedicalRecord[] = [];
    const errors: ImportResult['errors'] = [];

    const startIndex = this.options.hasHeader ? 1 : 0;
    const contentCol = this.options.contentColumn || 0;
    const idCol = this.options.idColumn;

    for (let i = startIndex; i < lines.length; i++) {
      const line = lines[i];
      if (!line || line.trim() === '') continue;

      try {
        const fields = this.parseLine(line);
        const content = fields[contentCol];

        if (!content || content.trim() === '') {
          errors.push({ index: i, message: '内容为空' });
          continue;
        }

        const record: MedicalRecord = {
          id: idCol !== undefined ? fields[idCol] : `csv-${i}`,
          content: content.trim(),
          rawData: fields,
        };

        records.push(record);
      } catch (err) {
        errors.push({
          index: i,
          message: `解析失败: ${(err as Error).message}`,
          rawData: line,
        });
      }
    }

    return {
      successCount: records.length,
      failureCount: errors.length,
      records,
      errors,
      detectedFormat: 'csv',
    };
  }

  /**
   * 检测是否为 CSV 格式
   */
  detect(data: string | Buffer): FormatDetectionResult {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const lines = content.split(/\r?\n/).filter(l => l.trim() !== '');

    if (lines.length < 2) {
      return { format: 'unknown', confidence: 0 };
    }

    // 检查是否有多列分隔符
    const firstLine = lines[0];
    const delimiter = this.options.delimiter || ',';
    const fieldCount = this.parseLine(firstLine).length;

    if (fieldCount < 2) {
      return { format: 'unknown', confidence: 0 };
    }

    // 检查后续行是否有相同的字段数
    let consistentRows = 1;
    for (let i = 1; i < Math.min(lines.length, 5); i++) {
      const fields = this.parseLine(lines[i]);
      if (fields.length === fieldCount) {
        consistentRows++;
      }
    }

    const confidence = consistentRows / Math.min(lines.length, 5);

    return {
      format: confidence > 0.6 ? 'csv' : 'unknown',
      confidence,
      details: { csvRowCount: lines.length },
    };
  }

  /**
   * 解析 CSV 内容为行
   */
  private parseCSV(content: string): string[] {
    return content.split(/\r?\n/);
  }

  /**
   * 解析单行 CSV（处理引号和分隔符）
   */
  private parseLine(line: string): string[] {
    const delimiter = this.options.delimiter || ',';
    const quoteChar = this.options.quoteChar || '"';
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      const nextChar = line[i + 1];

      if (char === quoteChar) {
        if (inQuotes && nextChar === quoteChar) {
          // 转义引号
          current += quoteChar;
          i++;
        } else {
          // 引号切换
          inQuotes = !inQuotes;
        }
      } else if (char === delimiter && !inQuotes) {
        fields.push(current);
        current = '';
      } else {
        current += char;
      }
    }

    fields.push(current);
    return fields;
  }
}

/**
 * JSON 导入器
 */
export class JSONImporter implements Importer {
  private options: JSONImportOptions;

  constructor(options: JSONImportOptions = {}) {
    this.options = {
      contentField: 'content',
      idField: 'id',
      ...options,
    };
  }

  /**
   * 导入 JSON 数据
   */
  async import(data: string | Buffer): Promise<ImportResult> {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const records: MedicalRecord[] = [];
    const errors: ImportResult['errors'] = [];

    try {
      const parsed = JSON.parse(content);
      const items = this.extractItems(parsed);

      for (let i = 0; i < items.length; i++) {
        try {
          const item = items[i];
          const contentField = this.options.contentField || 'content';
          const content = this.getNestedValue(item, contentField);

          if (!content || typeof content !== 'string') {
            errors.push({
              index: i,
              message: `内容字段 "${contentField}" 不存在或无效`,
              rawData: item,
            });
            continue;
          }

          const idField = this.options.idField || 'id';
          const record: MedicalRecord = {
            id: (this.getNestedValue(item, idField) as string) || `json-${i}`,
            content: content.trim(),
            patientName: this.getNestedValue(item, 'patientName') as string || undefined,
            admissionDate: this.getNestedValue(item, 'admissionDate') as string || undefined,
            department: this.getNestedValue(item, 'department') as string || undefined,
            rawData: item,
          };

          records.push(record);
        } catch (err) {
          errors.push({
            index: i,
            message: `解析第 ${i} 条记录失败: ${(err as Error).message}`,
            rawData: items[i],
          });
        }
      }
    } catch (err) {
      errors.push({
        index: 0,
        message: `JSON 解析失败: ${(err as Error).message}`,
        rawData: content.substring(0, 200),
      });
    }

    return {
      successCount: records.length,
      failureCount: errors.length,
      records,
      errors,
      detectedFormat: 'json',
    };
  }

  /**
   * 检测是否为 JSON 格式
   */
  detect(data: string | Buffer): FormatDetectionResult {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const trimmed = content.trim();

    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      return { format: 'unknown', confidence: 0 };
    }

    try {
      const parsed = JSON.parse(content);

      if (Array.isArray(parsed)) {
        const item = parsed[0];
        const contentField = this.options.contentField || 'content';
        if (item && typeof item === 'object' && contentField in item) {
          return {
            format: 'json',
            confidence: 0.95,
            details: { jsonArrayLength: parsed.length },
          };
        }
      } else if (typeof parsed === 'object' && parsed !== null) {
        const obj = parsed as Record<string, unknown>;
        // 检查是否是 {notes: []} 格式
        const rootField = this.options.rootField || 'notes';
        const rootArray = obj[rootField];
        if (Array.isArray(rootArray)) {
          return {
            format: 'json',
            confidence: 0.9,
            details: { jsonArrayLength: rootArray.length },
          };
        }
        // 检查是否本身就是单条记录
        const contentField = this.options.contentField || 'content';
        if (contentField in obj) {
          return {
            format: 'json',
            confidence: 0.85,
            details: { jsonArrayLength: 1 },
          };
        }
      }

      return { format: 'unknown', confidence: 0.3 };
    } catch {
      return { format: 'unknown', confidence: 0 };
    }
  }

  /**
   * 从解析结果中提取数组
   */
  private extractItems(parsed: unknown): unknown[] {
    if (Array.isArray(parsed)) {
      return parsed;
    }

    if (typeof parsed === 'object' && parsed !== null) {
      const obj = parsed as Record<string, unknown>;
      const rootField = this.options.rootField || 'notes';
      const rootArray = obj[rootField];
      if (Array.isArray(rootArray)) {
        return rootArray;
      }
      // 如果是单个对象，包装成数组
      const contentField = this.options.contentField || 'content';
      if (contentField in obj) {
        return [obj];
      }
    }

    return [];
  }

  /**
   * 获取嵌套字段值
   */
  private getNestedValue(obj: unknown, path: string): unknown {
    if (!obj || typeof obj !== 'object') return undefined;

    const parts = path.split('.');
    let current: unknown = obj;

    for (const part of parts) {
      if (current && typeof current === 'object' && part in current) {
        current = (current as Record<string, unknown>)[part];
      } else {
        return undefined;
      }
    }

    return current;
  }
}

/**
 * 文本导入器
 */
export class TextImporter implements Importer {
  private options: TextImportOptions;

  constructor(options: TextImportOptions = {}) {
    this.options = {
      splitMode: 'paragraph',
      minLength: 50,
      preserveBlank: false,
      ...options,
    };
  }

  /**
   * 导入文本数据
   */
  async import(data: string | Buffer): Promise<ImportResult> {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const records: MedicalRecord[] = [];
    const errors: ImportResult['errors'] = [];

    const segments = this.splitText(content);

    for (let i = 0; i < segments.length; i++) {
      const segment = segments[i];

      if (!segment || segment.trim() === '') continue;

      const trimmed = segment.trim();
      if (trimmed.length < (this.options.minLength || 50)) {
        if (this.options.preserveBlank) {
          errors.push({
            index: i,
            message: `段落过短 (${trimmed.length} < ${this.options.minLength})`,
            rawData: segment,
          });
        }
        continue;
      }

      const record: MedicalRecord = {
        id: `text-${i}`,
        content: trimmed,
        rawData: segment,
      };

      records.push(record);
    }

    return {
      successCount: records.length,
      failureCount: errors.length,
      records,
      errors,
      detectedFormat: 'text',
    };
  }

  /**
   * 检测是否为文本格式
   */
  detect(data: string | Buffer): FormatDetectionResult {
    const content = typeof data === 'string' ? data : data.toString('utf-8');
    const trimmed = content.trim();

    // JSON 和 CSV 检测失败时才认为是文本
    if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.includes(',')) {
      return { format: 'unknown', confidence: 0 };
    }

    // 检查段落数量
    const segments = this.splitText(content);
    const validSegments = segments.filter(s => s.trim().length >= (this.options.minLength || 50));

    return {
      format: 'text',
      confidence: validSegments.length > 0 ? 0.8 : 0.3,
      details: { textSegmentCount: validSegments.length },
    };
  }

  /**
   * 分割文本为段落
   */
  private splitText(content: string): string[] {
    if (this.options.splitMode === 'line') {
      return content.split(/\r?\n/);
    }

    // 按段落分割（双换行或多个换行）
    const paragraphs = content.split(/\n\s*\n/);
    return paragraphs;
  }
}

/**
 * 基础脱敏函数
 */
export function basicAnonymizer(text: string): string {
  let result = text;

  // 姓名脱敏：[患者A]、[患者B] 等
  result = result.replace(/([\u4e00-\u9fa5]{2,4})(，|。|：|:|，就诊|，住院|，入院)/g, '[患者X]$2');

  // 手机号脱敏
  result = result.replace(/1[3-9]\d{9}/g, '1XXXXXXXXXX');

  // 身份证号脱敏
  result = result.replace(/\d{17}[\dXx]/g, 'XXXXXXXXXXXXXXXXX');

  // 地址脱敏（简化）
  result = result.replace(/[\u4e00-\u9fa5]{1,10}省[\u4e00-\u9fa5]{1,10}市[\u4e00-\u9fa5]{1,10}区?/g, 'XX省XX市XX区');

  return result;
}

/**
 * 导入管理器（统一入口）
 */
export class ImportManager {
  private csvImporter: CSVImporter;
  private jsonImporter: JSONImporter;
  private textImporter: TextImporter;
  private options: ImportOptions;

  constructor(options: ImportOptions = {}) {
    this.options = {
      format: 'auto',
      anonymize: true,
      validate: true,
      csv: {},
      json: {},
      text: {},
    };
    this.csvImporter = new CSVImporter(this.options.csv);
    this.jsonImporter = new JSONImporter(this.options.json);
    this.textImporter = new TextImporter(this.options.text);
  }

  /**
   * 从文件导入
   */
  async importFromFile(filePath: string, options?: ImportOptions): Promise<ImportResult> {
    const content = fs.readFileSync(filePath);
    const ext = path.extname(filePath).toLowerCase();

    let format: ImportFormat | 'auto' = options?.format || 'auto';

    // 根据扩展名推断格式
    if (format === 'auto') {
      switch (ext) {
        case '.csv':
          format = 'csv';
          break;
        case '.json':
          format = 'json';
          break;
        case '.txt':
        case '.text':
          format = 'text';
          break;
        default:
          format = 'auto';
      }
    }

    return this.import(content.toString('utf-8'), { ...options, format });
  }

  /**
   * 导入数据
   */
  async import(data: string, options?: ImportOptions): Promise<ImportResult> {
    const opts = { ...this.options, ...options };

    let format = opts.format || 'auto';

    // 自动检测格式
    if (format === 'auto') {
      const detection = this.detectFormat(data);
      format = detection.format;
    }

    let importer: Importer;

    switch (format) {
      case 'csv':
        importer = new CSVImporter(opts.csv);
        break;
      case 'json':
        importer = new JSONImporter(opts.json);
        break;
      case 'text':
        importer = new TextImporter(opts.text);
        break;
      default:
        // 尝试所有导入器，取成功率最高的
        return this.importWithFallback(data, opts);
    }

    let result = await importer.import(data);

    // 脱敏处理
    if (opts.anonymize) {
      result.records = result.records.map(record => ({
        ...record,
        content: basicAnonymizer(record.content),
      }));
    }

    return result;
  }

  /**
   * 检测数据格式
   */
  detectFormat(data: string | Buffer): FormatDetectionResult {
    const content = typeof data === 'string' ? data : data.toString('utf-8');

    // 尝试 JSON 检测
    const jsonResult = this.jsonImporter.detect(content);
    if (jsonResult.confidence > 0.8) {
      return jsonResult;
    }

    // 尝试 CSV 检测
    const csvResult = this.csvImporter.detect(content);
    if (csvResult.confidence > 0.6) {
      return csvResult;
    }

    // 尝试文本检测
    const textResult = this.textImporter.detect(content);
    if (textResult.confidence > 0.3) {
      return textResult;
    }

    return { format: 'unknown', confidence: 0 };
  }

  /**
   * 尝试多种格式，取最优结果
   */
  private async importWithFallback(
    data: string,
    options: ImportOptions
  ): Promise<ImportResult> {
    const results: ImportResult[] = [];

    const importers = [
      { importer: this.csvImporter, format: 'csv' as ImportFormat },
      { importer: this.jsonImporter, format: 'json' as ImportFormat },
      { importer: this.textImporter, format: 'text' as ImportFormat },
    ];

    for (const { importer, format } of importers) {
      const result = await importer.import(data);
      results.push(result);

      // 如果成功率超过 50%，使用这个结果
      if (result.records.length > 0 && result.successCount / (result.successCount + result.failureCount) > 0.5) {
        // 脱敏处理
        if (options.anonymize) {
          return {
            ...result,
            records: result.records.map(record => ({
              ...record,
              content: basicAnonymizer(record.content),
            })),
          };
        }
        return result;
      }
    }

    // 返回最佳结果（最多记录的那个）
    const best = results.reduce((a, b) => (a.records.length > b.records.length ? a : b));

    return {
      ...best,
      detectedFormat: best.records.length > 0 ? best.detectedFormat : 'unknown',
    };
  }
}

/**
 * 获取导入管理器单例
 */
export function getImportManager(options?: ImportOptions): ImportManager {
  if (!importerInstance) {
    importerInstance = new ImportManager(options);
  }
  return importerInstance;
}

/**
 * 重置导入管理器（用于测试）
 */
export function resetImportManager(): void {
  importerInstance = null;
}

// 导出类型
export * from './types';
