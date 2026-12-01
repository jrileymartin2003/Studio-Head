import assert from 'node:assert/strict';
import test from 'node:test';
import { buildTaste, catalogCandidates, genreAffinity, rankCandidates, sanitizeEntries } from '../src/lib/club';
import type { DiaryEntry } from '../src/lib/club';
import { applyClaudeReply, recommend, searchClub } from '../src/server/club';
import { CLUB_CATALOG } from '../src/server/clubCatalog';

const entry = (title: string, year: string, rating: number, genres: string[], extra: Partial<DiaryEntry> = {}): DiaryEntry => ({
  key: `cat:${title}`, tmdbId: null, title, year, posterPath: null, genres, overview: '', director: null, rating, watchedOn: '2026-11-01', note: '', loggedAt: 1, ...extra,
});
const diary = [
  entry('Alien', '1979', 5, ['Horror', 'Sci-Fi']), entry('Inception', '2010', 4.5, ['Sci-Fi', 'Action', 'Thriller']),
  entry('Barbie', '2023', 1.5, ['Comedy', 'Adventure', 'Fantasy']), entry('Get Out', '2017', 4, ['Horror', 'Mystery', 'Thriller']),
];

test('taste: loved genres rise, disliked genres sink', () => {
  const t = buildTaste(diary);
  assert.equal(t.rated, 4);
  assert.ok(t.genres[0].weight > 0 && ['Sci-Fi', 'Horror'].includes(t.genres[0].name));
  assert.ok(t.genres.find((g) => g.name === 'Comedy')!.weight < 0);
  assert.ok(genreAffinity(['Sci-Fi'], t) > 0 && genreAffinity(['Comedy'], t) < 0);
});

test('catalog recommendations skip seen films, favour liked genres and give a reason', () => {
  const recs = rankCandidates(catalogCandidates(diary, CLUB_CATALOG), diary, 12);
  assert.ok(recs.length >= 6);
  assert.ok(!recs.some((r) => r.title === 'Alien' || r.title === 'Inception' || r.title === 'Get Out'));
  assert.ok(recs.slice(0, 5).some((r) => r.genres.some((g) => ['Sci-Fi', 'Horror', 'Thriller'].includes(g))));
  assert.match(recs[0].why, /Because you rated/);
});

test('search falls back to the built-in list with no token and finds by title or director', async () => {
  const r = await searchClub('nolan', {});
  assert.equal(r.source, 'catalog');
  assert.ok(r.results.length >= 3 && r.results.every((m) => m.director === 'Christopher Nolan'));
  assert.equal((await searchClub('  ', {})).results.length, 0);
});

