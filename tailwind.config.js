/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      borderRadius: { sm: '8px', DEFAULT: '12px', md: '14px', lg: '20px', xl: '28px', '2xl': '32px' },
      colors: { bg: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel2)', line: 'var(--line)', ink: 'var(--ink)', mute: 'var(--mute)', gold: 'var(--gold)', curtain: 'var(--curtain)', imax: 'var(--imax)', ember: 'var(--ember)', cream: 'var(--cream)', good: 'var(--up)', bad: 'var(--down)' },
      fontFamily: {
        display: ['"Big Shoulders Display"', 'Impact', '"Arial Narrow"', 'sans-serif'],
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        deco: ['"Josefin Sans"', 'system-ui', 'sans-serif'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      keyframes: { rise: { from: { opacity: '0', transform: 'translateY(6px)' }, to: { opacity: '1', transform: 'none' } } },
      animation: { rise: 'rise 200ms ease-out both' },
    },
  },
  plugins: [],
};
