/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        agri: {
          50: '#f0fdf4',
          100: '#dcfce7',
          200: '#bbf7d0',
          300: '#86efac',
          400: '#4ade80',
          500: '#22c55e',
          600: '#16a34a',
          700: '#15803d',
          800: '#166534',
          900: '#14532d',
          950: '#052e16',
        },
        earth: {
          50: '#faf7f2',
          100: '#f4ede2',
          200: '#e7d9c3',
          300: '#d7c09e',
          400: '#c5a278',
          500: '#b68b5a',
          600: '#a37449',
          700: '#845a3a',
          800: '#6d4a33',
          900: '#5a3d2c',
        }
      }
    },
  },
  plugins: [],
}
