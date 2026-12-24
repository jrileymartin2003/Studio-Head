# Studio Head

Fantasy movie league: draft upcoming releases, score them head-to-head each weekend, soccer-style league table.
Next.js 15 (App Router) + Supabase Postgres + Vercel Cron + Tailwind. Domain logic is pure TypeScript behind an injectable `Repo`, so the whole engine runs and tests without a database.

New leagues use the weekly-pickup format: a short draft of tentpoles, then one blind bid each week (`src/lib/pickups.ts`). Leagues created before it keep the "classic" genre-squad format, so sections below about squads, lineups and lineup locks apply to those.

## Run it on your computer (no accounts needed)
1. Install Node.js 20 or newer (nodejs.org, LTS).
2. In this folder run `npm install`, then `npm run dev`.
3. Open http://localhost:3000.

With no `SUPABASE_URL` set, the app runs in **demo mode**: an in-memory league (you plus three bot studios) on the real upcoming-release pool. Draft against the bots, then use "Run Monday job" on the League table tab to score each weekend with simulated box office and reviews, or "Sim to end". On the Matchweek tab, "Demo controls" pretends TMDB delayed one of your films so you can watch it flagged Postponed / IR and swap it to the bench. Data resets when the server restarts. The demo calls the same API routes and jobs production uses; only the storage, the sign-in and the box-office numbers are stubbed.

The look and layout rules are in `DESIGN.md`. `npm test` runs the test suite. `npm run typecheck` is a strict typecheck. `npm run build` makes a production build.

## What is not built yet
- Live draft updates for other humans (the UI polls every 3 seconds; Supabase Realtime on `draft_picks` would replace that).
- Notification delivery (rows are written to `notifications`; nothing emails or pushes them).
- Live box office and reviews (manual CSV/admin inputs only; plug a licensed feed in at `src/lib/providers.ts`).
- Trailer playback and richer movie detail panels from the earlier prototype.

## Going live
Step-by-step in **GO-LIVE.md**. In short: create a Supabase project and run every file in `supabase/migrations/` in order, turn on custom SMTP for sign-in emails, set the environment variables from `.env.example` on the host, schedule the cron jobs (`.github/workflows/cron.yml` does it for free), and set `ADMIN_USER_IDS` so only you can enter shared box-office results.

With `SUPABASE_URL` set the shared demo league is gone: visitors sign in (email link, password, or Google), name their studio, create or join leagues by invite link, and the commissioner starts the draft. Without it, everything runs as the demo.

## Commands
- `npm run dev` / `npm run build` / `npm start` Next.js
- `npm test` runs the node:test suite (via tsx)
- `npm run typecheck` strict typecheck

## Cron schedule (UTC)
| Route | Schedule | Job |
|---|---|---|
| `/api/cron/sync-movies` | `0 6 * * *` | import upcoming US releases, posters, cast, trailers |
| `/api/cron/sync-movies?mode=release` | `0 7 * * *` | release-date watch: flag postponed/TBD/cancelled/out-of-season, warn active-slot holders |
| `/api/cron/monday-lock` | `0 14 * * 1` | lock weekend box office + reviews, score fixtures, rebuild table (provisional if any estimate) |
| `/api/cron/monday-lock` | `0 14 * * 2` | finalize with actuals |

Jobs recompute from raw data and are safe to re-run. A final box-office row is never replaced by an estimate, and lineup snapshots are reused on re-runs so later edits cannot change a scored week.

## API
`POST /api/leagues`, `POST /api/leagues/:id/join`, `GET /api/leagues/:id/state`, `POST /api/leagues/:id/draft/pick`, `POST /api/leagues/:id/draft/autopick`, `GET /api/leagues/:id/standings`, `GET /api/leagues/:id/matchups/:week`, `PUT /api/teams/:id/lineup`. Lineups lock Thursday 12:00 America/New_York (HTTP 423 after).

## Layout
- `src/ui` the React screens (draft room, league table, matchweek)
- `src/server/dev.ts` demo mode only (seeded league, bots, simulated results); inactive when `SUPABASE_URL` is set
- `src/lib` pure logic: scoring, lineup/auto-sub, draft rules, scheduler + standings, release classifier, TMDB client, providers, calendar
- `src/server` repo interface, Supabase and in-memory implementations, actions, jobs
- `src/app/api` thin route handlers

