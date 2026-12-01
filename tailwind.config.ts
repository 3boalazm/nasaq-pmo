import type { Config } from 'tailwindcss';
import path from 'path';

// UI v2 tokens live as RGB triplets in styles/globals.css (light + dark).
const c = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

const config: Config = {
  // absolute, so it works whichever folder `next` is started from
  content: ['app', 'components', 'lib'].map(d => path.join(__dirname, d, '**/*.{ts,tsx}').split(path.sep).join('/')),
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg:        c('bg'),
        surface:   { DEFAULT: c('surface'), 2: c('surface-2'), 3: c('surface-3') },
        line:      { DEFAULT: c('line'), strong: c('line-strong') },
        ink:       { DEFAULT: c('ink'), 2: c('ink-2'), 3: c('ink-3'), inverse: c('ink-inverse') },
        brand:     { DEFAULT: c('brand'), strong: c('brand-strong'), mid: c('brand-mid'), soft: c('brand-soft') },
        accent:    { DEFAULT: c('accent'), ink: c('accent-ink') },
        night:     { DEFAULT: c('night'), 2: c('night-2') },
        ok:        c('ok'),
        warn:      c('warn'),
        bad:       c('bad'),
        info:      c('info'),
        violet:    c('violet'),
      },
      fontFamily: {
        ui:  ['var(--font-ui)'],
        num: ['var(--font-num)'],
      },
      borderRadius: {
        card:  'var(--radius-card)',
        inner: 'var(--radius-inner)',
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        lift: 'var(--shadow-lift)',
        pop:  'var(--shadow-pop)',
      },
      screens: { xs: '480px' },
      opacity: { 3: '.03', 6: '.06', 8: '.08', 12: '.12', 14: '.14', 16: '.16', 18: '.18', 22: '.22', 35: '.35', 45: '.45', 55: '.55', 65: '.65', 85: '.85' },
    },
  },
  plugins: [],
};

export default config;
