/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef6ff',
          100: '#d9ebff',
          200: '#bcddff',
          300: '#8ec7ff',
          400: '#59a6ff',
          500: '#2d81f7',
          600: '#1b62ec',
          700: '#164dd8',
          800: '#1840af',
          900: '#1a398a'
        }
      }
    }
  },
  plugins: []
};
