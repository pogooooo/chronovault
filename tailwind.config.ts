import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        void:       '#091413',
        panel:      '#285A48',
        accent:     '#408A71',
        light:      '#B0E4CC',
        // aliases for component compatibility
        'neon-cyan':   '#408A71',
        'neon-gold':   '#B0E4CC',
        'neon-red':    '#ff4d6d',
        'neon-purple': '#408A71',
        'deep-space':  '#285A48',
      },
      fontFamily: {
        display: ['Orbitron', 'sans-serif'],
        sans:    ['Noto Sans KR', 'sans-serif'],
        mono:    ['JetBrains Mono', 'monospace'],
      },
      animation: {
        'glow-pulse':     'glowPulse 2.5s ease-in-out infinite',
        'countdown-tick': 'countdownTick 1s ease-in-out infinite',
        'shake':          'shake 0.5s ease-in-out',
        'border-pulse':   'borderPulse 2.5s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
