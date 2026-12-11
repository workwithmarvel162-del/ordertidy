/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#FAF7F2',
        surface: '#FFFFFF',
        subtle: '#F3EDE2',
        brand: {
          DEFAULT: '#1B4332',
          hover: '#2D6A4F',
          light: '#E6F0EC',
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
    },
  },
  plugins: [],
};
