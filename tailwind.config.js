/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: { DEFAULT: '#080B09', 2: '#0D120F', side: '#090D0B' },
        card: { DEFAULT: '#111914', up: '#151F18' },
        em: { DEFAULT: '#00D084', 2: '#00A86B', mute: '#174C36' },
        ink: { DEFAULT: '#F4F7F5', 2: '#929F97' },
        line: '#25352C',
        warn: '#F5B942',
        err: '#F06464',
        info: '#60A5FA',
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 0 rgba(255,255,255,0.02) inset, 0 8px 24px -12px rgba(0,0,0,0.6)',
        pop: '0 20px 50px -12px rgba(0,0,0,0.75)',
      },
      borderRadius: { xl: '12px', '2xl': '16px' },
      keyframes: {
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        fadein: { '0%': { opacity: '0', transform: 'translateY(4px)' }, '100%': { opacity: '1', transform: 'none' } },
        pulsedot: { '0%,100%': { opacity: '1' }, '50%': { opacity: '.35' } },
      },
      animation: { shimmer: 'shimmer 1.4s linear infinite', fadein: 'fadein .25s ease-out', pulsedot: 'pulsedot 1.8s ease-in-out infinite' },
    },
  },
  plugins: [],
};
