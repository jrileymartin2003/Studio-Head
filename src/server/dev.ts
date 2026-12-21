// Local demo mode. When SUPABASE_URL is not set the app runs against an in-memory repo seeded with a
// 4-studio league (you plus three bots), the real upcoming-release pool, and simulated box office/reviews
// fed through the same manual-input path production uses. Nothing here runs when Supabase is configured.
import { addDays, seasonEndDate, seasonOpeningWeekend, weekendEndsAt, weekendStartOf } from '../lib/calendar';
import { buildSeasonPlan, cyclesFor } from '../lib/scheduler';
import { ManualBoxOfficeProvider, ManualReviewProvider } from '../lib/providers';
import type { TmdbClient, TmdbMovie } from '../lib/tmdb';
import { genreGroup } from '../lib/category';
import type { Category, Movie } from '../lib/types';
import { autoPick, createLeague, joinLeague } from './actions';
import type { UserResolver } from './auth';
import { DEV_FILMS, type DevFilm } from './devFilms';
import { HttpError } from './errors';
import { runMondayLock } from './jobs/mondayLock';
import { processClaims } from './moves';
import { botBids, resolvePickups } from './pickups';
import { resolveRules } from '../lib/types';
import { runSyncMovies } from './jobs/syncMovies';
import { startSeason } from './jobs/startSeason';
import { MemoryRepo } from './memoryRepo';
import posterFile from './devPosters.json';
import { fillPosters } from './devPosterFill';
import { posterFor } from './games';

const POSTERS = posterFile as Record<string, string>;
import type { Deps } from './deps';

export const DEV_USER = 'me';
const BOTS = [
  { userId: 'bot-1', teamName: 'Reel Madrid' },
  { userId: 'bot-2', teamName: 'Cinema City FC' },
  { userId: 'bot-3', teamName: 'Box Office Bandits' },
];
const TMDB_BASE_ID = 9_000_000;

/** Demo genre calls for films whose genre is still unannounced, so every squad slot has enough films to draft. Placeholders, not facts. */
const DEMO_GROUP: Record<string, Category> = {
  Remain: 'Horror & Thriller', Pendulum: 'Horror & Thriller', 'Day Drinker': 'Comedy', 'The Third Parent': 'Comedy', 'Wife & Dog': 'Comedy', 'K-Pop: The Debut': 'Drama',
};
const demoGroup = (f: DevFilm): Category => DEMO_GROUP[f.t] ?? genreGroup(f.g ? [f.g] : []);

