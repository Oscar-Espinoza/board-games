// Errors only, for mistakes that shipped here. tsc and svelte-check own types; `as any` is blocked by the guardrails hook.
// .svelte files are parsed without type info (they sit outside any tsconfig project), so type-aware rules cover .ts only.
import ts from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';

export default ts.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/build/**',
      '**/dist/**',
      '**/.svelte-kit/**',
      'packages/shared/src/paraglide/**',
      'docs/**',
      'scripts/**',
      '**/vite.config.ts',
    ],
  },
  ...svelte.configs['flat/base'],
  {
    files: ['**/*.ts'],
    languageOptions: {
      parser: ts.parser,
      parserOptions: { projectService: true },
    },
    plugins: { '@typescript-eslint': ts.plugin },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['**/*.svelte'],
    languageOptions: { parserOptions: { parser: ts.parser } },
    rules: {
      'svelte/infinite-reactive-loop': 'error',
      'svelte/no-dom-manipulating': 'error',
      'svelte/no-reactive-reassign': 'error',
    },
  },
);
