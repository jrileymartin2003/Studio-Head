/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: { bg: 'var(--bg)', panel: 'var(--panel)', panel2: 'var(--panel2)', line: 'var(--line)', ink: 'var(--ink)', mute: 'var(--mute)', gold: 'var(--gold)', curtain: 'var(--curtain)', good: 'var(--up)', bad: 'var(--down)' },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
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