## Data and licensing
- TMDB supplies release dates, posters, cast, trailers. It is free for non-commercial use; show the attribution in `TMDB_ATTRIBUTION`. Commercial use needs a TMDB agreement.
- TMDB has no box office or review scores. `BoxOfficeProvider` / `ReviewProvider` ship with manual CSV/admin-entry implementations (`box_office_inputs`, `review_inputs`). Plug a licensed feed in at the marked PLUG-IN POINT in `src/lib/providers.ts`.
- Do not scrape Box Office Mojo or Rotten Tomatoes.

## Known gaps
Draft-room realtime (use Supabase Realtime on `draft_picks`), notification delivery (rows are written, nothing sends them), and `projectOpeningWw` / `classifyCategory` are simple placeholders.

## Real movie posters (optional)
The demo shows generated title art until you fetch real posters from TMDB (free):
1. Make an account at themoviedb.org, then Settings > API, and copy the **API Read Access Token** (the long one).
2. In this folder create a file named `.env.local` containing one line: `TMDB_READ_TOKEN=paste_token_here`
3. Run `npm run posters`, then restart `npm run dev`.
Films TMDB has no poster for yet keep the generated art.

## Cinema club (diary and picks)
One sidebar holds both sides: **The Studio** (fantasy league) and **Cinema club**.
- **Diary:** search a film, give it a half-star rating, a date and a note. Saved in your browser (localStorage), so it survives restarts but stays on one device.
- **Discover:** picks matched to your taste. With `TMDB_READ_TOKEN` set it uses TMDB's similar-film lists seeded from your 3.5-star-and-up films; without it, a built-in list of about 70 films. Set `ANTHROPIC_API_KEY` in `.env.local` (optional) and Claude re-ranks the picks and writes a personal reason for each. Optional `CLAUDE_MODEL` overrides the model.
- Routes: `GET /api/club/search?q=` and `POST /api/club/recs`. Both are open (no sign-in yet), so do not expose this build publicly with your keys set.
- **Top 10:** a living ranked list in the Cinema club. Add a film at any rank (everything below shifts down, an eleventh bumps #10 off), reorder with the arrows, and see a short history of changes. Saved in your browser.

### More Cinema club pages
- **Watchlist:** films you want to see. Add from Discover, diary search, or "Want to see" on the greenlight room and your slate. Logging a film removes it from the list.
- **Diary extras:** where you watched (Theater, Streaming, Home), rewatches, "seen but not rated", and an **Import films** panel for Letterboxd exports (`diary.csv` or `ratings.csv`) or a pasted list of titles (for example an A-List history).
- **Year in film:** yearly stats (films per month, rating spread, top genres and directors, where you watched, highest rated) and a downloadable share image. The Top 10 page makes a share image too.
- **Compare:** swap diary files with a friend (Download my diary file / load theirs) to see a taste-match score, shared films and what each loved that the other has not seen. Real friend lists need sign-in, which is not built yet.
- **Studio crossovers:** log films from your slate, a "Taste check" card comparing your slate with your diary, and "For you" badges and a "For my taste" filter in the greenlight room. Taste needs 3 rated diary films. Demo-pool genres are partial, so matches are approximate.
- **"I can't remember when":** tick this when logging and the film is saved as "a while ago", kept in your diary but left out of Year in film. Imports without dates are saved this way too.


## What's new: genre squads, commissioner, profiles, filters
- **Genre squads.** Films count as Action & Adventure, Comedy, Drama, Horror & Thriller, Sci-Fi & Fantasy, or Other (no clear genre; Flex only). Default squad: one screen per genre, a Flex, two on the backlot. A film can only start on a screen of its own genre.
- **Commissioner** (sidebar, The Studio): pick timer, snake or same-order drafting, required vs optional genre coverage, squad shape (3-8 screens, bench 0-4, presets) and every scoring constant. Squad and order lock at the first pick; scoring locks once a weekend is scored. If the board runs out of films a team needs, any film is allowed so the draft never gets stuck.
- **Demo:** Pause/Resume draft, "Restart practice draft" (keeps your settings, comes back paused so you can tweak rules), "Reset all settings".
- **Profiles** (top of the sidebar): username, display name, bio, photo (cropped and shrunk in the browser), share link and a downloadable card. Stored in this browser; the link carries the profile itself. There are no accounts yet, so usernames are not unique.
- **Filters** in Diary and Discover: genre, actor, director, studio. Actor/studio data comes from TMDB credits (needs the token); older diary films are filled in automatically. Discover now returns up to 30 picks.
- Database: run `supabase/migrations/0002_genre_squads.sql` if you use Supabase.

## Daily Matinee (games)

A "Games" section in the sidebar (`#matinee`). First game: **Six Degrees**. Connect two actors through shared films, picking a film and then a co-star each step (par shown, max 6 films, one hint, undo, share text, streaks).

- Data: `src/lib/games/films.ts` is a hand-curated table of ~140 films with top-billed casts, so it works offline and every puzzle is checked for a solution (BFS in `connect.ts`). Add a line to the table to extend it; `npm test` verifies the web stays connected.
- Daily puzzle: seeded from the date (same for everyone; harder on weekends). Results and streaks are in browser localStorage (`studiohead.games.sixdegrees.v1`). The answer is discoverable in client code until a server/accounts exist.
- Coming next: Guess Who, Box Office Blackjack, Poster Zoom (cards are placeholders).

### Daily Matinee, update

All four games are playable: **Six Degrees**, **Guess Who** (year, studio, gross, director, genre, cast clues), **Box Office Blackjack** (3 to 5 films, closest to the limit without busting, no peeking; every table is checked so a 90%+ answer exists) and **Poster Zoom** (needs the TMDB token for posters).

- Actor photos and the post-game "Interested in X movies?" spotlight use `/api/games/person` (TMDB). The spotlight shows their best-known films with a one-tap watchlist and a button that opens Discover filtered to that actor (Discover reads `sessionStorage['studiohead.discover.actor']`).
- Film facts for Guess Who and Blackjack live in `src/lib/games/facts.ts` (parent studio, approximate worldwide gross in $M, director, genre). They are from memory, so correct any you know are off. A test fails if a film has no facts row.
- Each game keeps its own daily log and streak in localStorage (`studiohead.games.<game>.v1`).

Every game now ends with the same extras: a "Want to watch it?" shelf for the round's films (poster, one-tap watchlist, trailer link) and the actor spotlight ("Interested in X movies?", their best-known films, jump to Discover filtered to them). Source: `src/ui/games/Spotlight.tsx` (`Extras`).

## More films for the games

The games start with ~140 hand-curated films. `npm run films -- 10000` downloads up to ~10,000 of the most-voted movies from TMDB (top-billed cast, director, parent studio, worldwide gross, genre) into `src/lib/games/filmData.json`, and they are merged with the curated list on the next start. It takes roughly 10 to 20 minutes for 10,000; `--minutes 20` caps the run (it then keeps the most-voted films found so far) and `--force` replaces an existing list. Films with no revenue, director or enough cast on TMDB are skipped, so expect somewhat fewer than you ask for.

- You can guess any film in the list, but the daily mystery film, poster, puzzle targets and Blackjack tables come from the ~1,500 most famous, so rounds stay fair.
- Commit the generated `filmData.json` so the hosted site has it. The Render build only downloads a small list (2,000 films, 8 minute cap) when the repo has no saved list, and skips downloading once 500+ films are saved.
- Films keep every genre and director TMDB lists, not just the main one: Deep Cut accepts any of them, and Guess Who shows a shared secondary genre as close. Curated films pick up TMDB's extra genres and directors when the same title and year is in `filmData.json`. Re-run `npm run films` to refresh older saved lists that only have the main genre and director.
- TMDB's revenue and studio data are imperfect; studios are mapped to a parent company by name (see `src/server/filmData.ts`).

## Real numbers: the results desk

TMDB has release dates, casts and posters, but no opening projections, weekend grosses or critic scores, and box-office feeds are licensed. So the commissioner feeds those in on the Commissioner page, under **Results desk**:

- **Projections:** projected worldwide opening weekend in $ millions (`title,tmdb_id,projection_musd`). Frozen once the draft starts. "Copy a template" gives you a CSV with every film in the pool.
- **Weekend results:** `tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final`. `weekend_start` is the Friday. Set `is_final` to 1 once the numbers are actuals.
- **Review scores:** `tmdb_id,critics_pct,audience`. Audience is a percent or a CinemaScore grade.

Imports are all-or-nothing and list every bad line. New numbers score at the next Monday run (`/api/cron/monday-lock`). Only paste data you have the right to use.

The demo league invents its own numbers; the results desk is for real leagues.

## Six Degrees: any film, any co-star

The built-in list (plus whatever `npm run films` downloads at build time) is only the starting point. With a TMDB token set, Six Degrees also searches TMDB live as you type, so any movie works, and every film's cast is topped up from TMDB (up to 20 billed names). After naming a film you can click a co-star or type their name. Puzzles are still picked from the built-in list so they always have a known par route. You get one hint per game.

### Daily Matinee: difficulty and Deep Cut

- **Difficulty**: Easy, Medium (default) and Cinephile, chosen at the top of the Matinee and remembered in the browser. Every game follows it, and each level has its own daily puzzle, result and streak. Medium keeps the original puzzles and logs.
  - Six Degrees: Easy uses blockbuster stars one or two films apart, Medium uses well-known actors two to three films apart, Cinephile uses character actors three to five apart.
  - Guess Who: secret film from blockbusters / the popular list / deeper cuts, with 10 / 8 / 6 guesses.
  - Poster Zoom: starting crop is looser on Easy and tighter on Cinephile.
  - Box Office Blackjack: Easy has 10 famous films and wins at 85%, Cinephile has 14 deeper cuts and wins at 95%.
  - "Famous" is measured by worldwide gross within the film list, so a bigger `filmData.json` makes Easy and Cinephile richer.
- **Deep Cut** (rarest answer): five prompts a day (genre, decade, studio, director, actor, or two combined). Name any film that fits (live TMDB search for films outside the built-in list). Rarity is estimated from worldwide gross, so the smaller the film, the more points (0 to 100). Swap `rarity()` in `src/lib/games/rare.ts` for real answer counts once players have accounts.

### League page, rules and league size

- The sidebar has one **League** entry (plus Greenlight room and My slate). Its page has three tabs: **Season** (race, awards poll, ceremony, Studio Report), **Rules & scoring** (the rulebook, written from this league's own settings) and **League settings**.
- Every member sees the same screens. In League settings the commissioner can edit; everyone else sees the same values read-only, and only the commissioner gets the Results desk. Old `#commish` links open League settings.
- **League size** is a commissioner setting from 2 (head to head) to 10 studios. It can't go below the studios already joined, is checked against the film pool, and locks once the first pick is made. A season is sized to about 18 release weekends whatever the league size (`cyclesFor`). Run `supabase/migrations/0004_league_size.sql` to allow 2-studio leagues in Supabase.

### Custom scoring weights

League settings has a **Scoring weights** section. The commissioner can change every number, including the season-end award bonuses (Genre Crown, Eye for Talent, Sleeper, Best Pickup; 0 makes one a trophy only): box office method (diminishing curve, or straight points per $10M), a per-film cap, the weekend #1 bonus, how many weekends count, the six projection-tier values, and separate critic and audience review tables. Picking a scoring mode fills the table with that mode's numbers; editing anything afterwards makes the league custom (stored in `scoringConfig.weights`, shown on the Rules tab). Weights lock once a weekend has been scored. With no custom weights, scoring is exactly the mode's old behaviour.

## Ways to view (watchlist)
Pick your streaming services and region on the Watchlist page (saved in the browser; no account is linked, because streaming services do not allow third-party sign-in). Each film shows where it streams, rents or sells, from TMDB's watch-provider data (JustWatch, credited in the app). Films on your services get a Watch button that opens the film's watch page. Needs `TMDB_READ_TOKEN`. Route: `GET /api/club/providers?id=&region=`.

## Help button (FAQ)
A clapperboard button in the corner opens a basic FAQ on hover or tap, with contact options. Questions live in `src/ui/Faq.tsx`. Set `NEXT_PUBLIC_CONTACT_EMAIL` (build-time) to show an "Email us" button; the GitHub issue links are always there.
