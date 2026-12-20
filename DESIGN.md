# Studio Head: design tokens

## Current direction (Dec 2026): blockbuster colour grade
Replaces the red-velvet / IMAX look below. Token *names* are unchanged so every screen picks it up.
- **Colour:** teal-black night `--bg #040a0c`, panels `#0b1619` / `#102125`, line `#1d3237`, ink `#eaf2f0`, mute `#93abad`.
  `--gold` is now the ember key light `#ff8a3d` (primary action, your team, points); `--imax` is the teal flare `#3fd6cb`; `--ember` `#ffb36b`; `--curtain` `#ff5b32`.
- **Type:** Archivo Variable for everything. Titles (`.hd`) set at width 125%, weight 800, like an opening credit; `<em>` is ember, not italic. IBM Plex Mono for numbers.
- **Screens (`.screen`):** letterboxed frame with an anamorphic lens-flare streak that drifts slowly, a warm ember spill bottom-right and soft grain. No film strip, no curtain photo.
- **Light surfaces:** `.ticket` and `.band-cream` are a cool "silver screen" (`#e9efed`) with a teal-to-ember top line, replacing cream paper and awning stripes.
- **Edges:** `.awning-top` and `.marquee` are hairlines of projector light (teal to ember).
- **Shape:** cards 14px, bands 18px, screens 20px; buttons stay pills.
- **Motion:** custom ease-out `cubic-bezier(.23,1,.32,1)`; every button scales to .97 on press; card lift only on real hover devices; new picks rise with a short blur. All off under reduced motion.
- **Islands:** navigation floats. Desktop: three glass pills (logo, sections, account) detached from the edges (`.island`); dropdowns are glass cards (`.island-card`) that pop in. Phone: a floating top pill and a floating bottom tab island; the active tab is an ember-tinted pill (`.nav-on`).
- **Floating:** cards carry layered shadows; the home hero has a drifting collage of tilted posters and glass stat chips (`.float-a/b/c`, off under reduced motion).
- **Background:** CSS only: teal projector haze from the top, ember spill below, vignette and grain. `public/cinema.jpg` is no longer used.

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
