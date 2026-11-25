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
      surface: token('surface'),
      'surface-strong': token('surface-strong'),
      content: token('content'),
      'content-muted': token('content-muted'),
      'content-inverse': token('content-inverse'),
      border: token('border'),
      accent: token('accent'),
      'accent-strong': token('accent-strong'),
      danger: token('danger'),
      focus: token('focus'),
      risk: {
        low: token('risk-low'),
        moderate: token('risk-moderate'),
        high: token('risk-high'),
        severe: token('risk-severe'),
        'no-travel': token('risk-no-travel'),
        unknown: token('risk-unknown'),
      },
    },
    borderRadius: { none: '0', sm: 'var(--radius-sm)', DEFAULT: 'var(--radius)', full: '9999px' },
    fontFamily: { sans: 'var(--font-sans)', mono: 'var(--font-mono)' },
    extend: {
      boxShadow: { glass: 'var(--shadow-glass)' },
      backdropBlur: { glass: 'var(--blur-glass)' },
    },
  },
  plugins: [],
};
