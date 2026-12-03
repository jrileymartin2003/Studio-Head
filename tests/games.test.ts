import './curatedOnly';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTORS, castMatches, checkFilm, checkFilmObject, dailyPuzzle, findFilm, filmsWith, grade, mergeCast, practicePuzzle, shareText, shortest } from '../src/lib/games/connect';
import { dateKey, hash, rng, streak, type GameLog } from '../src/lib/games/daily';
import { FILMS } from '../src/lib/games/films';
import { fold } from '../src/lib/games/connect';

test('film table is clean: unique titles, real years, sensible casts', () => {
  assert.ok(FILMS.length >= 120);
  assert.equal(new Set(FILMS.map((f) => f.title)).size, FILMS.length);
  for (const f of FILMS) {
    assert.ok(f.year >= 1970 && f.year <= 2025, f.title);
    assert.ok(f.cast.length >= 2, f.title);
    assert.equal(new Set(f.cast).size, f.cast.length, `${f.title} lists someone twice`);
  }
});

test('shortest path: shared film is 1, accents and case do not matter', () => {
  assert.equal(shortest('Christian Bale', 'Heath Ledger')!.films, 1);
  assert.equal(shortest('christian bale', 'HEATH LEDGER')!.films, 1);
  assert.equal(shortest('Penelope Cruz', 'Tom Hanks'), null);
  const s = shortest('Heath Ledger', 'Tom Hanks')!;
  assert.ok(s.films >= 2);
  assert.equal(s.path.at(-1)!.actor, 'Tom Hanks');
  // every hop of the path really is a shared film
  let cur = 'Heath Ledger';
  for (const step of s.path) { assert.ok(step.film.cast.includes(cur) && step.film.cast.includes(step.actor)); cur = step.actor; }
});

test('the whole table is one connected web (every actor can reach every other)', () => {
  const hub = 'Tom Hanks';
  for (const a of ACTORS) assert.ok(shortest(hub, a), `${a} is stranded`);
});

test('daily puzzles are stable per date, solvable, and harder at the weekend', () => {
  assert.deepEqual(dailyPuzzle('2026-12-01'), dailyPuzzle('2026-12-01'));
  const days = ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-06'];
  for (const d of days) { const p = dailyPuzzle(d); assert.notEqual(p.from, p.to); assert.equal(p.par, shortest(p.from, p.to)!.films); assert.ok(p.par >= 2); }
  assert.equal(dailyPuzzle('2026-12-01').par, 2); // Tuesday
  assert.equal(dailyPuzzle('2026-12-05').par, 3); // Saturday: medium never goes past three moves
  for (let i = 1; i <= 60; i++) { const p = dailyPuzzle(`2027-01-${String(i % 28 + 1).padStart(2, '0')}`); assert.ok(shortest(p.from, p.to)); }
  assert.notDeepEqual(practicePuzzle('a'), practicePuzzle('zzz'));
});

test('film checks', () => {
  assert.equal(checkFilm('Tom Hanks', 'cast away', 'Helen Hunt').ok, true);
  const win = checkFilm('Tom Hanks', 'Forrest Gump', 'Gary Sinise');
  assert.ok(win.ok && win.done);
  const mid = checkFilm('Tom Hanks', 'Forrest Gump', 'Brad Pitt');
  assert.ok(mid.ok && !mid.done);
  assert.equal(checkFilm('Tom Hanks', 'Fight Club', 'Brad Pitt').ok, false);
  assert.equal(checkFilm('Tom Hanks', 'Not A Real Movie', 'Brad Pitt').ok, false);
  assert.ok(filmsWith('Tom Hanks').length >= 5);
});

test('grades and share text', () => {
  assert.equal(grade(2, 2, true), 'perfect');
  assert.equal(grade(1, 2, true), 'perfect');
  assert.equal(grade(3, 2, true), 'great');
  assert.equal(grade(5, 2, true), 'made-it');
  assert.equal(grade(6, 2, false), 'lost');
  const t = shareText({ from: 'A', to: 'B', par: 2, id: 'x' }, 3, true, 1, '2026-12-01');
  assert.match(t, /🎬🎬🎬🏆 3 films \(par 2\) · 1 hint/);
});

