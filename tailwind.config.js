/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      borderRadius: { sm: '6px', DEFAULT: '10px', md: '12px', lg: '14px', xl: '18px', '2xl': '20px' },
      colors: { bg: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel2)', line: 'var(--line)', ink: 'var(--ink)', mute: 'var(--mute)', gold: 'var(--gold)', curtain: 'var(--curtain)', imax: 'var(--imax)', ember: 'var(--ember)', cream: 'var(--cream)', good: 'var(--up)', bad: 'var(--down)' },
      fontFamily: {
        display: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        serif: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        deco: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: { pop: { from: { opacity: '0', transform: 'scale(.96) translateY(-4px)', filter: 'blur(4px)' }, to: { opacity: '1', transform: 'none', filter: 'none' } }, rise: { from: { opacity: '0', transform: 'translateY(6px)', filter: 'blur(3px)' }, to: { opacity: '1', transform: 'none', filter: 'none' } } },
      animation: { pop: 'pop 180ms cubic-bezier(.23, 1, .32, 1) both', rise: 'rise 240ms cubic-bezier(.23, 1, .32, 1) both' },
    },
  },
  plugins: [],
};
