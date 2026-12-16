import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

export default defineConfig(
  { ignores: ['worker-configuration.d.ts', '.wrangler/'] },
  js.configs.recommended,
  tseslint.configs.recommended,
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
