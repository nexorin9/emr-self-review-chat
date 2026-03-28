import dotenv from 'dotenv';
import path from 'path';

export interface Config {
  OPENAI_API_KEY: string;
  OPENAI_BASE_URL: string;
  LLM_MODEL: string;
  LLM_TEMPERATURE: number;
  LLM_MAX_TOKENS: number;
  PORT: number;
  NODE_ENV: 'development' | 'production' | 'test';
}

let configInstance: Config | null = null;

export function loadEnv(): void {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}

export function getConfig(): Config {
  if (configInstance) {
    return configInstance;
  }

  loadEnv();

  configInstance = {
    OPENAI_API_KEY: process.env.OPENAI_API_KEY || '',
    OPENAI_BASE_URL: process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    LLM_MODEL: process.env.LLM_MODEL || 'gpt-3.5-turbo',
    LLM_TEMPERATURE: parseFloat(process.env.LLM_TEMPERATURE || '0.7'),
    LLM_MAX_TOKENS: parseInt(process.env.LLM_MAX_TOKENS || '2000', 10),
    PORT: parseInt(process.env.PORT || '3000', 10),
    NODE_ENV: (process.env.NODE_ENV as Config['NODE_ENV']) || 'development',
  };

  return configInstance;
}

export function resetConfig(): void {
  configInstance = null;
}
