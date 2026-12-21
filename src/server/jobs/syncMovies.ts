// TMDB sync + delayed-release detection. Called by /api/cron/sync-movies (daily full sync, daily release watch).
import { addDays, fmtDate, SEASON_OPENS, seasonEndDate } from '../../lib/calendar';
import { classifyCategory } from '../../lib/category';
import { classifyReleaseChange } from '../../lib/release';
import type { TmdbClient, TmdbMovie } from '../../lib/tmdb';
import type { Notification, ReleaseStatus } from '../../lib/types';
import type { Repo } from '../repo';

export interface SyncOptions {
  mode: 'full' | 'release';
  /** Pages of TMDB discover results to import in full mode (20 movies per page). */
  maxPages?: number;
  /** How far ahead to import, in days. */
  horizonDays?: number;
}

export interface SyncSummary {
  imported: number;
  checked: number;
  changes: Array<{ movieId: string; title: string; kind: string }>;
  notifications: number;
}

export async function runSyncMovies(deps: { repo: Repo; tmdb: TmdbClient; now?: Date }, opts: SyncOptions): Promise<SyncSummary> {
  const { repo, tmdb } = deps;
  const now = deps.now ?? new Date();
  const today = fmtDate(now);
  const jobId = await repo.startJobRun(`sync-movies:${opts.mode}`);
  try {
    const summary: SyncSummary = { imported: 0, checked: 0, changes: [], notifications: 0 };
    const cache = new Map<number, TmdbMovie | null>();
    const details = async (id: number) => {
      if (!cache.has(id)) cache.set(id, await tmdb.getMovieDetails(id));
      return cache.get(id)!;
    };

    // 1. Import upcoming US theatrical releases (full mode only).
    if (opts.mode === 'full') {
      // Everything from the 2027 season's opening weekend (or last week, once that has passed) through the end of 2027.
      const lastWeek = addDays(today, -7);
      const from = lastWeek < SEASON_OPENS ? SEASON_OPENS : lastWeek;
      const ahead = addDays(today, opts.horizonDays ?? 400);
      const to = ahead < '2027-12-31' ? '2027-12-31' : ahead;
      const maxPages = opts.maxPages ?? 15; // 300 films by popularity: a full year of wide and notable limited releases
      for (let page = 1; page <= maxPages; page++) {
        const res = await tmdb.discoverUpcoming({ from, to, page });
        for (const item of res.results) {
          const d = await details(item.id);
          if (!d || !d.listed || !d.releaseDate) continue;
          await repo.upsertMovie({
            tmdbId: d.tmdbId, title: d.title, releaseDate: d.releaseDate, releaseStatus: d.releaseDate <= today ? 'released' : 'scheduled',
            posterPath: d.posterPath, genres: d.genres, studio: d.studio, category: classifyCategory(d.budget, d.genres),
            budget: d.budget, overview: d.overview, cast: d.cast, trailerKey: d.trailerKey,
          });
          summary.imported++;
        }
        if (page >= res.totalPages) break;
      }
    }

    // 2. Re-check every tracked movie for date changes.
    const seasons = await repo.listActiveSeasons();
    const seasonEnd = seasons.length ? seasons.map((s) => seasonEndDate(s.startWeekend, s.matchweeks)).sort().at(-1)! : '9999-12-31';
    const tracked = await repo.listTrackedMovies(addDays(today, -35));
    for (const movie of tracked) {
      const d = await details(movie.tmdbId);
      summary.checked++;
      const check = classifyReleaseChange({
        stored: { releaseDate: movie.releaseDate, status: movie.releaseStatus },
        tmdb: { releaseDate: d?.releaseDate ?? null, listed: !!d && d.listed },
        seasonEnd,
        today,
      });
      let status: ReleaseStatus = check.newStatus;
      if (status === 'scheduled' && check.newDate && check.newDate <= today) status = 'released';
      if (status !== movie.releaseStatus || check.newDate !== movie.releaseDate) {
        await repo.updateMovieRelease(movie.id, { releaseDate: check.newDate, releaseStatus: status });
      }
      if (check.kind === 'none') continue;
      await repo.insertReleaseChange({
        movieId: movie.id, kind: check.kind, oldDate: movie.releaseDate, newDate: check.newDate,
        oldStatus: movie.releaseStatus, newStatus: status, detectedAt: now.toISOString(),
      });
      summary.changes.push({ movieId: movie.id, title: movie.title, kind: check.kind });
      if (check.warn || check.info) {
        const holders = await repo.listActiveHolders(movie.id);
        const msg = check.warn
          ? `${movie.title} is now flagged ${check.kind.replace(/_/g, ' ')}${check.newDate ? ` (TMDB date ${check.newDate})` : ''}. Swap it to your bench or it scores nothing.`
          : `${movie.title} ${check.kind === 'restored' ? 'is back on the schedule' : 'moved up'}${check.newDate ? ` (${check.newDate})` : ''}.`;
        const notes: Notification[] = holders.map((h) => ({
          userId: h.userId, teamId: h.teamId, seasonId: h.seasonId, movieId: movie.id, kind: check.warn ? 'swap_to_bench' : 'info', message: msg,
        }));
        if (notes.length) await repo.insertNotifications(notes);
        summary.notifications += notes.length;
      }
    }
    await repo.finishJobRun(jobId, 'ok', { ...summary });
    return summary;
  } catch (e) {
    await repo.finishJobRun(jobId, 'error', { message: e instanceof Error ? e.message : String(e) });
    throw e;
  }
}
