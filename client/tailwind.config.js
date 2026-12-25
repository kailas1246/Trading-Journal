/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        profit: '#10b981',
        loss: '#f43f5e',
        warning: '#f59e0b',
      },
    },
  },
  plugins: [],
};