test('streaks count consecutive wins and survive an unplayed today', () => {
  const w = { won: true, score: 2, par: 2, hints: 0 };
  const log: GameLog = { '2026-11-28': w, '2026-11-29': w, '2026-11-30': w, '2026-11-20': w, '2026-11-21': w };
  assert.deepEqual(streak(log, '2026-12-01'), { current: 3, best: 3 }); // today not played yet
  log['2026-12-01'] = w;
  assert.deepEqual(streak(log, '2026-12-01'), { current: 4, best: 4 });
  log['2026-11-29'] = { ...w, won: false };
  assert.deepEqual(streak(log, '2026-12-01'), { current: 2, best: 2 });
  assert.deepEqual(streak({}, '2026-12-01'), { current: 0, best: 0 });
  assert.equal(dateKey(new Date(2026, 0, 5)), '2026-01-05');
  assert.equal(hash('a'), hash('a'));
  assert.ok(rng(1)() >= 0);
});

import { ENTRIES, entryByTitle } from '../src/lib/games/facts';
import { MAX_GUESSES, compare, dailyFilm, guessShare } from '../src/lib/games/guess';
import { MAX_PICK, MIN_PICK, POOL, WIN_PCT, bestCombo, dailyRound, makeRound, score } from '../src/lib/games/blackjack';
import { MAX_ZOOM_GUESSES, ZOOMS, dailyZoom, zoomShare } from '../src/lib/games/zoom';

test('facts cover every film with sane values', () => {
  assert.equal(ENTRIES.length, FILMS.length);
  for (const e of ENTRIES) { assert.ok(e.gross > 0 && e.gross < 3000, e.title); assert.ok(e.studio && e.director, e.title); }
});

test('guess who: feedback per attribute, stable daily film', () => {
  assert.equal(dailyFilm('2026-12-01').id, dailyFilm('2026-12-01').id);
  const a = entryByTitle('The Dark Knight')!, b = entryByTitle('Batman Begins')!;
  const r = compare(b, a);
  assert.equal(r.correct, false);
  const by = Object.fromEntries(r.cells.map((c) => [c.label, c]));
  assert.equal(by.Year.verdict, 'close'); assert.equal(by.Year.dir, 'up');
  assert.equal(by.Studio.verdict, 'right'); assert.equal(by.Director.verdict, 'right'); assert.equal(by.Genre.verdict, 'right');
  assert.equal(by.Gross.dir, 'up'); assert.equal(by.Cast.verdict, 'right'); // same lead
  assert.equal(compare(entryByTitle('Inception')!, a).cells.find((c) => c.label === 'Cast')!.verdict, 'close'); // shares Michael Caine, not the lead
  const same = compare(a, a);
  assert.ok(same.correct && same.cells.every((c) => c.verdict === 'right' && c.dir === null));
  const far = compare(entryByTitle('Titanic')!, entryByTitle('The Shawshank Redemption')!);
  assert.equal(far.cells.find((c) => c.label === 'Gross')!.dir, 'down');
  assert.match(guessShare([r.cells], false, '2026-12-01'), /X\/8\n/);
  assert.ok(MAX_GUESSES >= 6);
});

test('blackjack: every daily round is fair and scoring is right', () => {
  for (let i = 1; i <= 40; i++) {
    const key = `2027-02-${String(i % 28 + 1).padStart(2, '0')}-${i}`;
    const round = dailyRound(key);
    assert.equal(round.pool.length, POOL);
    assert.equal(new Set(round.pool.map((e) => e.id)).size, POOL);
    assert.ok(round.best.total <= round.limit && round.best.total * 100 >= round.limit * WIN_PCT);
    assert.ok(round.best.ids.length >= MIN_PICK && round.best.ids.length <= MAX_PICK);
  }
  assert.deepEqual(dailyRound('2026-12-01').limit, dailyRound('2026-12-01').limit);
  const round = makeRound('t');
  const best = round.best.ids.map((id) => round.pool.find((e) => e.id === id)!);
  const o = score(best, round);
  assert.ok(o.kind === 'ok' && o.perfect && o.win);
  assert.equal(score(best.slice(0, 2), round).kind, 'invalid');
  const rich = [...round.pool].sort((a, b) => b.gross - a.gross).slice(0, MAX_PICK);
  if (rich.reduce((s, e) => s + e.gross, 0) > round.limit) assert.equal(score(rich, round).kind, 'bust');
  assert.deepEqual(bestCombo(round.pool, 1), { ids: [], total: 0 });
});

