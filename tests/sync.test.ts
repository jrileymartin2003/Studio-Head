import assert from 'node:assert/strict';
import test from 'node:test';
import type { TmdbClient, TmdbMovie } from '../src/lib/tmdb';
import { runSyncMovies } from '../src/server/jobs/syncMovies';
import { makeWorld } from './world';

function tmdbWith(table: Record<number, Partial<TmdbMovie> | null>): TmdbClient {
  const full = (id: number, p: Partial<TmdbMovie>): TmdbMovie => ({
    tmdbId: id, title: `Movie ${id - 100}`, overview: null, posterPath: null, genres: [], studio: null, budget: 50_000_000,
    releaseDate: '2026-12-18', cast: [], trailerKey: null, listed: true, ...p,
  });
  return {
    async discoverUpcoming() { return { results: [], totalPages: 1 }; },
    async getMovieDetails(id) { const p = table[id]; return p === undefined ? full(id, {}) : p === null ? null : full(id, p); },
  };
}

test('release watch: postponed movie is flagged and only active-slot holders are warned', async () => {
  const w = await makeWorld();
  const slots = await w.repo.listRosterSlots(w.season.id);
  const active = slots.find((s) => s.slot !== 'bench')!;
  const bench = slots.find((s) => s.slot === 'bench')!;
  const activeMovie = w.movies.find((m) => m.id === active.movieId)!;
  const benchMovie = w.movies.find((m) => m.id === bench.movieId)!;
  const now = new Date('2026-12-02T12:00:00Z');

  const tmdb = tmdbWith({ [activeMovie.tmdbId]: { releaseDate: '2027-06-01' }, [benchMovie.tmdbId]: { releaseDate: '2027-06-01' } });
  const s1 = await runSyncMovies({ repo: w.repo, tmdb, now }, { mode: 'release' });
  assert.ok(s1.changes.some((c) => c.movieId === activeMovie.id && c.kind === 'postponed' || c.kind === 'out_of_season'));
  const stored = (await w.repo.getMovies([activeMovie.id]))[0];
  assert.ok(['postponed', 'out_of_season'].includes(stored.releaseStatus));
  assert.equal(stored.releaseDate, '2027-06-01');
  const warned = w.repo.notifications.filter((n) => n.movieId === activeMovie.id);
  assert.equal(warned.length, 1);
  assert.equal(warned[0].kind, 'swap_to_bench');
  assert.equal(warned[0].teamId, active.teamId);
  assert.equal(w.repo.notifications.filter((n) => n.movieId === benchMovie.id).length, 0, 'bench holders are not warned');

  // idempotent: the same data again produces no new changes or notifications
  const before = w.repo.notifications.length;
  const s2 = await runSyncMovies({ repo: w.repo, tmdb, now }, { mode: 'release' });
  assert.equal(s2.changes.length, 0);
  assert.equal(w.repo.notifications.length, before);
});

test('release watch: canceled/404 movies become cancelled; full sync imports discover results', async () => {
  const w = await makeWorld();
  const m = w.movies[0];
  const tmdb = tmdbWith({ [m.tmdbId]: null });
  await runSyncMovies({ repo: w.repo, tmdb, now: new Date('2026-12-02T12:00:00Z') }, { mode: 'release' });
  assert.equal((await w.repo.getMovies([m.id]))[0].releaseStatus, 'cancelled');

  const fresh: TmdbClient = {
    async discoverUpcoming({ page }) { return { results: page === 1 ? [{ id: 9001, title: 'New One' }, { id: 9002, title: 'Gone' }] : [], totalPages: 1 }; },
    async getMovieDetails(id) {
      return id === 9001
        ? { tmdbId: 9001, title: 'New One', overview: null, posterPath: null, genres: ['Action'], studio: 'S', budget: 150_000_000, releaseDate: '2026-12-24', cast: [], trailerKey: null, listed: true }
        : { tmdbId: 9002, title: 'Gone', overview: null, posterPath: null, genres: [], studio: null, budget: null, releaseDate: null, cast: [], trailerKey: null, listed: true };
    },
  };
  const s = await runSyncMovies({ repo: w.repo, tmdb: fresh, now: new Date('2026-12-02T12:00:00Z') }, { mode: 'full', maxPages: 2 });
  assert.equal(s.imported, 1);
  const added = w.repo.movies.find((x) => x.tmdbId === 9001)!;
  assert.equal(added.category, 'Action & Adventure');
  assert.equal(added.releaseStatus, 'scheduled');
});
