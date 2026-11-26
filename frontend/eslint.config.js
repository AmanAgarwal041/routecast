import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'src/shared/api/schema.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    plugins: { 'react-hooks': reactHooks },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // S2: no inline styles in components (map layer paint is data, not styling).
      'no-restricted-syntax': ['error', {
        selector: 'JSXAttribute[name.name="style"]',
        message: 'Use design tokens via Tailwind classes, not inline styles (S2).',
      }],
    },
  },
  {
    // Magic UI components animate with motion values (pointer position, size), which can only be
    // passed through `style`; colours there still come from the CSS-variable tokens.
    files: ['src/components/ui/magic/**'],
    rules: { 'no-restricted-syntax': 'off' },
  },
);
