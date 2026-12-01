import assert from 'node:assert/strict';
import test from 'node:test';
import type { DiaryEntry } from '../src/lib/club';
import { buildShare, decodeShare, encodeShare, initials, normalizeUsername, sanitizeProfile, usernameError } from '../src/lib/profile';

const entry = (title: string, rating: number, genres: string[]): DiaryEntry => ({ key: title, tmdbId: null, title, year: '2020', posterPath: null, genres, overview: '', rating, watchedOn: '2026-01-01', note: '', loggedAt: 1 });
const TINY = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';

test('usernames: normalised and validated', () => {
  assert.equal(normalizeUsername('  @Takeo_M '), 'takeo_m');
  assert.equal(usernameError('takeo_m'), null);
  assert.ok(usernameError('ab'));
  assert.ok(usernameError('has space'));
  assert.ok(usernameError('x'.repeat(21)));
  assert.ok(usernameError('.dots'));
  assert.ok(usernameError('Admin'));
  assert.ok(usernameError('emoji😀name'));
});

test('sanitizeProfile trims, caps and rejects bad photos', () => {
  const p = sanitizeProfile({ username: '@Cine_Fan', displayName: '  ', bio: 'x'.repeat(500), photo: 'http://evil/x.png' })!;
  assert.equal(p.username, 'cine_fan');
  assert.equal(p.displayName, 'cine_fan');
  assert.equal(p.bio.length, 160);
  assert.equal(p.photo, null);
  assert.equal(sanitizeProfile({ username: 'no' }), null);
  assert.equal(sanitizeProfile({ username: 'okname', photo: TINY })!.photo, TINY);
  assert.equal(sanitizeProfile({ username: 'okname', photo: 'data:text/html;base64,AAAA' })!.photo, null);
});

test('initials', () => {
  assert.equal(initials('Takeo Martin'), 'TM');
  assert.equal(initials('cher'), 'CH');
  assert.equal(initials('  '), '?');
});

test('share link round-trips with unicode, and carries stats from the diary', () => {
  const p = sanitizeProfile({ username: 'takeo', displayName: 'Takeo “Studio” Martín 🎬', bio: 'Horror & heist movies' })!;
  const share = buildShare(p, [entry('Alien', 5, ['Horror', 'Sci-Fi']), entry('Heat', 4, ['Crime']), entry('Seen only', 0, ['Horror'])], [{ key: 'a', tmdbId: 1, title: 'Alien — Director’s Cut', year: '1979', posterPath: null, genres: [], overview: '' }], TINY);
  assert.equal(share.films, 3);
  assert.equal(share.avg, 4.5);
  assert.deepEqual(share.genres, ['Horror', 'Crime', 'Sci-Fi']);
  const back = decodeShare(encodeShare(share))!;
  assert.equal(back.n, p.displayName);
  assert.equal(back.top[0].t, 'Alien — Director’s Cut');
  assert.equal(back.ph, TINY);
});

test('decodeShare rejects junk, wrong versions, oversized payloads and bad handles', () => {
  assert.equal(decodeShare('not base64 !!!'), null);
  assert.equal(decodeShare(''), null);
  assert.equal(decodeShare('A'.repeat(13_000)), null);
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  assert.equal(decodeShare(enc({ v: 2, u: 'okname' })), null);
  assert.equal(decodeShare(enc({ v: 1, u: 'x' })), null);
  const sneaky = decodeShare(enc({ v: 1, u: 'okname', n: 'N', b: 'B', ph: 'javascript:alert(1)', top: [{ t: 'T', y: '1999' }], films: 1e9, avg: 99, genres: ['G'] }))!;
  assert.equal(sneaky.ph, undefined);
  assert.equal(sneaky.avg, null);
  assert.equal(sneaky.films, 100000);
});
