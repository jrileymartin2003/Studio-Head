// Results desk: the commissioner feeds the league its real numbers (projections, weekend results, review scores) as CSV.
// TMDB has none of these, and box-office feeds are licensed, so this path works without any paid data source.
// Imports are all-or-nothing: if any line is wrong nothing is saved and every problem is listed.
import { dayOfWeek } from '../lib/calendar';
import { parseBoxOfficeCsv, parseReviewCsv } from '../lib/providers';
import { isSiteAdmin } from './admin';
import { HttpError } from './errors';
import type { Repo } from './repo';

export interface DeskFilm { tmdbId: number; title: string; releaseDate: string | null; projectionMusd: number | null }
export interface DeskView {
  films: DeskFilm[];
  /** Weekend results and review scores are shared by every league, so only the site admin can enter them. Projections are per league. */
  canEnterResults: boolean;
  counts: { boxOfficeRows: number; reviewRows: number; withProjection: number };
  projectionsLocked: boolean; // frozen once the draft starts
  lockedReason: string | null;
}
export interface ImportResult { saved: number; problems: string[] }

async function ctx(repo: Repo, userId: string, leagueId: string) {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  if (league.ownerId !== userId) throw new HttpError(403, 'only the Head of Production can use the results desk');
  const season = await repo.getLatestSeason(leagueId);
  if (!season) throw new HttpError(409, 'start the season first');
  const pool = await repo.listSeasonMovies(season.id);
  const movies = await repo.getMovies(pool.map((p) => p.movieId));
  const picks = await repo.listPicks(season.id);
  return { season, pool, movies, picks };
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export async function getDeskView(repo: Repo, userId: string, leagueId: string): Promise<DeskView> {
  const { pool, movies, picks } = await ctx(repo, userId, leagueId);
  const proj = new Map(pool.map((p) => [p.movieId, p.projOpeningWw]));
  const films = movies.map((m) => ({ tmdbId: m.tmdbId, title: m.title, releaseDate: m.releaseDate, projectionMusd: proj.get(m.id) != null ? Math.round(proj.get(m.id)! / 1e5) / 10 : null }))
    .sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? '') || a.title.localeCompare(b.title));
  const ids = movies.map((m) => m.id);
  const bo = ids.length ? await repo.listBoxOffice(ids) : [];
  const reviews = ids.length ? await repo.listReviewSnapshots(ids) : [];
  return {
    films, canEnterResults: isSiteAdmin(userId),
    counts: { boxOfficeRows: bo.length, reviewRows: reviews.length, withProjection: films.filter((f) => f.projectionMusd != null).length },
    projectionsLocked: picks.length > 0,
    lockedReason: picks.length > 0 ? 'The draft has started, so projections are frozen. Everyone drafted against the same numbers.' : null,
  };
}

function splitCsv(csv: string) {
  const lines = csv.trim().split(/\r?\n/).filter(Boolean);
  const head = (lines.shift() ?? '').split(',').map((h) => h.trim().toLowerCase());
  return { head, rows: lines.map((l) => l.split(',').map((x) => x.trim())) };
}

