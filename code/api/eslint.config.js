import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['worker-configuration.d.ts', '.wrangler/', 'eslint.config.js', 'vitest.config.ts'] },
  js.configs.recommended,
  // Rules that read types: promises nobody awaits, `any` leaking through, conditions that are
  // always true, and the consistent forms of common expressions
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      // Crashes on TypeScript 6 syntax trees in typescript-eslint 8.76
      '@typescript-eslint/unified-signatures': 'off',
      '@typescript-eslint/switch-exhaustiveness-check': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      // a domain reaches another only through its index.ts
      'no-restricted-imports': ['error', {
        patterns: [{ group: ['../*/*'], message: 'Import the other domain from its folder, which resolves to index.ts.' }],
      }],
    },
  },
);
