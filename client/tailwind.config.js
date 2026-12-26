/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        display: ['"Fredoka"', '"Nunito"', 'system-ui', 'sans-serif'],
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        paper: '0 10px 25px -5px rgba(15, 23, 42, 0.25), 0 4px 10px -4px rgba(15, 23, 42, 0.2)',
        card: '0 8px 20px -4px rgba(15, 23, 42, 0.35), inset 0 1px 0 rgba(255,255,255,0.4)',
      },
    },
  },
  plugins: [],
};
