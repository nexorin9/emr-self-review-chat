/**
 * 数据导入模块类型定义
 */

/**
 * 导入格式类型
 */
export type ImportFormat = 'csv' | 'json' | 'text' | 'unknown';

/**
 * 单条病历记录
 */
export interface MedicalRecord {
  /** 病历ID */
  id?: string;
  /** 病历内容 */
  content: string;
  /** 患者姓名（可选，用于追溯） */
  patientName?: string;
  /** 入院日期（可选） */
  admissionDate?: string;
  /** 科室（可选） */
  department?: string;
  /** 原始数据（导入时的原始形式） */
  rawData?: unknown;
}

/**
 * CSV导入选项
 */
export interface CSVImportOptions {
  /** 内容列索引（默认0） */
  contentColumn?: number;
  /** ID列索引（可选） */
  idColumn?: number;
  /** 是否包含表头（默认true） */
  hasHeader?: boolean;
  /** 分隔符（默认逗号） */
  delimiter?: string;
  /** 文本修饰符（默认双引号） */
  quoteChar?: string;
}

/**
 * JSON导入选项
 */
export interface JSONImportOptions {
  /** 内容字段名（默认content） */
  contentField?: string;
  /** ID字段名（默认id） */
  idField?: string;
  /** 根数组字段名（可选，用于 {notes: []} 格式） */
  rootField?: string;
}

/**
 * 文本导入选项
 */
export interface TextImportOptions {
  /** 分段方式：paragraph | line（默认paragraph） */
  splitMode?: 'paragraph' | 'line';
  /** 每段最小字符数（默认50） */
  minLength?: number;
  /** 是否保留空白行（默认false） */
  preserveBlank?: boolean;
}

/**
 * 通用导入选项
 */
export interface ImportOptions {
  /** 导入格式（自动检测时设为auto） */
  format?: ImportFormat | 'auto';
  /** 是否进行脱敏处理（默认true） */
  anonymize?: boolean;
  /** 是否验证内容（默认true） */
  validate?: boolean;
  /** CSV选项 */
  csv?: CSVImportOptions;
  /** JSON选项 */
  json?: JSONImportOptions;
  /** 文本选项 */
  text?: TextImportOptions;
}

/**
 * 导入结果
 */
export interface ImportResult {
  /** 成功导入的病历数 */
  successCount: number;
  /** 导入失败的病历数 */
  failureCount: number;
  /** 病历列表 */
  records: MedicalRecord[];
  /** 错误列表 */
  errors: Array<{
    index: number;
    message: string;
    rawData?: unknown;
  }>;
  /** 检测到的格式 */
  detectedFormat: ImportFormat;
}

/**
 * 格式检测结果
 */
export interface FormatDetectionResult {
  /** 检测到的格式 */
  format: ImportFormat;
  /** 置信度 */
  confidence: number;
  /** 附加信息 */
  details?: {
    /** JSON数组长度 */
    jsonArrayLength?: number;
    /** CSV行数 */
    csvRowCount?: number;
    /** 文本分段数 */
    textSegmentCount?: number;
  };
}

/**
 * 导入器接口
 */
export interface Importer {
  /** 导入数据 */
  import(data: string | Buffer): Promise<ImportResult>;
  /** 检测格式 */
  detect(data: string | Buffer): FormatDetectionResult;
}
