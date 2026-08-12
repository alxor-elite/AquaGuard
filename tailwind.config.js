/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: {
        // Heavy grotesk for display, Inter for body, mono for every number.
        display: ['Space Grotesk', 'Archivo', 'Inter', 'system-ui', 'sans-serif'],
        sans: ['Inter', 'Segoe UI', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'ui-monospace', 'monospace'],
      },
      colors: {
        // ---- Combo 04: Milano Red + Lemon Chiffon ----
        milano: {
          DEFAULT: '#A90E02',
          50: '#FDECEA',
          100: '#F9C9C4',
          200: '#F09A90',
          300: '#E1655A',
          400: '#CB3628',
          500: '#A90E02',
          600: '#8C0B01',
          700: '#6E0901',
          800: '#4F0601',
          900: '#310400',
        },
        chiffon: {
          DEFAULT: '#FFFBD4',
          50: '#FFFEF2',
          100: '#FFFBD4',
          200: '#F7F1BC',
          300: '#EBE3A4',
          400: '#D9D08C',
        },
        ink: '#000000',
        // Flat status colours — no gradients, always paired with a label.
        normal: '#0B8A3D',
        warning: '#E8A200',
        critical: '#A90E02',
      },
      borderWidth: {
        3: '3px',
        5: '5px',
      },
      boxShadow: {
        // Neobrutalist hard shadows — zero blur, pure offset.
        nb: '4px 4px 0 0 #000',
        'nb-sm': '2px 2px 0 0 #000',
        'nb-lg': '7px 7px 0 0 #000',
        'nb-xl': '10px 10px 0 0 #000',
        'nb-inv': '4px 4px 0 0 #FFFBD4',
        'nb-inv-lg': '7px 7px 0 0 #FFFBD4',
      },
      zIndex: { 1: '1', 2: '2' },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'slide-in': {
          '0%': { opacity: '0', transform: 'translateX(-14px)' },
          '100%': { opacity: '1', transform: 'translateX(0)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(.85)', opacity: '.7' },
          '70%': { transform: 'scale(1.6)', opacity: '0' },
          '100%': { transform: 'scale(1.6)', opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
        'thinking-dot': {
          '0%, 80%, 100%': { transform: 'scale(.5)', opacity: '.4' },
          '40%': { transform: 'scale(1)', opacity: '1' },
        },
        // Chunky "stamp" entrance used by headline tiles.
        stamp: {
          '0%': { transform: 'scale(.94) rotate(-1.5deg)', opacity: '0' },
          '60%': { transform: 'scale(1.02) rotate(.5deg)', opacity: '1' },
          '100%': { transform: 'scale(1) rotate(0)', opacity: '1' },
        },
        nudge: {
          '0%, 100%': { transform: 'translate(0,0)' },
          '50%': { transform: 'translate(-2px,-2px)' },
        },
        'star-movement-bottom': {
          '0%': { transform: 'translate(0%, 0%)', opacity: '1' },
          '100%': { transform: 'translate(-100%, 0%)', opacity: '0' },
        },
        'star-movement-top': {
          '0%': { transform: 'translate(0%, 0%)', opacity: '1' },
          '100%': { transform: 'translate(100%, 0%)', opacity: '0' },
        },
      },
      animation: {
        'fade-up': 'fade-up .34s cubic-bezier(.22,1,.36,1) both',
        'slide-in': 'slide-in .28s ease-out both',
        'pulse-ring': 'pulse-ring 1.8s cubic-bezier(0,0,.2,1) infinite',
        shimmer: 'shimmer 1.6s linear infinite',
        stamp: 'stamp .4s cubic-bezier(.22,1.4,.36,1) both',
        nudge: 'nudge 1.4s ease-in-out infinite',
        'star-movement-bottom': 'star-movement-bottom linear infinite alternate',
        'star-movement-top': 'star-movement-top linear infinite alternate',
      },
    },
  },
  plugins: [],
}