export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function strSeed(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

export interface DevWorld {
  repo: MemoryRepo;
  leagueId: string;
  tmdb: TmdbClient;
  /** tmdbId -> release date TMDB "now says" (absent = original date). */
  dateOverride: Map<number, string>;
  rnd: () => number;
}

export function isDevMode(): boolean {
  return !process.env.SUPABASE_URL;
}
export function assertDev(): void {
  if (!isDevMode()) throw new HttpError(404, 'not found');
}

const slot = globalThis as unknown as { __studioHeadDev?: Promise<DevWorld> };
export function getDevWorld(): Promise<DevWorld> {
  return (slot.__studioHeadDev ??= buildWorld());
}
/** Rebuild the demo league. Commissioner settings (rules and scoring) are kept unless `fresh` is true. */
export async function resetDevWorld(opts: { fresh?: boolean; format?: 'classic' | 'pickup' } = {}): Promise<DevWorld> {
  let keep: Record<string, unknown> | undefined;
  if (!opts.fresh && slot.__studioHeadDev) {
    try {
      const old = await slot.__studioHeadDev;
      keep = (await old.repo.getLeague(old.leagueId))?.scoringConfig;
    } catch { /* first build failed: start fresh */ }
  }
  slot.__studioHeadDev = buildWorld(keep, opts.format);
  return slot.__studioHeadDev;
}

function makeTmdbStub(world: () => DevWorld): TmdbClient {
  return {
    async discoverUpcoming() { return { results: [], totalPages: 1 }; },
    async getMovieDetails(tmdbId: number): Promise<TmdbMovie | null> {
      const film = DEV_FILMS[tmdbId - TMDB_BASE_ID];
      if (!film) return null;
      return {
        tmdbId, title: film.t, overview: null, posterPath: POSTERS[film.t] ?? null, genres: film.g ? [film.g] : [], studio: film.s, budget: null,
        releaseDate: world().dateOverride.get(tmdbId) ?? film.d, cast: [], trailerKey: null, listed: true,
      };
    },
  };
}

async function buildWorld(keepConfig?: Record<string, unknown>, format?: 'classic' | 'pickup'): Promise<DevWorld> {
  if (process.env.TMDB_READ_TOKEN && DEV_FILMS.some((f) => !POSTERS[f.t])) await fillPosters(DEV_FILMS, POSTERS, (t, y) => posterFor(t, y));
  const repo = new MemoryRepo();
  const today = new Date().toISOString().slice(0, 10);
  const movies: Movie[] = [];
  for (let i = 0; i < DEV_FILMS.length; i++) {
    const f = DEV_FILMS[i];
    movies.push(await repo.upsertMovie({
      tmdbId: TMDB_BASE_ID + i, title: f.t, releaseDate: f.d, releaseStatus: f.d <= today ? 'released' : 'scheduled', posterPath: POSTERS[f.t] ?? null,
      genres: f.g ? [f.g] : [], studio: f.s, category: demoGroup(f), budget: null, overview: null,
      cast: [{ name: f.lead, character: 'Lead', profilePath: null }, { name: f.dir, character: 'Director', profilePath: null }], trailerKey: null,
    }));
  }

  // Simulated results, staged exactly like an admin CSV import would stage real ones.
  const boxRows = [];
  const reviewRows = [];
  for (let i = 0; i < DEV_FILMS.length; i++) {
    const f = DEV_FILMS[i];
    const r = mulberry32(strSeed(f.t));
    const z = () => { let u = 0, v = 0; while (!u) u = r(); while (!v) v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const open = f.proj * 1e6 * clamp(Math.exp(0.38 * z() - 0.02), 0.45, 2.3);
    const decay = 0.46 + 0.16 * r();
    let cum = 0;
    for (let k = 1; k <= 4; k++) {
      const weekend = k === 1 ? open : open * Math.pow(decay, k - 1) * 1.7;
      cum += weekend;
      boxRows.push({ tmdbId: TMDB_BASE_ID + i, weekendStart: weekendStartOf(f.d, k), wwWeekend: Math.round(weekend), wwCumulative: Math.round(cum), domCumulative: null, isFinal: true });
    }
    const base = { Blockbuster: [62, 16], 'Sleeper Hit': [68, 15], "Critics' Pick": [80, 10], Mid: [58, 16] }[f.cat];
    const cr = clamp(Math.round(base[0] + base[1] * z()), 12, 98);
    const au = clamp(Math.round(cr * 0.45 + 70 * 0.55 + 8 * z()), 25, 97);
    reviewRows.push({ tmdbId: TMDB_BASE_ID + i, criticsPct: cr, audiencePct: au, audienceSource: 'manual' as const });
  }
  await repo.upsertBoxOfficeInputs(boxRows);
  await repo.upsertReviewInputs(reviewRows);

  const { league } = await createLeague(repo, DEV_USER, { name: 'Studio Head Demo', maxTeams: 4, teamName: 'Your Studio', format: format ?? 'pickup' });
  if (keepConfig) {
    const kept = keepConfig as { rules?: Record<string, unknown> };
    // Older demo saves predate pickup leagues: keep their settings but play the current format unless one was asked for.
    await repo.updateLeagueConfig(league.id, { ...keepConfig, rules: { ...(kept.rules ?? {}), format: format ?? (kept.rules?.format === 'classic' ? 'classic' : 'pickup') } });
  }
  for (const b of BOTS) await joinLeague(repo, b.userId, league.id, { teamName: b.teamName });
  // Demo rivals carry @handles so the award statuettes have names to engrave.
  for (const [i, b] of BOTS.entries()) await repo.setUsername(b.userId, ['reelmadrid', 'cinemacity', 'bandits_bo', 'fourth.wall', 'cutprint'][i % 5]);
  // Like a real league: the pool is the films that open inside the season, which opens Jan 1, 2027 (SEASON_OPENS).
  const opening = seasonOpeningWeekend(today);
  const rules = resolveRules(await repo.getLeague(league.id));
  const teamIds = (await repo.listTeams(league.id)).map((t) => t.id);
  const weeks = buildSeasonPlan({ teamIds, startWeekend: opening, cycles: cyclesFor(teamIds.length), seed: 1, weeks: rules.format === 'pickup' ? rules.pickup.seasonWeekends : undefined, pool: rules.format === 'pickup' }).matchweeks.length;
  const lastDay = seasonEndDate(opening, weeks);
  await startSeason(repo, {
    leagueId: league.id, startDate: opening, seed: 20270101,
    pool: movies.filter((m) => m.releaseDate && m.releaseDate >= opening && m.releaseDate <= lastDay)
      .map((m) => ({ movieId: m.id, category: m.category, projOpeningWw: DEV_FILMS[m.tmdbId - TMDB_BASE_ID].proj * 1e6 })),
  });

  const world: DevWorld = { repo, leagueId: league.id, tmdb: null as unknown as TmdbClient, dateOverride: new Map(), rnd: mulberry32(7) };
  world.tmdb = makeTmdbStub(() => world);
  return world;
}

/** Accepts `Authorization: Bearer dev:<userId>`; anonymous local requests act as the demo user. */
export const devUserResolver: UserResolver = async (req) => {
  const m = /^Bearer dev:(.+)$/i.exec(req.headers.get('authorization') ?? '');
  return m ? m[1] : DEV_USER;
};

export async function devDeps(): Promise<Deps> {
  const w = await getDevWorld();
  return { repo: w.repo, tmdb: w.tmdb, boxOffice: new ManualBoxOfficeProvider(w.repo), reviews: new ManualReviewProvider(w.repo), authUser: devUserResolver };
}

/** One bot pick if a bot is on the clock. The UI calls this in a loop so the draft feels live. */
export async function devBotStep(): Promise<{ picked: boolean; teamName?: string }> {
  const w = await getDevWorld();
  const season = await w.repo.getActiveSeason(w.leagueId);
  if (!season || season.status !== 'drafting') return { picked: false };
  const picks = await w.repo.listPicks(season.id);
  const { teamForPick } = await import('../lib/draft');
  const teamId = teamForPick(picks.length + 1, season.draftOrder);
  const team = await w.repo.getTeam(teamId);
  if (!team || team.userId === DEV_USER) return { picked: false };
  await autoPick(w.repo, team.userId, w.leagueId, w.rnd);
  return { picked: true, teamName: team.name };
}

/** Time-travel: run the Monday job as if the next unscored weekend just ended. */
export async function devSimWeek(): Promise<{ simulated: number | null }> {
  const w = await getDevWorld();
  const season = await w.repo.getLatestSeason(w.leagueId);
  if (season?.status === 'complete') return { simulated: null };
  if (!season || season.status !== 'active') throw new HttpError(409, 'finish the draft first');
  const next = (await w.repo.listMatchweeks(season.id)).find((m) => m.status !== 'final');
  if (!next) return { simulated: null };
  const pickup = resolveRules(await w.repo.getLeague(w.leagueId)).format === 'pickup';
  if (pickup) await botBids(w.repo, w.leagueId, BOTS.map((b) => b.userId), await devNow(), w.rnd);
  const now = new Date(Date.parse(weekendEndsAt(next.weekendStart)) + 14 * 3_600_000);
  const deps = await devDeps();
  await runMondayLock({ repo: w.repo, boxOffice: deps.boxOffice, reviews: deps.reviews }, now);
  await processClaims(w.repo, w.leagueId, now);
  if (pickup) {
    await resolvePickups(w.repo, w.leagueId, await devNow());
    await botBids(w.repo, w.leagueId, BOTS.map((b) => b.userId), await devNow(), w.rnd); // bots seal next week's bids right away
  }
  return { simulated: next.idx + 1 };
}

/** Simulate TMDB moving a film's date (or restoring it) and run the daily release watch. */
export async function devMoveRelease(movieId: string, opts: { days?: number; restore?: boolean }) {
  const w = await getDevWorld();
  const [movie] = await w.repo.getMovies([movieId]);
  if (!movie) throw new HttpError(404, 'movie not found');
  const original = DEV_FILMS[movie.tmdbId - TMDB_BASE_ID].d;
  if (opts.restore) w.dateOverride.delete(movie.tmdbId);
  else {
    const d = new Date(original + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + (opts.days ?? 21));
    w.dateOverride.set(movie.tmdbId, d.toISOString().slice(0, 10));
  }
  return runSyncMovies({ repo: w.repo, tmdb: w.tmdb }, { mode: 'release' });
}

/**
 * The demo's clock for roster moves: Saturday noon of the next unscored weekend, so opening-day numbers are out,
 * a film opening that Friday is inside its late-drop window, and later films are still swappable. Real leagues use the real clock.
 */
export async function devNow(): Promise<Date> {
  const w = await getDevWorld();
  const season = await w.repo.getLatestSeason(w.leagueId);
  const next = season ? (await w.repo.listMatchweeks(season.id)).find((m) => m.status !== 'final') : null;
  if (!next) return new Date(Date.parse(season ? weekendEndsAt((await w.repo.listMatchweeks(season.id)).at(-1)!.weekendStart) : new Date().toISOString()) + 86_400_000);
  if (resolveRules(await w.repo.getLeague(w.leagueId)).format === 'pickup') return new Date(`${next.weekendStart}T16:00:00.000Z`); // Friday: last week's bids settled, free adds open
  return new Date(`${addDays(next.weekendStart, 1)}T12:00:00.000Z`);
}

/** Demo: the bots seal their bids for the current pickup week if they have not yet. Safe to call on every read. */
export async function devPickupTick(): Promise<void> {
  const w = await getDevWorld();
  if (resolveRules(await w.repo.getLeague(w.leagueId)).format !== 'pickup') return;
  const season = await w.repo.getLatestSeason(w.leagueId);
  if (season?.status !== 'active') return;
  await botBids(w.repo, w.leagueId, BOTS.map((b) => b.userId), await devNow(), w.rnd);
}
