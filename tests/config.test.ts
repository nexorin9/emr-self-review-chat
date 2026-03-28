import { getConfig, resetConfig } from '../src/config';
import dotenv from 'dotenv';
import path from 'path';

describe('Config', () => {
  beforeEach(() => {
    resetConfig();
  });

  afterEach(() => {
    resetConfig();
  });

  describe('getConfig', () => {
    it('should return default config when no .env file exists', () => {
      const config = getConfig();

      expect(config.OPENAI_API_KEY).toBe('');
      expect(config.OPENAI_BASE_URL).toBe('https://api.openai.com/v1');
      expect(config.LLM_MODEL).toBe('gpt-3.5-turbo');
      expect(config.LLM_TEMPERATURE).toBe(0.7);
      expect(config.LLM_MAX_TOKENS).toBe(2000);
      expect(config.PORT).toBe(3000);
      // Jest sets NODE_ENV to 'test' by default
      expect(['development', 'test']).toContain(config.NODE_ENV);
    });

    it('should return singleton config on multiple calls', () => {
      const config1 = getConfig();
      const config2 = getConfig();

      expect(config1).toBe(config2);
    });

    it('should parse environment variables correctly', () => {
      const testEnv = {
        OPENAI_API_KEY: 'test-key',
        OPENAI_BASE_URL: 'https://custom.api.com/v1',
        LLM_MODEL: 'gpt-4',
        LLM_TEMPERATURE: '0.5',
        LLM_MAX_TOKENS: '4000',
        PORT: '8080',
        NODE_ENV: 'production',
      };

      Object.entries(testEnv).forEach(([key, value]) => {
        process.env[key] = value;
      });

      resetConfig();
      const config = getConfig();

      expect(config.OPENAI_API_KEY).toBe('test-key');
      expect(config.OPENAI_BASE_URL).toBe('https://custom.api.com/v1');
      expect(config.LLM_MODEL).toBe('gpt-4');
      expect(config.LLM_TEMPERATURE).toBe(0.5);
      expect(config.LLM_MAX_TOKENS).toBe(4000);
      expect(config.PORT).toBe(8080);
      expect(config.NODE_ENV).toBe('production');

      // Clean up
      Object.keys(testEnv).forEach((key) => {
        delete process.env[key];
      });
    });
  });

  describe('resetConfig', () => {
    it('should allow config to be reloaded after reset', () => {
      const config1 = getConfig();
      resetConfig();
      const config2 = getConfig();

      expect(config1).not.toBe(config2);
      expect(config2).toBeDefined();
    });
  });
});