test('poster zoom: stable pick, crop stays inside the poster, zooms out to the full poster', () => {
  assert.equal(dailyZoom('2026-12-01').film.id, dailyZoom('2026-12-01').film.id);
  for (let i = 0; i < 50; i++) { const z = dailyZoom(`k${i}`); assert.ok(z.fx >= 25 && z.fx <= 75 && z.fy >= 20 && z.fy <= 75); }
  assert.equal(ZOOMS.length, MAX_ZOOM_GUESSES); assert.equal(ZOOMS.at(-1), 1);
  assert.deepEqual([...ZOOMS].sort((a, b) => b - a), ZOOMS);
  assert.match(zoomShare(true, 3, 'k'), /🔍🔍🎯 3\/5/);
});

test('typed co-stars: cast matching ignores accents and case, skips used actors, and merged casts keep order without duplicates', () => {
  const cast = ['Léa Seydoux', 'Daniel Craig', 'Ana de Armas', 'Rami Malek'];
  assert.deepEqual(castMatches(cast, 'lea'), ['Léa Seydoux']);
  assert.deepEqual(castMatches(cast, 'ar'), ['Ana de Armas']);
  assert.deepEqual(castMatches(['Mary Jo', 'Jo Mary'], 'jo'), ['Jo Mary', 'Mary Jo']); // starts-with first
  assert.deepEqual(castMatches(cast, 'daniel', ['daniel craig']), []);
  assert.deepEqual(castMatches(cast, ''), []);
  assert.deepEqual(mergeCast(['A B', 'C D'], ['c d', 'E F', 'A B', 'G H']), ['A B', 'C D', 'E F', 'G H']);
  assert.equal(mergeCast(['A'], Array.from({ length: 50 }, (_, i) => `N${i}`), 20).length, 20);
  const heat = findFilm('Skyfall')!;
  const ok = checkFilmObject('Daniel Craig', { ...heat, cast: mergeCast(heat.cast, ['Albert Finney']) }, 'Albert Finney');
  assert.equal(ok.ok && ok.done, true);
  const no = checkFilmObject('Tom Hanks', heat, 'Daniel Craig');
  assert.equal(no.ok, false);
});

import { sameFilm } from '../src/lib/games/guess';
test('sameFilm matches a live-search pick to a built-in film by title and year', () => {
  assert.equal(sameFilm({ id: -949, title: 'Heat', year: 1995 }, { id: 3, title: 'heat', year: 1995 }), true);
  assert.equal(sameFilm({ id: -1, title: 'Heat', year: 2013 }, { id: 3, title: 'Heat', year: 1995 }), false);
  assert.equal(sameFilm({ id: 3, title: 'X', year: 1 }, { id: 3, title: 'Y', year: 2 }), true);
});

test('rarity: a film with no gross on record counts as obscure, not as an error', () => { assert.equal(rarity(0), 90); assert.equal(rarity(NaN), 90); });

import { LEVELS, levelTag, logName, seedFor } from '../src/lib/games/level';
import { poolFor, STAR_ENTRIES, DEEP_ENTRIES } from '../src/lib/games/facts';
import { dailyPrompts, practicePrompts, rarity, tierOf, totalOf, rankOf, rareShare, answersFor, extremes, ROUNDS } from '../src/lib/games/rare';
import { maxGuesses, practiceFilm } from '../src/lib/games/guess';
import { winPct, poolSize } from '../src/lib/games/blackjack';
import { zoomsFor, zoomRound } from '../src/lib/games/zoom';

