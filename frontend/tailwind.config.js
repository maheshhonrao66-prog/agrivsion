/** @type {import('tailwindcss').Config} */
//
// AgriVision design tokens.
//
// The app's components were written against Tailwind's `emerald` (brand) and
// `slate` (neutral) scales. Rather than rewriting ~2,500 class names, those two
// scales are redefined here: `emerald` becomes a deep forest green and `slate`
// becomes a sage-tinted neutral. `forest` and `sage` are exposed under their
// own names for new code.
const forest = {
  50: '#f1f7f3',
  100: '#dcede2',
  200: '#bbdbc7',
  300: '#8ec1a3',
  400: '#5ea17c',
  500: '#3d8560',
  600: '#2b6b4b',
  700: '#22563d',
  800: '#1d4532',
  900: '#183a2b',
  950: '#0c2118',
};

const neutral = {
  50: '#f6f8f6',
  100: '#eef2ef',
  200: '#dfe6e1',
  300: '#c5d0c8',
  400: '#94a399',
  500: '#687a6e',
  600: '#4f5f55',
  700: '#3c4a41',
  800: '#27322b',
  900: '#18201b',
  950: '#0d130f',
};

const sage = {
  50: '#f4f7f2',
  100: '#e6ede1',
  200: '#cedbc4',
  300: '#afc39f',
  400: '#8fa97c',
  500: '#728e5f',
  600: '#59714a',
  700: '#47593c',
  800: '#3a4833',
  900: '#313e2b',
  950: '#192116',
};

export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        emerald: forest,
        slate: neutral,
        forest,
        sage,
        cream: '#fbfaf6',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        display: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgb(24 58 43 / 0.04)',
        xs: '0 1px 2px 0 rgb(24 58 43 / 0.06)',
        sm: '0 1px 3px 0 rgb(24 58 43 / 0.07), 0 1px 2px -1px rgb(24 58 43 / 0.05)',
        card: '0 1px 2px rgb(24 58 43 / 0.05), 0 4px 16px -4px rgb(24 58 43 / 0.08)',
        lift: '0 2px 4px rgb(24 58 43 / 0.06), 0 12px 32px -8px rgb(24 58 43 / 0.16)',
        glow: '0 0 0 4px rgb(61 133 96 / 0.18)',
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          // End on `none` so a finished animation leaves no transform behind
          // (a transform would trap position:fixed modals inside the page).
          to: { opacity: '1', transform: 'none' },
        },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'slide-in-left': {
          from: { transform: 'translateX(-100%)' },
          to: { transform: 'translateX(0)' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
        'bounce-dot': {
          '0%, 80%, 100%': { transform: 'scale(0.6)', opacity: '0.4' },
          '40%': { transform: 'scale(1)', opacity: '1' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.35s cubic-bezier(0.22, 1, 0.36, 1) both',
        'fade-in': 'fade-in 0.25s ease-out both',
        'slide-in-left': 'slide-in-left 0.28s cubic-bezier(0.22, 1, 0.36, 1) both',
        shimmer: 'shimmer 1.4s linear infinite',
        'bounce-dot': 'bounce-dot 1.2s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
