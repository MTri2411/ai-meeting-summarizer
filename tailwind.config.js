/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Be Vietnam Pro', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        // Mau chu dao: hong magenta #e90868
        primary: {
          50: '#fdf0f6',
          100: '#fcdcea',
          200: '#f9bdd6',
          300: '#f48cb6',
          400: '#ef5790',
          500: '#e90868',
          600: '#d2065c',
          700: '#af0a4f',
          800: '#910c45',
          900: '#7a0f3d',
        },
        // Mau phu: xanh la #39ca7d
        accent: {
          50: '#eafaf2',
          100: '#cdf2dd',
          200: '#9fe6c0',
          300: '#69d49f',
          400: '#39ca7d',
          500: '#1faf65',
          600: '#138c51',
          700: '#127043',
          800: '#135938',
          900: '#114a30',
        },
      },
      boxShadow: {
        glow: '0 8px 30px -8px rgba(233,8,104,0.45)',
        'glow-lg': '0 16px 50px -12px rgba(233,8,104,0.55)',
        'glow-accent': '0 8px 30px -8px rgba(57,202,125,0.45)',
        soft: '0 10px 30px -12px rgba(15,23,42,0.18)',
      },
      backgroundImage: {
        'grid-faint':
          'linear-gradient(to right, rgba(15,23,42,0.035) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.035) 1px, transparent 1px)',
      },
      keyframes: {
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-glow': {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-8px)' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.8s infinite',
        'pulse-glow': 'pulse-glow 2.4s ease-in-out infinite',
        float: 'float 6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};
