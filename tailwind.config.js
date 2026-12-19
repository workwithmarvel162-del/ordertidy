/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF7F2',
        surface: '#FFFFFF',
        subtle: '#F3EDE2',
        ink: {
          DEFAULT: '#1C1917',
          soft: '#44403C',
          muted: '#78716C',
        },
        brand: {
          DEFAULT: '#1B4332',
          hover: '#2D6A4F',
          light: '#E6F0EC',
          deep: '#081C15',
        },
        warn: {
          bg: '#FEF3C7',
          accent: '#F4D35E',
          text: '#78350F',
        },
        danger: {
          bg: '#FEE2E2',
          text: '#991B1B',
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        card: '0 1px 2px rgba(28, 25, 23, 0.04), 0 10px 30px -18px rgba(28, 25, 23, 0.18)',
        lift: '0 2px 4px rgba(28, 25, 23, 0.05), 0 20px 40px -20px rgba(27, 67, 50, 0.35)',
        bar: '0 -1px 0 rgba(28, 25, 23, 0.06), 0 -12px 32px -16px rgba(28, 25, 23, 0.18)',
      },
      keyframes: {
        // Opacity only: a lingering transform on an ancestor would turn
        // position: fixed descendants into absolute ones (breaks sticky bars
        // and modals, especially on iOS Safari).
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(12px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.3s ease-out both',
        'slide-up': 'slide-up 0.25s ease-out both',
        'scale-in': 'scale-in 0.2s ease-out both',
      },
    },
  },
  plugins: [],
};
