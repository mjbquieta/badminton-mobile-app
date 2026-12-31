import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './lib/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        // Split-Contrast Court Studio — Dark Live Courts Stage
        stage: {
          DEFAULT: '#18181B',
          card: '#232327',
          border: '#35353B',
        },
        // Light Queue & Waiting Pool Workspace
        canvas: {
          DEFAULT: '#FAF9F5',
          panel: '#FFFFFF',
          border: '#E4E4E7',
        },
        // High-contrast ink tokens for light surfaces
        ink: {
          DEFAULT: '#18181B',
          muted: '#52525B',
          subtle: '#71717A',
        },
        // Sport-adaptive accents & authentic court surfaces
        badminton: {
          DEFAULT: '#10B981',
          dark: '#059669',
          court: '#1F7A4C',
        },
        pickleball: {
          DEFAULT: '#EA580C',
          light: '#FB923C',
          court: '#2563A6',
          kitchen: '#C2592B',
        },
      },
      boxShadow: {
        panel: '0 1px 2px rgba(24, 24, 27, 0.05), 0 1px 3px rgba(24, 24, 27, 0.06)',
        stage: '0 8px 24px rgba(0, 0, 0, 0.28)',
      },
    },
  },
  plugins: [],
};

export default config;
