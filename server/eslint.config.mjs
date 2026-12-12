import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: './tsconfig.json',
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
  {
    files: ['src/**/*.model.ts'],
    rules: {
      // Mongoose 8 declares SchemaTypeOptions as a class, triggering false positives for schema field definitions
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
    },
  },
  {
    ignores: ['dist/**', 'vitest.config.ts', 'eslint.config.mjs'],
  }
);
