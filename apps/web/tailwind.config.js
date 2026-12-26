/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        zamedu: {
          navy: '#173B65',
          'navy-dark': '#102B4A',
          blue: '#2563EB',
          teal: '#0D9488',
          bg: '#F8FAFC',
          surface: '#FFFFFF',
          ink: '#172033',
          muted: '#64748B',
        },
      },
    },
  },
  plugins: [],
};
