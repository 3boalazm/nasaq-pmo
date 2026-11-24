import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        // Brand — deep navy + gold (Saudi enterprise palette)
        brand: {
          50:  '#eef3ff',
          100: '#d9e4ff',
          200: '#baccff',
          300: '#8aacff',
          400: '#5580ff',
          500: '#2d5aff',
          600: '#1a3bcc',
          700: '#0f2499',
          800: '#0a1766',
          900: '#060e44',
          950: '#030924',
        },
        navy: {
          DEFAULT: '#0f1f3d',
          light: '#162847',
          dark:  '#080f1e',
        },
        gold: {
          DEFAULT: '#c9983a',
          light:  '#e8b84c',
          dark:   '#a07828',
          muted:  '#f0d890',
        },
        // Status colors
        status: {
          planned:   '#6b7280',
          active:    '#059669',
          on_hold:   '#d97706',
          delayed:   '#dc2626',
          completed: '#2563eb',
          cancelled: '#374151',
        },
        // Risk levels
        risk: {
          critical: '#dc2626',
          high:     '#ea580c',
          medium:   '#d97706',
          low:      '#65a30d',
          minimal:  '#16a34a',
        },
        // BCG colors
        bcg: {
          star:          '#f59e0b',
          question_mark: '#8b5cf6',
          cash_cow:      '#10b981',
          dog:           '#6b7280',
        },
      },
      fontFamily: {
        arabic: ['"Noto Kufi Arabic"', 'Tahoma', 'Arial', 'sans-serif'],
        display: ['"Plus Jakarta Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      screens: {
        xs: '480px',
      },
      borderRadius: {
        card: '12px',
        modal: '16px',
      },
      boxShadow: {
        card:  '0 1px 3px 0 rgba(0,0,0,.08), 0 1px 2px -1px rgba(0,0,0,.04)',
        panel: '0 4px 24px -4px rgba(15,31,61,.18)',
        gold:  '0 0 0 2px rgba(201,152,58,.35)',
      },
      animation: {
        'fade-in':    'fadeIn .25s ease-out',
        'slide-up':   'slideUp .3s cubic-bezier(.16,1,.3,1)',
        'slide-left': 'slideLeft .25s ease-out',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn:    { from: { opacity: '0' },               to: { opacity: '1' } },
        slideUp:   { from: { opacity: '0', transform: 'translateY(12px)' }, to: { opacity: '1', transform: 'none' } },
        slideLeft: { from: { opacity: '0', transform: 'translateX(-12px)' }, to: { opacity: '1', transform: 'none' } },
        pulseSoft: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.5' } },
      },
    },
  },
  plugins: [],
};

export default config;
