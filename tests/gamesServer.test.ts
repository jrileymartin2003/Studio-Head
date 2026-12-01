import assert from 'node:assert/strict';
import test from 'node:test';
import { clearGameCaches, personProfile, posterFor } from '../src/server/games';

const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200 });
const env = { tmdbToken: 't' };

test('person profile: exact name wins, photo url built, films are real roles by votes', async () => {
  clearGameCaches();
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    if (url.includes('/search/person')) return json({ results: [{ id: 1, name: 'Emily Blunt Fan', popularity: 99 }, { id: 2, name: 'Emily Blunt', profile_path: '/e.jpg', popularity: 5 }] });
    if (url.includes('/person/2/movie_credits')) return json({ cast: [
      { id: 10, title: 'Low Votes', release_date: '2010-01-01', poster_path: '/a.jpg', vote_count: 5 },
      { id: 11, title: 'A Quiet Place', release_date: '2018-04-01', poster_path: '/b.jpg', vote_count: 9000, genre_ids: [27] },
      { id: 12, title: 'Behind the Scenes', release_date: '2019-01-01', poster_path: '/c.jpg', vote_count: 99999, character: 'Herself' },
      { id: 13, title: 'No Poster', release_date: '2019-01-01', poster_path: null, vote_count: 50000 },
    ] });
    throw new Error('unexpected ' + url);
  }) as unknown as typeof fetch;
  const p = await personProfile('Emily Blunt', true, env, f);
  assert.equal(p!.photo, 'https://image.tmdb.org/t/p/w185/e.jpg');
  assert.deepEqual(p!.films.map((m) => m.title), ['A Quiet Place', 'Low Votes']);
  assert.equal(p!.films[0].key, 'tmdb:11');
  const n = calls.length;
  await personProfile('emily blunt', true, env, f); // cached
  assert.equal(calls.length, n);
  await personProfile('Emily Blunt', false, env, f); // photo-only reuses the full result
  assert.equal(calls.length, n);
});

test('person profile: no token, no match and TMDB errors all give null, never throw', async () => {
  clearGameCaches();
  assert.equal(await personProfile('X Y', true, {}, (async () => { throw new Error('no network'); }) as unknown as typeof fetch), null);
  assert.equal(await personProfile('Nobody', false, env, (async () => json({ results: [] })) as unknown as typeof fetch), null);
  assert.equal(await personProfile('Boom', false, env, (async () => { throw new Error('down'); }) as unknown as typeof fetch), null);
  assert.equal(await personProfile('', true, env), null);
});

test('poster lookup', async () => {
  clearGameCaches();
  const f = (async (url: string) => (url.includes('/search/movie') ? json({ results: [{ id: 1, title: 'Heat', release_date: '1995-12-15', poster_path: '/heat.jpg' }] }) : json({}))) as unknown as typeof fetch;
  assert.equal(await posterFor('Heat', '1995', env, f), '/heat.jpg');
  assert.equal(await posterFor('Heat', '1995', {}, f), null);
});

import { movieFor } from '../src/server/games';
test('movieFor returns the full record the watchlist needs', async () => {
  clearGameCaches();
  const f = (async () => json({ results: [{ id: 5, title: 'Heat', release_date: '1995-12-15', poster_path: '/h.jpg', genre_ids: [80] }] })) as unknown as typeof fetch;
  const m = await movieFor('Heat', '1995', env, f);
  assert.equal(m!.key, 'tmdb:5'); assert.equal(m!.year, '1995'); assert.equal(m!.posterPath, '/h.jpg');
  assert.equal(await movieFor('Heat', '1995', {}, f), null);
});

import { fillPosters } from '../src/server/devPosterFill';
test('poster fill: looks up only missing titles, retries without year, skips failures', async () => {
  const posters: Record<string, string> = { Have: '/have.jpg' };
  const calls: string[] = [];
  const lookup = async (t: string, y: string) => { calls.push(`${t}|${y}`); if (t === 'Boom') throw new Error('x'); return t === 'NoYear' && y ? null : `/${t}.jpg`; };
  const n = await fillPosters([{ t: 'Have', d: '2026-01-01' }, { t: 'New', d: '2026-02-02' }, { t: 'NoYear', d: '2026-03-03' }, { t: 'Boom', d: '2026-04-04' }], posters, lookup, { concurrency: 2, deadlineMs: 2000 });
  assert.equal(n, 2);
  assert.deepEqual(posters, { Have: '/have.jpg', New: '/New.jpg', NoYear: '/NoYear.jpg' });
  assert.ok(!calls.some((c) => c.startsWith('Have')));
  assert.ok(calls.includes('NoYear|') );
});
