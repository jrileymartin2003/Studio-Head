/** @type {import('tailwindcss').Config} */
const tok = (v) => `color-mix(in srgb, var(--${v}) calc(<alpha-value> * 100%), transparent)`;
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      // Film frames and prints are square. Only pills (buttons, avatars) stay round, via rounded-full.
      borderRadius: { sm: '0', DEFAULT: '0', md: '0', lg: '0', xl: '0', '2xl': '0', '3xl': '0' },
      colors: { bg: tok('bg'), panel: tok('panel'), panel2: tok('panel2'), line: tok('line'), ink: tok('ink'), mute: tok('mute'), gold: tok('gold'), curtain: tok('curtain'), imax: tok('imax'), ember: tok('ember'), cream: tok('cream'), good: tok('up'), bad: tok('down') },
      fontFamily: {
        display: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        deco: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        sans: ['"Schibsted Grotesk Variable"', 'system-ui', 'sans-serif'],
        cond: ['"Barlow Condensed"', '"Arial Narrow"', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
        marker: ['"Permanent Marker"', 'cursive'],
      },
      keyframes: { pop: { from: { opacity: '0', transform: 'translateY(-6px)' }, to: { opacity: '1', transform: 'none' } }, rise: { from: { opacity: '0', transform: 'translateY(16px)' }, to: { opacity: '1', transform: 'none' } } },
      animation: { pop: 'pop 220ms cubic-bezier(.16, 1, .3, 1) both', rise: 'rise 420ms cubic-bezier(.16, 1, .3, 1) both' },
    },
  },
  plugins: [],
};