test('TMDB path: aggregates recommendations across your favourites, hides films you saw, then falls back on failure', async () => {
  const seeds = [entry('A', '2000', 5, ['Drama'], { key: 'tmdb:1', tmdbId: 1 }), entry('B', '2001', 4.5, ['Drama'], { key: 'tmdb:2', tmdbId: 2 }), entry('C', '2002', 4, ['Comedy'], { key: 'tmdb:3', tmdbId: 3 })];
  const calls: string[] = [];
  const fake = (async (url: string) => {
    calls.push(String(url));
    if (!String(url).includes('/recommendations')) return new Response('{}', { status: 200 }); // detail lookups for enrichment
    const id = String(url).match(/movie\/(\d+)\/recommendations/)![1];
    const items = id === '1' ? [{ id: 100, title: 'Shared', release_date: '2010-01-01', genre_ids: [18], vote_average: 8, vote_count: 900 }, { id: 2, title: 'B', release_date: '2001-01-01' }]
      : id === '2' ? [{ id: 100, title: 'Shared', release_date: '2010-01-01', genre_ids: [18] }, { id: 101, title: 'Only B', release_date: '2011-01-01', genre_ids: [18] }] : [{ id: 102, title: 'Funny', release_date: '2012-01-01', genre_ids: [35] }];
    return new Response(JSON.stringify({ results: items }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await recommend(seeds, { tmdbToken: 't' }, fake);
  assert.equal(r.engine, 'tmdb');
  assert.equal(calls.filter((u) => u.includes('/recommendations')).length, 3);
  assert.equal(r.recs[0].title, 'Shared');
  assert.ok(!r.recs.some((x) => x.title === 'B'));
  const broken = (async () => new Response('no', { status: 500 })) as unknown as typeof fetch;
  const fb = await recommend(seeds, { tmdbToken: 't' }, broken);
  assert.equal(fb.engine, 'catalog');
  assert.match(fb.note ?? '', /TMDB recommendations failed/);
});

test('Claude reply: only known ids are accepted, reasons are kept, bad replies throw', () => {
  const recs = rankCandidates(catalogCandidates(diary, CLUB_CATALOG), diary, 12);
  const [a, b, c] = recs;
  const out = applyClaudeReply(`Sure!\n[{"id":"${b.key}","why":"Because you loved Alien."},{"id":"nope","why":"x"},{"id":"${a.key}","why":"Great."},{"id":"${c.key}","why":"Fine."}]`, recs);
  assert.equal(out[0].key, b.key);
  assert.equal(out[0].why, 'Because you loved Alien.');
  assert.equal(out.length, recs.length);
  assert.throws(() => applyClaudeReply('no json here', recs));
  assert.throws(() => applyClaudeReply(`[{"id":"${a.key}","why":"only one"}]`, recs));
});

test('sanitizeEntries drops malformed entries and clamps fields', () => {
  const out = sanitizeEntries([{ key: 'k', title: 'T', rating: 4.3, genres: ['A', 5], note: 'x'.repeat(999) }, { key: '', title: 'bad', rating: 4 }, { key: 'z', title: 'Z', rating: 9 }, null]);
  assert.equal(out.length, 1);
  assert.equal(out[0].rating, 4.5);
  assert.deepEqual(out[0].genres, ['A']);
  assert.equal(out[0].note.length, 400);
});

import { topInsert, topMove } from '../src/lib/club';
import type { ClubMovie } from '../src/lib/club';
const mv = (t: string): ClubMovie => ({ key: t, tmdbId: null, title: t, year: '2000', posterPath: null, genres: [], overview: '' });

test('Top 10: inserting shifts films down, the eleventh bumps #10, moves swap neighbours, re-adding moves instead of duplicating', () => {
  let list: ClubMovie[] = [];
  for (const t of 'ABCDEFGHIJ') list = topInsert(list, mv(t), 99).list;
  assert.equal(list.map((m) => m.title).join(''), 'ABCDEFGHIJ');
  const r = topInsert(list, mv('Z'), 3);
  assert.equal(r.list.map((m) => m.title).join(''), 'ABZCDEFGHI');
  assert.equal(r.bumped?.title, 'J');
  const moved = topInsert(list, mv('F'), 1);
  assert.equal(moved.list.map((m) => m.title).join(''), 'FABCDEGHIJ');
  assert.equal(moved.bumped, null);
  assert.equal(topMove(list, 0, -1), list);
  assert.equal(topMove(list, 1, 1).map((m) => m.title).join(''), 'ACBDEFGHIJ');
});

import { compareDiaries, parseImport, slateTaste, studioToClub, tasteHint, yearStats, yearsOf } from '../src/lib/clubExtras';
import { matchTitle } from '../src/server/club';

test('year stats: counts, buckets, months, genres, best and lowest, unrated left out of the average', () => {
  const e = [
    entry('A', '2000', 5, ['Drama'], { watchedOn: '2026-01-10', where: 'Theater', director: 'X' }), entry('B', '2001', 4, ['Drama', 'Crime'], { watchedOn: '2026-01-20', rewatch: true, director: 'X' }),
    entry('C', '2002', 2, ['Comedy'], { watchedOn: '2026-03-02' }), entry('D', '2003', 3.5, ['Drama'], { watchedOn: '2026-03-05' }), entry('E', '2004', 0, ['Drama'], { watchedOn: '2026-03-06' }),
    entry('F', '1999', 4, ['Drama'], { watchedOn: '2025-12-31' }),
  ];
  const s = yearStats(e, '2026');
  assert.equal(s.count, 5); assert.equal(s.rated, 4);
  assert.equal(s.avg, (5 + 4 + 2 + 3.5) / 4);
  assert.equal(s.buckets[9], 1); assert.equal(s.buckets[3], 1); assert.equal(s.buckets[0], 0);
  assert.deepEqual(s.perMonth.slice(0, 4), [2, 0, 3, 0]); assert.equal(s.busiestMonth, 2);
  assert.equal(s.genres[0].name, 'Drama'); assert.equal(s.genres[0].count, 4);
  assert.equal(s.directors[0].name, 'X'); assert.equal(s.rewatches, 1); assert.equal(s.places.Theater, 1);
  assert.equal(s.best[0].title, 'A'); assert.equal(s.lowest?.title, 'C');
  assert.deepEqual(yearsOf(e), ['2026', '2025']);
});

test('compare: identical taste scores high, opposite taste low, and it lists what each loved that the other has not seen', () => {
  const mine = [entry('Alien', '1979', 5, ['Horror', 'Sci-Fi']), entry('Heat', '1995', 4, ['Crime']), entry('Barbie', '2023', 1, ['Comedy'])];
  const same = compareDiaries(mine, mine.map((m) => ({ ...m })));
  assert.ok(same.match! >= 95);
  const opp = [entry('Alien', '1979', 1, ['Horror', 'Sci-Fi']), entry('Barbie', '2023', 5, ['Comedy']), entry('Paddington', '2014', 5, ['Family', 'Comedy'])];
  const c = compareDiaries(mine, opp);
  assert.ok(c.match! < 40);
  assert.equal(c.shared.length, 2);
  assert.deepEqual(c.theyLoved.map((x) => x.title), ['Paddington']);
  assert.deepEqual(c.youLoved.map((x) => x.title), ['Heat']);
  assert.equal(compareDiaries([], opp).match, null);
});

test('import parser: Letterboxd CSV with quotes, and plain lists with years and bullets', () => {
  const csv = 'Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2026-05-01,"Everything Everywhere All at Once",2022,https://x,4.5,,,2026-04-30\n2026-05-02,"Hello, Dolly!",1969,https://y,,Yes,,2026-05-02';
  const r = parseImport(csv);
  assert.deepEqual(r[0], { title: 'Everything Everywhere All at Once', year: '2022', rating: 4.5, watchedOn: '2026-04-30', rewatch: undefined });
  assert.equal(r[1].title, 'Hello, Dolly!'); assert.equal(r[1].rewatch, true); assert.equal(r[1].rating, undefined);
  const plain = parseImport('1. Inception (2010)\n- Parasite, 2019\n\nCoco\n');
  assert.deepEqual(plain.map((x) => [x.title, x.year]), [['Inception', '2010'], ['Parasite', '2019'], ['Coco', undefined]]);
});

test('matchTitle finds a built-in film by exact title (and year), or null', async () => {
  assert.equal((await matchTitle('inception', '2010', {}))?.title, 'Inception');
  assert.equal((await matchTitle('Inception', '1999', {})), null);
  assert.equal(await matchTitle('Not a real film', undefined, {}), null);
});

test('taste hints and slate taste use genres you rate highly; studio films get studio keys', () => {
  const d = [entry('Alien', '1979', 5, ['Horror', 'Sci-Fi']), entry('Inception', '2010', 4.5, ['Sci-Fi', 'Action']), entry('Barbie', '2023', 1.5, ['Comedy']), entry('Get Out', '2017', 4, ['Horror'])];
  const t = buildTaste(d);
  assert.equal(tasteHint(['Sci-Fi'], t)?.fit, true);
  assert.equal(tasteHint(['Comedy'], t)?.fit, false);
  assert.equal(tasteHint(['Sci-Fi'], buildTaste(d.slice(0, 2))), null);
  const movie = (id: string, genres: string[]) => ({ id, tmdbId: 1, title: id, releaseDate: '2026-12-18', releaseStatus: 'scheduled', posterPath: null, genres, studio: null, category: 'Mid', budget: null, overview: null, cast: [{ name: 'Dir', character: 'Director', profilePath: null }], trailerKey: null }) as never;
  assert.equal(studioToClub(movie('m1', ['Sci-Fi'])).key, 'studio:m1');
  assert.equal(studioToClub(movie('m1', [])).director, 'Dir');
  const films = [{ movie: movie('m1', ['Sci-Fi']), criticsPct: 80 }, { movie: movie('m2', ['Comedy']), criticsPct: 60 }];
  const withMine = [...d, entry('m1', '2026', 4, ['Sci-Fi'], { key: 'studio:m1' })];
  const st = slateTaste(withMine, films)!;
  assert.equal(st.fit, 1); assert.equal(st.ratedCount, 1); assert.equal(st.myAvgPct, 80); assert.equal(st.criticsAvgPct, 80);
});

test('films with no watch date ("a while ago") stay out of every year but remain in the diary', () => {
  const e = [entry('Dated', '2000', 4, ['Drama'], { watchedOn: '2026-02-01' }), entry('Old', '1999', 5, ['Drama'], { watchedOn: '' }), entry('Older', '1998', 5, ['Drama'], { watchedOn: '' })];
  assert.deepEqual(yearsOf(e), ['2026']);
  const s = yearStats(e, '2026');
  assert.equal(s.count, 1); assert.equal(s.avg, 4);
  assert.equal(sanitizeEntries(e).length, 3);
  assert.equal(sanitizeEntries(e)[1].watchedOn, '');
});

// ---------- filters and TMDB details ----------
import { applyFilters, facets, fold, hasFilters, NO_FILTERS } from '../src/lib/clubFilters';
import { clearDetailCache, fetchDetails } from '../src/server/club';

const film = (key: string, over: Record<string, unknown> = {}) => ({ key, tmdbId: null, title: key, year: '2020', posterPath: null, genres: [] as string[], overview: '', ...over });

test('filters combine genre, actor, director and studio, ignoring case and accents', () => {
  const items = [
    film('a', { genres: ['Drama', 'Crime'], cast: ['Penélope Cruz', 'Javier Bardem'], director: 'Pedro Almodóvar', studio: 'El Deseo' }),
    film('b', { genres: ['Comedy'], cast: ['Jack Black'], director: 'Richard Linklater', studio: 'Paramount' }),
    film('c', { genres: ['Drama'] }), // not looked up yet
  ];
  assert.equal(fold('  Penélope   CRUZ '), 'penelope cruz');
  assert.equal(hasFilters(NO_FILTERS), false);
  assert.equal(applyFilters(items, NO_FILTERS).length, 3);
  assert.deepEqual(applyFilters(items, { ...NO_FILTERS, genre: 'drama' }).map((m) => m.key), ['a', 'c']);
  assert.deepEqual(applyFilters(items, { ...NO_FILTERS, actor: 'penelope' }).map((m) => m.key), ['a']);
  assert.deepEqual(applyFilters(items, { ...NO_FILTERS, director: 'LINK' }).map((m) => m.key), ['b']);
  assert.deepEqual(applyFilters(items, { ...NO_FILTERS, studio: 'para' }).map((m) => m.key), ['b']);
  assert.deepEqual(applyFilters(items, { genre: 'Drama', actor: 'bardem', director: '', studio: 'deseo' }).map((m) => m.key), ['a']);
  assert.deepEqual(applyFilters(items, { ...NO_FILTERS, actor: 'nobody' }), []);
  const f = facets(items);
  assert.deepEqual(f.genres, ['Comedy', 'Crime', 'Drama']);
  assert.ok(f.actors.includes('Jack Black'));
  assert.equal(f.withCredits, 2);
});

test('fetchDetails reads credits, caches, and skips failures', async () => {
  clearDetailCache();
  let calls = 0;
  const f = (async (url: string) => {
    calls++;
    const id = Number(/movie\/(\d+)/.exec(url)![1]);
    if (id === 3) return new Response('nope', { status: 404 });
    return new Response(JSON.stringify({
      genres: [{ name: 'Drama' }], production_companies: [{ name: `Studio ${id}` }],
      credits: { cast: [{ name: 'Second', order: 1 }, { name: 'First', order: 0 }], crew: [{ name: 'Someone', job: 'Producer' }, { name: `Dir ${id}`, job: 'Director' }] },
    }), { status: 200 });
  }) as unknown as typeof fetch;
  const env = { tmdbToken: 'x' };
  const a = await fetchDetails([1, 2, 3], env, f);
  assert.deepEqual(Object.keys(a).sort(), ['1', '2']);
  assert.deepEqual(a[1], { director: 'Dir 1', cast: ['First', 'Second'], studio: 'Studio 1', genres: ['Drama'] });
  const before = calls;
  await fetchDetails([1, 2], env, f);
  assert.equal(calls, before, 'cached ids are not fetched again');
  assert.deepEqual(await fetchDetails([1], {}, f), {}, 'no token, no lookups');
});

test('recommendations come back enriched with cast and studio, up to 30', async () => {
  clearDetailCache();
  const rated = (i: number, rating: number) => ({ ...film(`tmdb:${i}`, { tmdbId: i, genres: ['Drama'] }), rating, watchedOn: '2026-01-01', note: '', loggedAt: i });
  const entries = [rated(1, 5), rated(2, 4.5), rated(3, 4)];
  const f = (async (url: string) => {
    if (url.includes('/recommendations')) {
      return new Response(JSON.stringify({ results: Array.from({ length: 20 }, (_, i) => ({ id: 1000 + i + Number(/movie\/(\d+)/.exec(url)![1]) * 100, title: `Rec ${i}`, release_date: '2020-01-01', genre_ids: [18], vote_average: 7, vote_count: 900 })) }), { status: 200 });
    }
    return new Response(JSON.stringify({ genres: [{ name: 'Drama' }], production_companies: [{ name: 'A24' }], credits: { cast: [{ name: 'Some Actor', order: 0 }], crew: [{ name: 'Some Director', job: 'Director' }] } }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await recommend(entries, { tmdbToken: 't' }, f);
  assert.equal(r.engine, 'tmdb');
  assert.ok(r.recs.length > 12 && r.recs.length <= 30);
  assert.deepEqual(r.recs[0].cast, ['Some Actor']);
  assert.equal(r.recs[0].studio, 'A24');
  assert.equal(r.recs[0].director, 'Some Director');
});
