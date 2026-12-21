import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'out', '.next', 'node_modules', 'next-env.d.ts'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: { ecmaVersion: 2020, globals: globals.browser },
    plugins: { 'react-hooks': reactHooks, 'react-refresh': reactRefresh },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
      'react-hooks/set-state-in-effect': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  { files: ['src/context/**/*.tsx'], rules: { 'react-refresh/only-export-components': 'off' } },
  // Next.js route files are framework entry points: a layout must export
  // `metadata` and `viewport`, and a dynamic page must export
  // `generateStaticParams` next to its component. The fast-refresh rule cannot
  // apply there, and moving those exports out would break the build.
  { files: ['app/**/layout.tsx', 'app/**/page.tsx'], rules: { 'react-refresh/only-export-components': 'off' } },
)
