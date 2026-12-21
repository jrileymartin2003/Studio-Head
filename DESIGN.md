# Studio Head: design system

## Direction (Dec 2026): Se7en, shot on film
Studio Head looks like a film print of a rain-soaked crime picture: crushed blacks, bone-white type, tungsten amber and a little rain teal, film grain and a soft vignette over everything. Investigation touches stay quiet: index cards with a red rule, grease-pencil circles, a paperclip, typed sheets. It is a fluid website, not a deck of slides.

The earlier directions (red velvet lobby, late-night glass, the white film magazine) are retired.

## Layout rules
- **No boxes around sections.** `.card` draws nothing: sections sit on the page, aligned to its edge, separated by space (`gap-12`/`gap-16` between sections, tight spacing inside them) and by light (a soft amber lamp behind a lead section).
- **Frames are for objects only:** dialogs, the bid sheet, envelopes, index cards, the film strip, the typed every-bid sheet. Never nest a frame in a frame.
- **Lists are ruled rows** (`border-t` on the list, `divide-y` per row), never a bordered box.
- **Page titles are opening credits:** set straight on the page in Cormorant wide caps, with one italic credit line under them (section and date). No framed header.
- **Three heading levels:** page title (`titlecard`, ~44–108px); a page's lead section (`titlecard`, ~36–56px); every other section (Cormorant 600, 22–32px, sentence case).
- **Say it in a line before reaching for a panel:** e.g. the pickup's state is one sentence ("Week 5. Bids lock Thu, Jan 28, 5:00 PM. You have $100M left.").
- **Vary width and rhythm:** let strips run wide, keep reading text near 65–75 characters, set paper objects slightly askew.

## Colour
| Token | Value | Use |
|---|---|---|
| `--bg` | `#0b0c0a` | the print's black |
| `--panel` | `#151612` | dialogs and paper-free objects |
| `--ink` | `#e6e1d1` | bone type |
| `--mute` | grey-bone | secondary text |
| `--gold` | `#d39b52` | tungsten amber: actions, you, highlights |
| ember / oxblood | `#d8433a` / `#8a2c22` | grease pencil, seals, alerts |
| rain teal | `#3c766c` | split-tone and quiet fields |

## Type
- **Titles:** Cormorant Garamond, wide caps (`.titlecard`, `.hd`), with a slight hand-cranked jitter (`.jit`).
- **Secondary lines:** `.aside`, Cormorant italic, like a note in a script. Use it instead of small tracked capitals.
- **Text and figures:** IBM Plex Mono; `.num` for scores, money and dates.
- **Captions:** `.label`, 11px capitals, tracked `.12em`. Use sparingly: edge codes and table heads only.
- **Grease pencil:** Permanent Marker (`.marker`) for stamps and circled picks.

## Motion
One ease, `cubic-bezier(.16,1,.3,1)`. Film-leader loader; headlines rise out of a mask; posters wipe in; the awards ceremony opens one envelope at a time (seal, flap, card, trophy). Lenis smooth scroll on pointer devices. Everything stops under `prefers-reduced-motion`.
