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

import { buildFilmData, oneGenre, parentStudio, toRecord } from '../src/server/filmData';
test('film data: studio and genre mapping, and records need everything the games use', () => {
  assert.equal(parentStudio(['Heyday Films', 'Warner Bros. Pictures']), 'Warner Bros.');
  assert.equal(parentStudio(['Marvel Studios']), 'Disney');
  assert.equal(parentStudio(['Some Indie Co']), 'Some Indie Co');
  assert.equal(parentStudio([]), 'Independent');
  assert.equal(oneGenre(['Adventure', 'Drama']), 'Action');
  assert.equal(oneGenre(['Crime', 'Drama']), 'Thriller');
  assert.equal(oneGenre(['TV Movie']), 'Drama');
  const ok = { title: 'Heat', release_date: '1995-12-15', revenue: 187_436_818, genres: [{ name: 'Crime' }], production_companies: [{ name: 'Warner Bros. Pictures' }],
    credits: { cast: [{ name: 'Robert De Niro', order: 1 }, { name: 'Al Pacino', order: 0 }, { name: 'Val Kilmer', order: 2 }, { name: 'Al Pacino', order: 5 }], crew: [{ name: 'Michael Mann', job: 'Director' }] } };
  assert.deepEqual(toRecord(ok), { title: 'Heat', year: 1995, cast: ['Al Pacino', 'Robert De Niro', 'Val Kilmer'], studio: 'Warner Bros.', gross: 187, director: 'Michael Mann', genre: 'Thriller' });
  assert.equal(toRecord({ ...ok, revenue: 0 }), null);
  assert.equal(toRecord({ ...ok, credits: { ...ok.credits, crew: [] } }), null);
});
test('film data: pages through discover, dedupes titles, keeps vote order, skips failures', async () => {
  const detail = (id: number) => ({ title: id === 3 ? 'Movie 1' : `Movie ${id}`, release_date: '2000-01-01', revenue: 5e7, genres: [{ name: 'Drama' }], production_companies: [],
    credits: { cast: ['A', 'B', 'C'].map((n, i) => ({ name: `${n}${id}`, order: i })), crew: [{ name: 'Dir', job: 'Director' }] } });
  const f = (async (url: string) => {
    if (url.includes('/discover/movie')) return json({ results: url.includes(`primary_release_year=${new Date().getFullYear()}`) && url.includes('page=1') ? [{ id: 1, vote_count: 900 }, { id: 2, vote_count: 800 }, { id: 3, vote_count: 700 }, { id: 4, vote_count: 600 }] : [], total_pages: 1 });
    const id = Number(/\/movie\/(\d+)/.exec(url)![1]);
    if (id === 4) return new Response('nope', { status: 404 });
    return json(detail(id));
  }) as unknown as typeof fetch;
  const out = await buildFilmData('t', { want: 10, fetchFn: f });
  assert.deepEqual(out.map((r) => r.title), ['Movie 1', 'Movie 2']); // id 3 duplicates a title, id 4 failed
});
