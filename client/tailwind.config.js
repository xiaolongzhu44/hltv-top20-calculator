/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#070b14',
          900: '#0b1120',
          850: '#0f1729',
          800: '#111827',
          750: '#151e2e',
          700: '#1b263b',
          600: '#243248',
        },
        hltv: {
          blue: '#2d7ff9',
          sky: '#38bdf8',
          gold: '#f59e0b',
          silver: '#cbd5e1',
          bronze: '#d97706',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'system-ui',
          '-apple-system',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        'glow-sky': '0 0 24px -4px rgba(56, 189, 248, 0.28)',
        'glow-gold': '0 0 24px -4px rgba(245, 158, 11, 0.28)',
        'panel': '0 10px 30px -10px rgba(2, 6, 23, 0.65)',
      },
    },
  },
  plugins: [],
};
