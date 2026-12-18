/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        gold: {
          50: '#fdf9eb',
          100: '#faf0c7',
          200: '#f5df8a',
          300: '#efc84d',
          400: '#e8b326',
          500: '#d49a14',
          600: '#b3760e',
          700: '#8f550f',
          800: '#774314',
          900: '#663816',
        },
        surface: {
          950: '#0a0b0e',
          900: '#111318',
          850: '#161920',
          800: '#1c2029',
          700: '#262b36',
          600: '#343b4a',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'Segoe UI', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
