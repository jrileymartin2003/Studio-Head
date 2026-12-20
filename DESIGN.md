# Studio Head: design tokens

## Current direction (Dec 2026): late-night screening, floating glass islands
Token *names* are unchanged from the first design so every screen picks it up.
- **Colour:** warm near-black `--bg #0b0a0c`, smoked panels `#161518` / `#1e1d21`, line `#2b292e`, ivory ink `#f2ede6`, mute `#a49e96`.
  `--gold` is a muted tungsten `#d9ab70` (primary action, your team, points); `--imax` a cool moonlight `#a9b8c9`; `--ember` soft amber `#e3b08a`; up/down `#8fcaa3` / `#e3887a`. No neon, no glows.
- **Type:** Archivo Variable for everything. Titles (`.hd`) at normal width, weight 600, tight tracking (-0.035em). IBM Plex Mono for numbers.
- **Islands:** navigation floats. Desktop: three smoked-glass pills (logo, sections, account), `.island`; dropdowns are glass cards (`.island-card`) that pop in. Phone: a floating top pill and a floating bottom tab island. Active item: an ivory-tinted pill (`.nav-on`).
- **Cards:** `.card` is smoked glass (blur 16px, hairline white border, radius 22px, layered shadow).
- **Screens (`.screen`):** a dark room lit by one warm lamp to the right, a cool spill opposite, vignette and fine grain; the lamp drifts very slowly.
- **Greenlight Room:** the pick panel is two floating glass cards: "on the clock" with the timer, and the draft order as a strip of poster tiles.
- **Posters:** shown wherever a film appears (draft grid, draft order strip, full draft board, slate, season race, claim list, studio report best/worst, home hero via `/api/games/poster`). Guessing games stay poster-free on purpose. Generated fallback art is desaturated to fit the palette.
- **Light surfaces:** `.ticket` (matchup) and `.band-cream` are ivory programme cards under a warm lamp.
- **Home:** no footer card; the TMDB attribution stays as a plain line.
- **Motion:** custom ease-out `cubic-bezier(.23,1,.32,1)`; buttons scale to .97 on press; card lift only on real hover devices; dropdowns pop with a short blur; hero posters drift. All off under reduced motion.

---

## Previous direction (kept for reference)

Direction: a classic movie studio. Red velvet and marquee gold for the chrome, a cream paper ticket stub for the matchup, awning stripes on headers. You are the studio head; the screens are your screens. Posters carry their own color.

## Navigation
- **One sidebar, no home page.** Two labelled groups: The Studio (Box office, Greenlight room, My slate) and Cinema club (Diary, Watchlist, Top 10, Discover, Year in film, Compare). The URL hash (`#hub`, `#draft`, `#slate`, `#diary`, ...) keeps your place.
- **Phone:** bottom bar shows the current side's main tabs plus Menu, which opens a sheet listing every section.
- **Desktop (1024px and up): fixed left sidebar, 232px.** Awning stripe on top, "Studio Head / Est. 2026" wordmark, a nameplate (studio head / team / league), season progress, three destinations (Box office, Greenlight room, My slate), demo controls at the bottom.

## Color
| Token | Value | Use |
|---|---|---|
| `bg` | `#170A0D` | page canvas (backstage dark) |
| `panel` | `#2B1217` | velvet cards, sidebar |
| `panel2` | `#371A20` | inputs, hover rows |
| `line` | `#4D2B32` | borders and dividers |
| `ink` | `#F6EBD6` | primary text (warm cream) |
| `mute` | `#C2A78F` | secondary text, labels |
| `gold` | `#F2B134` | marquee bulbs, ranks, points, primary action |
| `on-gold` | `#2A1503` | text on gold buttons |
| `curtain` | `#A31D2D` | awning stripes, accents |
| `up` / `down` | `#4ADE80` / `#FF7A6B` | gains/wins vs losses/IR (only ever good or bad) |

**Ticket scope (`.ticket`)** swaps tokens to paper: panel `#F3E7CE`, panel2 `#EADCBC`, line `#CDB88F`, ink `#2A1810`, mute `#7B6650`, gold `#8F5300`, up `#15803D`, down `#B42318`. Used for the weekly matchup only.

## Typography
| Role | Family | Fallback |
|---|---|---|
| Display (titles, headers) | Instrument Serif 400 (+ italic accents) | Georgia, serif |
| Deco / labels | Instrument Sans | system-ui |
| UI | Instrument Sans | system-ui, sans-serif |
| Numbers (grosses, points, timers) | IBM Plex Mono, tabular figures | ui-monospace |

Fonts load from Google Fonts, so the first load needs internet; fallbacks apply offline.

## Studio motifs
- **Awning** (`.awning-top`): red and cream stripe along the top edge of the sidebar, ticket and standings card.
- **Marquee** (`.marquee`): rows of gold bulbs above and below the draft ticker; they twinkle (2.4s, disabled under reduced motion).
- **Ticket stub** (`.ticket` + `.perf`): cream card, dashed perforation with notch circles, "Admit one · № 0004" header.
- **Screens, not slots.** Active slots are "Screen 1" to "Screen N", one per genre plus Flex (set by the commissioner). Bench is "Backlot 1"... Genre chips: gold action, orange comedy, teal drama, purple horror/thriller, blue sci-fi/fantasy.
- **Concession-stand motif.** Reserved for the "Casting needs" and standings flavor copy; no concession numbers affect scoring.
- **"Theatre numbers" means screen numbers and ticket numbers only.** No real theater counts or concession revenue are shown, because none are in the data.

## Spacing and shape
4px base. Cards pad 16 (12 on phone), radius 8; buttons and inputs 6; chips and poster corners 4. Side gutter 16 minimum.

## Posters
Always 2:3 (`aspect-ratio`, `object-fit: cover`). Real TMDB poster when present, otherwise generated typographic art with a title-derived hue. Sizes: 32 dense rows, 56 to 72 cards, 120 draft grid, 200 detail sheet.

## Motion
150ms ease-out for hover and focus; new picks rise in over 200ms; pick timer bar turns `down` under 10s. Everything respects `prefers-reduced-motion`.

## Where this spec bends to the game rules
- Snake draft with eight picks per studio, so no budgets; "Casting needs" tracks required categories.
- Gold on a movie means projected opening weekend.
- Promotion and relegation zones are styling only.
- Critics % and audience % are used instead of any named review site.
- Box office is labeled simulated until a licensed feed is connected.

## IMAX restyle (editorial theatre)
- Type: Instrument Serif for headlines (sentence case, italic accent words), Instrument Sans for text and labels, IBM Plex Mono for numbers. Fonts are bundled via @fontsource (no Google Fonts request).
- Every page opens with a `.screen` hero: rounded 32px panel, velvet-curtain folds, projector bloom (`--imax` blue, `--ember` orange) and a letterbox rule. The last word of the title is accented gold; `.eyebrow` shows "+ SECTION".
- Shapes: cards 20px, bands 28px, buttons/nav items are pills (`rounded-full`). Tailwind radii are remapped in `tailwind.config.js`.
- Bands: `.band-curtain`, `.band-cream`; footer `.site-foot` is burgundy with the yellow "S." mark.
- New tokens: `--imax`, `--ember`, `--cream`.
