import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: ['var(--font-space-grotesk)', 'system-ui', 'sans-serif'],
        mono: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      colors: {
        cape: {
          bg: '#06080D',
          surface: '#0D121C',
          border: 'rgba(148, 163, 184, 0.14)',
          cyan: '#22D3EE',
          blue: '#3B82F6',
          indigo: '#6366F1',
          emerald: '#10B981',
        },
      },
      backgroundImage: {
        'cape-radial':
          'radial-gradient(ellipse 80% 50% at 50% -20%, rgba(56, 189, 248, 0.18), transparent)',
      },
    },
  },
  plugins: [],
};

export default config;
