export default [{ ignores: ['vendor/**', 'node_modules/**', 'dist/**'] },
  { files: ['**/*.js', '**/*.mjs'], languageOptions: { ecmaVersion: 2023, sourceType: 'module',
    globals: { window: 'readonly', document: 'readonly', self: 'readonly', Worker: 'readonly', performance: 'readonly', URL: 'readonly' } } }];
