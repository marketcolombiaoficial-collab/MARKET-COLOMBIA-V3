/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          blue: '#123B5D',
          blueDark: '#0C2942',
          gold: '#F2C14E',
          coral: '#D94F4F',
        },
      },
    },
  },
  plugins: [],
};
