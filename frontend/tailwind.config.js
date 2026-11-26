/**
 * Tailwind maps ONLY to the semantic CSS-variable tokens in src/styles/tokens.css (S1, S6).
 * The default palette is replaced, so a stray `bg-blue-500` cannot compile into the app.
 */
const token = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      canvas: token('canvas'),
      surface: token('surface'),
      'surface-strong': token('surface-strong'),
      content: token('content'),
      'content-muted': token('content-muted'),
      'content-inverse': token('content-inverse'),
      border: token('border'),
      accent: token('accent'),
      'accent-strong': token('accent-strong'),
      'accent-soft': token('accent-soft'),
      danger: token('danger'),
      'danger-soft': token('danger-soft'),
      focus: token('focus'),
      duck: token('duck'),
      'duck-light': token('duck-light'),
      peach: token('peach'),
      risk: Object.fromEntries(
        ['low', 'moderate', 'high', 'severe', 'no-travel', 'unknown'].flatMap((k) => [
          [k, token(`risk-${k}`)],
          [`${k}-soft`, token(`risk-${k}-soft`)],
          [`${k}-ink`, token(`risk-${k}-ink`)],
        ]),
      ),
    },
    borderRadius: { none: '0', sm: 'var(--radius-sm)', DEFAULT: 'var(--radius)', full: '9999px' },
    fontFamily: { sans: 'var(--font-sans)', mono: 'var(--font-mono)' },
    extend: {
      boxShadow: {
        glass: 'var(--shadow-glass)', raised: 'var(--shadow-raised)', 'raised-soft': 'var(--shadow-raised-soft)',
        panel: 'var(--shadow-panel)',
      },
      backdropBlur: { glass: 'var(--blur-glass)' },
    },
  },
  plugins: [],
};
