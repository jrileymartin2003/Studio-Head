import assert from 'node:assert/strict';
import test from 'node:test';
import { ManualBoxOfficeProvider, ManualReviewProvider, parseAudienceValue, parseBoxOfficeCsv } from '../src/lib/providers';
import { createTmdbClient, imageUrl, normalizeDetails, pickTrailerKey, pickUsTheatricalDate, type TmdbRawDetails } from '../src/lib/tmdb';
import { classifyCategory, projectOpeningWw } from '../src/lib/category';
import { MemoryRepo } from '../src/server/memoryRepo';

const raw: TmdbRawDetails = {
  id: 42, title: 'Test Film', overview: 'o', status: 'Post Production', release_date: '2026-12-18', poster_path: '/p.jpg', budget: 90_000_000,
  genres: [{ id: 1, name: 'Action' }], production_companies: [{ name: 'Acme Pictures' }],
  credits: { cast: [{ name: 'B', order: 2 }, { name: 'A', order: 0, character: 'Hero' }] },
  videos: { results: [{ key: 'old', site: 'YouTube', type: 'Teaser' }, { key: 'fan', site: 'YouTube', type: 'Trailer' }, { key: 'official', site: 'YouTube', type: 'Trailer', official: true }, { key: 'v', site: 'Vimeo', type: 'Trailer' }] },
  release_dates: { results: [
    { iso_3166_1: 'GB', release_dates: [{ type: 3, release_date: '2026-12-10T00:00:00.000Z' }] },
    { iso_3166_1: 'US', release_dates: [{ type: 1, release_date: '2026-12-01T00:00:00.000Z' }, { type: 3, release_date: '2026-12-19T00:00:00.000Z' }, { type: 3, release_date: '2026-12-17T00:00:00.000Z' }] },
  ] },
};

test('normalizeDetails picks the earliest US theatrical date, official trailer, ordered cast', () => {
  const m = normalizeDetails(raw);
  assert.equal(m.releaseDate, '2026-12-17');
  assert.equal(m.trailerKey, 'official');
  assert.deepEqual(m.cast.map((c) => c.name), ['A', 'B']);
  assert.equal(m.studio, 'Acme Pictures');
  assert.equal(m.budget, 90_000_000);
  assert.equal(m.listed, true);
  assert.equal(normalizeDetails({ ...raw, status: 'Canceled' }).listed, false);
  assert.equal(pickUsTheatricalDate({ ...raw, release_dates: undefined }), '2026-12-18');
  assert.equal(pickTrailerKey({ id: 1, title: 'x' }), null);
  assert.equal(imageUrl('/p.jpg', 'w342'), 'https://image.tmdb.org/t/p/w342/p.jpg');
  assert.equal(imageUrl(null), null);
});

function fakeFetch(statuses: Array<{ status: number; body?: unknown; retryAfter?: string }>) {
  const calls: string[] = [];
  const impl = (async (url: URL | string, init?: RequestInit) => {
    calls.push(String(url));
    assert.match(String((init?.headers as Record<string, string>).Authorization), /^Bearer tok$/);
    const next = statuses.shift()!;
    return new Response(next.body === undefined ? null : JSON.stringify(next.body), { status: next.status, headers: next.retryAfter ? { 'retry-after': next.retryAfter } : {} });
  }) as typeof fetch;
  return { impl, calls };
}

test('TMDB client retries 429 honoring Retry-After, backs off on 5xx, and returns null on 404', async () => {
  const waits: number[] = [];
  const f = fakeFetch([{ status: 429, retryAfter: '2' }, { status: 503 }, { status: 200, body: raw }]);
  const c = createTmdbClient({ token: 'tok', fetchImpl: f.impl, sleep: async (ms) => void waits.push(ms) });
  const m = await c.getMovieDetails(42);
  assert.equal(m?.tmdbId, 42);
  assert.deepEqual(waits, [2000, 1000]); // Retry-After 2s, then exponential backoff for attempt 1
  assert.equal(f.calls.length, 3);
  assert.match(f.calls[0], /append_to_response=credits%2Cvideos%2Crelease_dates/);

  const gone = createTmdbClient({ token: 'tok', fetchImpl: fakeFetch([{ status: 404 }]).impl, sleep: async () => {} });
  assert.equal(await gone.getMovieDetails(1), null);

  const down = createTmdbClient({ token: 'tok', fetchImpl: fakeFetch(Array(3).fill({ status: 500 })).impl, sleep: async () => {}, maxRetries: 2 });
  await assert.rejects(() => down.getMovieDetails(1), /failed with 500/);
});

