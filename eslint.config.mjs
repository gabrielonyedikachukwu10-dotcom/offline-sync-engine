import tseslint from 'typescript-eslint';

const useInjectedClock = 'Read time through the injected Clock.';
const useInjectedIds = 'Generate IDs through the injected IdGenerator.';

export default tseslint.config(
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // AGENTS.md section 5: time and randomness are only touched inside utils/.
    files: ['src/**/*.ts'],
    ignores: ['src/utils/**'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Date', property: 'now', message: useInjectedClock },
        { object: 'Math', property: 'random', message: useInjectedIds },
        { object: 'crypto', property: 'randomUUID', message: useInjectedIds },
        {
          object: 'crypto',
          property: 'getRandomValues',
          message: useInjectedIds,
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date']",
          message: useInjectedClock,
        },
      ],
    },
  },
  {
    ignores: ['dist/**', 'coverage/**', 'node_modules/**', 'eslint.config.mjs'],
  }
);
