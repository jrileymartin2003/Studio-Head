import './curatedOnly';
import assert from 'node:assert/strict';
import test from 'node:test';
import { ENTRIES, directorsOf, genresOf, hasDirector, hasGenre, splitDirectors } from '../src/lib/games/facts';
import type { Entry } from '../src/lib/games/facts';
import { compare } from '../src/lib/games/guess';
import { promptFromParts, whyNot } from '../src/lib/games/rare';
import { allGenres, toRecord } from '../src/server/filmData';

const film = (extra: Partial<Entry>): Entry => ({ id: 9999, title: 'Test Film', year: 2001, cast: ['A', 'B', 'C'], studio: 'Universal', gross: 100, director: 'Someone', genre: 'Thriller', ...extra });

test('combined director credits split into the people who made the film', () => {
  assert.deepEqual(splitDirectors('Joel and Ethan Coen'), ['Joel Coen', 'Ethan Coen']);
  assert.deepEqual(splitDirectors('Joe and Anthony Russo'), ['Joe Russo', 'Anthony Russo']);
  assert.deepEqual(splitDirectors('Glenn Ficarra and John Requa'), ['Glenn Ficarra', 'John Requa']);
  assert.deepEqual(splitDirectors('The Wachowskis'), ['Lana Wachowski', 'Lilly Wachowski']);
  assert.deepEqual(splitDirectors('Christopher Nolan'), ['Christopher Nolan']);
});

test('Deep Cut accepts every director of a co-directed film, not just the first', () => {
  const nc = ENTRIES.find((e) => e.title === 'No Country for Old Men')!;
  assert.ok(directorsOf(nc).includes('Ethan Coen'));
  for (const d of ['Joel Coen', 'Ethan Coen']) assert.ok(promptFromParts({ dir: d }).test(nc), `directed by ${d}`);
  assert.ok(!promptFromParts({ dir: 'Steven Spielberg' }).test(nc));
  const live = film({ director: 'Anthony Russo', directors: ['Anthony Russo', 'Joe Russo'] });
  assert.ok(promptFromParts({ dir: 'Joe Russo' }).test(live));
  assert.ok(hasDirector(live, 'joe russo'), 'case and accents do not matter');
});

test('Deep Cut accepts any genre the film has, not only the main one', () => {
  const crime = film({ genre: 'Thriller', genres: ['Thriller', 'Comedy', 'Drama'] });
  assert.deepEqual(genresOf(crime), ['Thriller', 'Comedy', 'Drama']);
  for (const g of ['Thriller', 'Comedy', 'Drama']) assert.ok(promptFromParts({ g }).test(crime), g);
  assert.ok(!promptFromParts({ g: 'Horror' }).test(crime));
  assert.ok(promptFromParts({ g: 'Comedy', dir: 'Someone' }).test(crime), 'genre and director prompts combine');
  assert.ok(hasGenre(crime, 'Comedy') && !hasGenre(film({}), 'Comedy'));
  assert.match(whyNot(crime), /Thriller\/Comedy\/Drama/);
});

test('TMDB records keep every mapped genre and every director', () => {
  assert.deepEqual(allGenres(['Animation', 'Adventure', 'Science Fiction', 'Family']), ['Comedy', 'Action', 'Sci-Fi']);
  assert.deepEqual(allGenres(['Western']), ['Action']);
  assert.deepEqual(allGenres([]), ['Drama']);
  const rec = toRecord({
    title: 'Spider-Verse', release_date: '2018-12-14', revenue: 375e6, genres: [{ name: 'Animation' }, { name: 'Action' }, { name: 'Science Fiction' }],
    production_companies: [{ name: 'Sony Pictures Animation' }],
    credits: { cast: [{ name: 'A', order: 0 }, { name: 'B', order: 1 }, { name: 'C', order: 2 }], crew: [{ name: 'Bob Persichetti', job: 'Director' }, { name: 'Peter Ramsey', job: 'Director' }, { name: 'Rodney Rothman', job: 'Director' }, { name: 'Someone', job: 'Writer' }] },
  })!;
  assert.equal(rec.genre, 'Comedy');
  assert.deepEqual(rec.genres, ['Comedy', 'Action', 'Sci-Fi']);
  assert.deepEqual(rec.directors, ['Bob Persichetti', 'Peter Ramsey', 'Rodney Rothman']);
  const single = toRecord({ title: 'Solo', release_date: '2000-01-01', revenue: 5e6, genres: [{ name: 'Drama' }], credits: { cast: [{ name: 'A', order: 0 }, { name: 'B', order: 1 }, { name: 'C', order: 2 }], crew: [{ name: 'One', job: 'Director' }] } })!;
  assert.equal(single.genres, undefined);
  assert.equal(single.directors, undefined, 'saved only when there is more than the main one');
});

test('Guess Who counts a shared secondary genre as close and a shared co-director as right', () => {
  const secret = film({ genre: 'Thriller', genres: ['Thriller', 'Comedy'], director: 'Joel Coen', directors: ['Joel Coen', 'Ethan Coen'] });
  const verdict = (g: Entry, label: string) => compare(g, secret).cells.find((c) => c.label === label)!.verdict;
  assert.equal(verdict(film({ genre: 'Comedy' }), 'Genre'), 'close');
  assert.equal(verdict(film({ genre: 'Thriller' }), 'Genre'), 'right');
  assert.equal(verdict(film({ genre: 'Horror' }), 'Genre'), 'wrong');
  assert.equal(verdict(film({ director: 'Ethan Coen' }), 'Director'), 'right');
  assert.equal(verdict(film({ director: 'Joel and Ethan Coen' }), 'Director'), 'right');
  assert.equal(verdict(film({ director: 'Nobody' }), 'Director'), 'wrong');
});