test('TMDB discover builds a US theatrical query', async () => {
  const f = fakeFetch([{ status: 200, body: { results: [{ id: 1, title: 'A' }], total_pages: 3 } }]);
  const c = createTmdbClient({ token: 'tok', fetchImpl: f.impl });
  const page = await c.discoverUpcoming({ from: '2026-12-01', to: '2027-01-01', page: 2 });
  assert.deepEqual([page.results.length, page.totalPages], [1, 3]);
  const u = new URL(f.calls[0]);
  assert.equal(u.searchParams.get('region'), 'US');
  assert.equal(u.searchParams.get('with_release_type'), '3');
  assert.equal(u.searchParams.get('page'), '2');
});

test('manual providers map staged CSV rows to movies; CSV parsing validates input', async () => {
  const csv = 'tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final\n100,2026-12-18,120000000,160000000,,final\n101,2026-12-18,5000000,5000000,2000000,0\n';
  const rows = parseBoxOfficeCsv(csv);
  assert.deepEqual(rows[0], { tmdbId: 100, weekendStart: '2026-12-18', wwWeekend: 120_000_000, wwCumulative: 160_000_000, domCumulative: null, isFinal: true });
  assert.equal(rows[1].isFinal, false);
  assert.throws(() => parseBoxOfficeCsv('tmdb_id,weekend_start\n1,2026-12-18'), /missing column/);
  assert.throws(() => parseBoxOfficeCsv('tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final\n1,2026-12-18,abc,1,1,1'), /not a number/);

  const repo = new MemoryRepo();
  await repo.upsertBoxOfficeInputs(rows);
  await repo.upsertReviewInputs([{ tmdbId: 100, criticsPct: 88, audiencePct: 91, audienceSource: 'rt' }]);
  const movies = [{ id: 'mv-100', tmdbId: 100, releaseDate: '2026-12-18' }];
  const bo = await new ManualBoxOfficeProvider(repo).getWeekend({ weekendStart: '2026-12-18', movies });
  assert.equal(bo.length, 1);
  assert.deepEqual([bo[0].movieId, bo[0].wwCumulative, bo[0].isFinal], ['mv-100', 160_000_000, true]);
  const rv = await new ManualReviewProvider(repo).getReviews({ movies });
  assert.deepEqual([rv[0].criticsPct, rv[0].audiencePct], [88, 91]);
  assert.deepEqual(parseAudienceValue('A-'), { pct: 88, source: 'cinemascore' });
  assert.deepEqual(parseAudienceValue('91'), { pct: 91, source: 'rt' });
  assert.deepEqual(parseAudienceValue(''), { pct: null, source: null });
});

test('genre grouping and projection placeholders', () => {
  assert.equal(classifyCategory(150_000_000, ['Action']), 'Action & Adventure');
  assert.equal(classifyCategory(10_000_000, ['Horror']), 'Horror & Thriller');
  assert.equal(classifyCategory(30_000_000, ['Drama']), 'Drama');
  assert.equal(classifyCategory(null, ['Science Fiction', 'Action']), 'Sci-Fi & Fantasy');
  assert.equal(classifyCategory(null, ['Animation', 'Family']), 'Comedy');
  assert.equal(classifyCategory(null, ['Genre TBC']), 'Other');
  assert.equal(classifyCategory(null, []), 'Other');
  assert.equal(projectOpeningWw(100_000_000, 'Action & Adventure'), 120_000_000);
  assert.ok(projectOpeningWw(null, 'Other') >= 3_000_000);
});