/** CSV: projection_musd plus tmdb_id and/or title. Projection is the projected worldwide opening weekend in $ millions. */
export async function importProjections(repo: Repo, userId: string, leagueId: string, csv: string): Promise<ImportResult> {
  const { season, pool, movies, picks } = await ctx(repo, userId, leagueId);
  if (picks.length > 0) throw new HttpError(409, 'the draft has started: projections are frozen');
  const { head, rows } = splitCsv(csv);
  const iP = head.indexOf('projection_musd'), iT = head.indexOf('tmdb_id'), iN = head.indexOf('title');
  if (iP < 0 || (iT < 0 && iN < 0)) throw new HttpError(422, 'CSV needs a projection_musd column plus tmdb_id and/or title');
  const byTmdb = new Map(movies.map((m) => [m.tmdbId, m]));
  const byTitle = new Map<string, typeof movies[number][]>();
  for (const m of movies) byTitle.set(norm(m.title), [...(byTitle.get(norm(m.title)) ?? []), m]);
  const problems: string[] = [];
  const updates = new Map<string, number>();
  rows.forEach((c, n) => {
    const line = n + 2;
    const v = Number(c[iP]);
    if (!Number.isFinite(v) || v < 0 || v > 5000) { problems.push(`line ${line}: projection_musd "${c[iP]}" must be a number from 0 to 5000`); return; }
    let m = iT >= 0 && c[iT] ? byTmdb.get(Number(c[iT])) : undefined;
    if (!m && iN >= 0 && c[iN]) {
      const hits = byTitle.get(norm(c[iN])) ?? [];
      if (hits.length > 1) { problems.push(`line ${line}: "${c[iN]}" matches ${hits.length} films, use tmdb_id`); return; }
      m = hits[0];
    }
    if (!m) { problems.push(`line ${line}: no film in this league's pool matches "${(iT >= 0 && c[iT]) || c[iN]}"`); return; }
    updates.set(m.id, Math.round(v * 1e6));
  });
  if (problems.length) return { saved: 0, problems };
  await repo.upsertSeasonMovies(pool.filter((p) => updates.has(p.movieId)).map((p) => ({ ...p, projOpeningWw: updates.get(p.movieId)! })));
  return { saved: updates.size, problems: [] };
}

/** CSV: tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final. Weekend start must be a Friday. */
const ADMIN_ONLY = 'weekend results and review scores are shared by every league, so only the site admin can enter them';

export async function importBoxOffice(repo: Repo, userId: string, leagueId: string, csv: string): Promise<ImportResult> {
  if (!isSiteAdmin(userId)) throw new HttpError(403, ADMIN_ONLY);
  const { movies } = await ctx(repo, userId, leagueId);
  let parsed;
  try { parsed = parseBoxOfficeCsv(csv); } catch (e) { return { saved: 0, problems: [e instanceof Error ? e.message : String(e)] }; }
  const known = new Set(movies.map((m) => m.tmdbId));
  const problems: string[] = [];
  parsed.forEach((r, n) => {
    const line = n + 2;
    if (!known.has(r.tmdbId)) problems.push(`line ${line}: TMDB id ${r.tmdbId} is not in this league's pool`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(r.weekendStart) || Number.isNaN(Date.parse(r.weekendStart))) problems.push(`line ${line}: weekend_start "${r.weekendStart}" must look like 2026-12-18`);
    else if (dayOfWeek(r.weekendStart) !== 5) problems.push(`line ${line}: weekend_start ${r.weekendStart} is not a Friday`);
    if (r.wwWeekend < 0 || r.wwCumulative < 0) problems.push(`line ${line}: grosses cannot be negative`);
    if (r.wwCumulative + 1 < r.wwWeekend) problems.push(`line ${line}: cumulative gross is smaller than the weekend gross`);
  });
  if (problems.length) return { saved: 0, problems };
  await repo.upsertBoxOfficeInputs(parsed);
  return { saved: parsed.length, problems: [] };
}

/** CSV: tmdb_id,critics_pct,audience. */
export async function importReviews(repo: Repo, userId: string, leagueId: string, csv: string): Promise<ImportResult> {
  if (!isSiteAdmin(userId)) throw new HttpError(403, ADMIN_ONLY);
  const { movies } = await ctx(repo, userId, leagueId);
  let parsed;
  try { parsed = parseReviewCsv(csv); } catch (e) { return { saved: 0, problems: [e instanceof Error ? e.message : String(e)] }; }
  const known = new Set(movies.map((m) => m.tmdbId));
  const problems = parsed.flatMap((r, n) => (known.has(r.tmdbId) ? [] : [`line ${n + 2}: TMDB id ${r.tmdbId} is not in this league's pool`]));
  if (problems.length) return { saved: 0, problems };
  await repo.upsertReviewInputs(parsed);
  return { saved: parsed.length, problems: [] };
}