test('levels: medium keeps its old names and seeds, the others get their own log and seed', () => {
  assert.deepEqual(LEVELS.map((l) => l.id), ['easy', 'medium', 'cinephile']);
  assert.equal(logName('sixdegrees', 'medium'), 'sixdegrees');
  assert.equal(logName('sixdegrees', 'easy'), 'sixdegrees-easy');
  assert.equal(seedFor('daily:x', 'medium'), 'daily:x');
  assert.notEqual(seedFor('daily:x', 'cinephile'), 'daily:x');
  assert.equal(levelTag('medium'), '');
  assert.equal(levelTag('cinephile'), ' · Cinephile');
});

test('Six Degrees by level: easy is short, medium is two to three, cinephile is long, all solvable', () => {
  const days = Array.from({ length: 14 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);
  for (const d of days) {
    const e = dailyPuzzle(d, 'easy'), m = dailyPuzzle(d, 'medium'), c = dailyPuzzle(d, 'cinephile');
    for (const p of [e, m, c]) { assert.notEqual(p.from, p.to); assert.equal(p.par, shortest(p.from, p.to)!.films); }
    assert.ok(e.par <= 2, `easy ${d}`);
    assert.ok(m.par >= 2 && m.par <= 3, `medium ${d}`);
    assert.ok(c.par >= 3, `cinephile ${d}`);
  }
  assert.deepEqual(dailyPuzzle('2026-12-02', 'easy'), dailyPuzzle('2026-12-02', 'easy'));
  assert.deepEqual(dailyPuzzle('2026-12-01'), dailyPuzzle('2026-12-01', 'medium'));
});

test('easy puzzles use blockbuster stars: both ends appear in two or more top-grossing films', () => {
  const count = (a: string) => STAR_ENTRIES.filter((e) => e.cast.some((c) => fold(c) === fold(a))).length;
  for (let i = 1; i <= 20; i++) { const p = dailyPuzzle(`2027-02-${String(i).padStart(2, '0')}`, 'easy'); assert.ok(count(p.from) >= 2 && count(p.to) >= 2, `${p.from} / ${p.to}`); }
});

test('difficulty pools, guess limits, zoom steps and blackjack rules scale with level', () => {
  assert.ok(STAR_ENTRIES.length >= 40 && DEEP_ENTRIES.length >= 30);
  const stars = new Set(STAR_ENTRIES.map((e) => e.id));
  assert.ok(poolFor('easy').every((e) => stars.has(e.id)));
  assert.equal(poolFor('medium').length >= poolFor('easy').length, true);
  assert.deepEqual([maxGuesses('easy'), maxGuesses('medium'), maxGuesses('cinephile')], [10, 8, 6]);
  assert.ok(stars.has(practiceFilm('anything', 'easy').id));
  for (const l of ['easy', 'medium', 'cinephile'] as const) { const z = zoomsFor(l); assert.equal(z.length, MAX_ZOOM_GUESSES); assert.equal(z.at(-1), 1); assert.deepEqual([...z].sort((a, b) => b - a), z); }
  assert.ok(zoomsFor('easy')[0] < zoomsFor('medium')[0] && zoomsFor('medium')[0] < zoomsFor('cinephile')[0]);
  assert.ok(stars.has(zoomRound('a', 'easy').film.id));
  assert.deepEqual([winPct('easy'), winPct('medium'), winPct('cinephile')], [85, 90, 95]);
  assert.deepEqual([poolSize('easy'), poolSize('medium'), poolSize('cinephile')], [10, 12, 14]);
  for (const l of ['easy', 'medium', 'cinephile'] as const) {
    const r = makeRound(`lvl${l}`, l);
    assert.equal(r.pool.length, Math.min(poolSize(l), poolFor(l).length));
    assert.ok(r.best.total <= r.limit && r.best.total * 100 >= r.limit * winPct(l));
    assert.equal(score(r.pool.filter((e) => r.best.ids.includes(e.id)), r, l).kind, 'ok');
  }
});

test('Deep Cut: rarity falls as gross rises, tiers and ranks line up', () => {
  assert.equal(rarity(1), 100);
  assert.ok(rarity(10) > rarity(100) && rarity(100) > rarity(1000));
  assert.equal(rarity(2924), 0);
  assert.equal(tierOf(80).key, 'deep'); assert.equal(tierOf(60).key, 'gem'); assert.equal(tierOf(40).key, 'known'); assert.equal(tierOf(5).key, 'crowd');
  assert.equal(rankOf(450), 'Archivist'); assert.equal(rankOf(100), 'Mainstream');
  const answers = [{ prompt: 'a', title: 'X', points: 80 }, { prompt: 'b', title: null, points: 0 }];
  assert.equal(totalOf(answers), 80);
  assert.match(rareShare(answers, '2026-12-01', ' · Easy'), /Deep Cut · Easy · 2026-12-01\n💎⬛\n80 points/);
});

test('Deep Cut prompts: same for everyone, five distinct, each with known answers, harder levels are narrower', () => {
  for (const l of ['easy', 'medium', 'cinephile'] as const) {
    const a = dailyPrompts('2026-12-01', l), b = dailyPrompts('2026-12-01', l);
    assert.deepEqual(a.map((p) => p.text), b.map((p) => p.text));
    assert.equal(a.length, ROUNDS);
    assert.equal(new Set(a.map((p) => p.id)).size, ROUNDS);
    for (const p of a) { assert.ok(answersFor(p).length >= 2, `${l}: ${p.text}`); const x = extremes(p); assert.ok(x.common!.gross >= x.rarest!.gross); }
  }
  assert.notDeepEqual(dailyPrompts('2026-12-01', 'easy').map((p) => p.text), dailyPrompts('2026-12-02', 'easy').map((p) => p.text));
  assert.notDeepEqual(practicePrompts('a').map((p) => p.text), practicePrompts('zzz').map((p) => p.text));
  const avg = (l: 'easy' | 'cinephile') => { let n = 0, t = 0; for (let i = 1; i <= 10; i++) for (const p of dailyPrompts(`2027-03-${String(i).padStart(2, '0')}`, l)) { n++; t += answersFor(p).length; } return t / n; };
  assert.ok(avg('easy') > avg('cinephile'));
});

test('Deep Cut studio prompts name the studio, so "20th Century" is never mistaken for the era', () => {
  const texts = new Set<string>();
  for (let i = 1; i <= 40; i++) for (const p of dailyPrompts(`2027-04-${String(i % 28 + 1).padStart(2, '0')}x${i}`, 'easy')) texts.add(p.text);
  assert.ok([...texts].some((t) => /from the studio/.test(t)));
  assert.ok(![...texts].some((t) => /from 20th Century( |$)/.test(t)));
});

test('Deep Cut ladder: easy only asks about big studios, modern decades and megastars; cinephile may ask about anything', () => {
  const MAJORS = ['Warner Bros.', 'Universal', 'Paramount', 'Disney', 'Sony', '20th Century Fox'];
  let studios = 0, sawCinephileStudio = new Set<string>();
  for (let i = 1; i <= 60; i++) {
    const key = `2027-05-${String(i % 28 + 1).padStart(2, '0')}z${i}`;
    for (const p of dailyPrompts(key, 'easy')) {
      const m = p.text.match(/from the studio (.+)$/);
      if (m) { studios++; assert.ok(MAJORS.includes(m[1]), `easy asked about ${m[1]}`); }
      const d = p.text.match(/from the (\d{4})s/); if (d) assert.ok(Number(d[1]) >= 1980, p.text);
      assert.ok(!/directed by|released in/.test(p.text), p.text);
    }
    for (const p of dailyPrompts(key, 'cinephile')) { const m = p.text.match(/from the studio (.+)$/); if (m) sawCinephileStudio.add(m[1]); }
  }
  assert.ok(studios > 0);
  // medium never asks about a studio outside the well-known list either
  const known = new Set([...MAJORS, 'Lionsgate', 'A24', 'Focus Features', 'Fox Searchlight', 'MGM', 'Miramax']);
  for (let i = 1; i <= 40; i++) for (const p of dailyPrompts(`2027-06-${String(i % 28 + 1).padStart(2, '0')}m${i}`, 'medium')) { const m = p.text.match(/from the studio (.+)$/); if (m) assert.ok(known.has(m[1]), `medium asked about ${m[1]}`); }
});
