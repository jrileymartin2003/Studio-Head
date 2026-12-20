# Studio Head: design system

## Direction (Dec 2026): The Issue
Studio Head is set like a film magazine you play. Each screen is a spread in the current issue: huge set type, posters as the photography, captions and hairline rules doing the organising. It replaces the earlier dark "cinema lobby" looks (red velvet, then late-night glass), which are retired.

Token *names* are unchanged from the first design, so every screen picks the system up through CSS variables in `src/app/globals.css`. Tailwind colours resolve through `color-mix`, so opacity modifiers (`bg-ink/10`, `bg-gold/[.06]`) work on every token.

## Colour
Restrained-to-committed: uncoated stock, true black ink, and one ultramarine that owns whole fields.

| Token | Value | Use |
|---|---|---|
| `--bg` | `#f4f4f1` | page stock (neutral white, not cream) |
| `--panel` | `#ffffff` | inserts (`.card`), dropdown sheets |
| `--panel2` | `#ebebe6` | inputs, quiet fills |
| `--line` | `#d4d3cc` | hairline rules and insert edges |
| `--ink` | `#0e0e0d` | text, heavy rules, ink buttons |
| `--mute` | `#5f5e58` | captions, secondary text (5.9:1 on stock) |
| `--gold` | `#2433ff` | **ultramarine accent**: primary action, your team, active marks, the cover field |
| `--on-gold` | `#ffffff` | text on ultramarine |
| `--up` / `--down` | `#0b7a3e` / `#d12a10` | wins/gains vs losses/IR only |

Rules: figures are printed in ink, not accent. Headlines are one colour (the old two-tone last word is retired: `.hd .accent-*` inherits). Ultramarine marks *you* and *what to do next*.

## Surfaces
- **Stock:** the page. No glows, gradients, grain or glass.
- **Insert (`.card`, `.band-cream`):** white, 1px hairline edge, square corners, no shadow.
- **Black spread (`.band-curtain`, `.spread`):** `#0e0e0d` with tokens re-scoped (ink becomes stock, accent becomes white). Used for "Now showing" on the slate, the Cinema club feature, game covers, the phone contents sheet.
- **Cover field (`.field`, `.ticket`, `.band-night`):** ultramarine with white type. The home cover, matchups, game covers.
- **Rules:** `.screen` (page head) ends on a 3px ink rule; `.awning-top` / `.marquee` give an insert a 1px ink top edge; lists are ruled tables (`border-t border-ink` on the list, `border-b border-line` per row), never boxes inside boxes.
- **Corners:** square everywhere (Tailwind radii are 0). Only `rounded-full` remains for pills: buttons, chips, avatars.

## Type
- **Display:** Bricolage Grotesque (variable; `opsz` 96, width 88%, weight 700, tracking -0.03em, leading .94). Class `.hd`. Page heads `clamp(48px, 7.4vw, 112px)`; the home nameplate fills the measure at ~19.6vw.
- **Standfirst:** `.standfirst`, Bricolage at text optical size, 19-22px, for the one-paragraph intro under a big headline.
- **Section heading:** `.eyebrow` is now a small headline (Bricolage 22px bold), used for headings inside inserts. No kickers above headlines.
- **Text:** Geist Variable, 15px/1.5.
- **Figures:** Geist Mono, tabular (`.num`), for scores, money, timers and dates only.
- **Captions:** `.label`, Geist 11px uppercase, tracked .05em, mute.

## Navigation
- **Desktop masthead:** sticky stock bar with a hairline under it. Wordmark left; The Studio and Cinema club as text dropdowns plus Daily Matinee in the middle; Season/About, sign in and the profile on the right. Active section = 2px underline. Dropdowns are white sheets with an ink edge listing destinations in the display face.
- **Page head:** a folio line (section, today's date) on a hairline, then the page title at display size on the heavy rule.
- **Phone:** slim masthead (wordmark, status, avatar); a bottom bar with an ultramarine tick over the active item and a Contents button that opens a full-screen black contents sheet set in display type.

## Components
- **Buttons:** pills. Primary = ultramarine fill (hover: ink). Secondary = ink outline at 30% (hover: full ink). On the cover field, primary is a white pill with ultramarine text.
- **Chips:** genre = hairline box caption; IR = red fill with white text.
- **Posters:** shown wherever a film appears; square corners, no shadow. Missing art is a flat colour plate with the title in the display face. Posters arrive with a bottom-up clip-path wipe (`.poster-in`).
- **Icons:** one stroke set (1.6-1.8px, round caps). No emoji or glyph icons; close/remove uses `XMark`.

## Motion
One grammar, ease `cubic-bezier(.16,1,.3,1)`:
- **Page turn:** route changes run through the View Transitions API: the old spread lifts and blurs out, the new one rises in; the masthead holds still.
- **Headlines** rise word by word out of a mask (`useSplitReveal`). Inserts lift in as they scroll into view (`RevealScope`).
- **Home cover:** the nameplate rises in and tightens as you scroll; the poster strip wipes in and slides sideways with scroll; the Cinema club spread carries a running ticker of titles.
- Lenis smooth scroll on pointer devices. Everything is off under `prefers-reduced-motion`.
