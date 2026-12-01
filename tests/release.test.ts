import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyReleaseChange, type ReleaseCheckInput } from '../src/lib/release';

const base: ReleaseCheckInput = {
  stored: { releaseDate: '2026-12-18', status: 'scheduled' },
  tmdb: { releaseDate: '2026-12-18', listed: true },
  seasonEnd: '2027-03-28',
  today: '2026-12-01',
};
const run = (over: Partial<Omit<ReleaseCheckInput, 'tmdb' | 'stored'>> & { tmdb?: Partial<ReleaseCheckInput['tmdb']>; stored?: Partial<ReleaseCheckInput['stored']> }) =>
  classifyReleaseChange({ ...base, ...over, tmdb: { ...base.tmdb, ...(over.tmdb ?? {}) }, stored: { ...base.stored, ...(over.stored ?? {}) } });

test('no change', () => {
  const r = run({});
  assert.deepEqual([r.kind, r.changed, r.warn, r.info], ['none', false, false, false]);
});

test('delayed by a month: postponed, warn managers', () => {
  const r = run({ tmdb: { releaseDate: '2027-01-15' } });
  assert.deepEqual([r.kind, r.newStatus, r.newDate, r.warn, r.changed], ['postponed', 'postponed', '2027-01-15', true, true]);
});

test('delay threshold: 6 days later is only a date update, 7 days is postponed', () => {
  const small = run({ tmdb: { releaseDate: '2026-12-24' } });
  assert.deepEqual([small.kind, small.newStatus, small.newDate, small.changed, small.warn], ['none', 'scheduled', '2026-12-24', true, false]);
  assert.equal(run({ tmdb: { releaseDate: '2026-12-25' } }).kind, 'postponed');
});

test('moved earlier: informational only, status stays scheduled', () => {
  const r = run({ tmdb: { releaseDate: '2026-12-04' } });
  assert.deepEqual([r.kind, r.newStatus, r.warn, r.info], ['moved_up', 'scheduled', false, true]);
});

test('date removed: tbd', () => {
  const r = run({ tmdb: { releaseDate: null } });
  assert.deepEqual([r.kind, r.newStatus, r.warn, r.newDate], ['tbd', 'tbd', true, '2026-12-18']);
  assert.equal(run({ stored: { status: 'tbd', releaseDate: '2026-12-18' }, tmdb: { releaseDate: null } }).kind, 'none');
});

test('movie unlisted or canceled: cancelled, and a second sighting is a no-op', () => {
  const r = run({ tmdb: { listed: false } });
  assert.deepEqual([r.kind, r.newStatus, r.warn], ['cancelled', 'cancelled', true]);
  assert.equal(run({ stored: { status: 'cancelled', releaseDate: '2026-12-18' }, tmdb: { listed: false } }).kind, 'none');
});

test('new date after the season ends: permanent out_of_season', () => {
  const r = run({ tmdb: { releaseDate: '2027-06-04' } });
  assert.deepEqual([r.kind, r.newStatus, r.warn], ['out_of_season', 'out_of_season', true]);
  const again = run({ stored: { status: 'out_of_season', releaseDate: '2027-06-04' }, tmdb: { releaseDate: '2027-06-04' } });
  assert.deepEqual([again.kind, again.changed, again.warn], ['none', false, false]);
});

test('date moves back into the season: flag cleared', () => {
  const r = run({ stored: { status: 'out_of_season', releaseDate: '2027-06-04' }, tmdb: { releaseDate: '2027-02-12' } });
  assert.deepEqual([r.kind, r.newStatus, r.newDate, r.info, r.warn], ['restored', 'scheduled', '2027-02-12', true, false]);
  const fromTbd = run({ stored: { status: 'tbd', releaseDate: null }, tmdb: { releaseDate: '2027-02-12' } });
  assert.deepEqual([fromTbd.kind, fromTbd.newStatus], ['restored', 'scheduled']);
});

test('postponed movie stays flagged until its new date is firm (within 14 days) or moves earlier', () => {
  const stored = { status: 'postponed' as const, releaseDate: '2027-02-12' };
  assert.equal(run({ stored, tmdb: { releaseDate: '2027-02-12' } }).kind, 'none');
  assert.equal(run({ stored, tmdb: { releaseDate: '2027-02-12' } }).newStatus, 'postponed');
  assert.equal(run({ stored, tmdb: { releaseDate: '2027-02-26' } }).newStatus, 'postponed'); // delayed again: still flagged
  const firm = run({ stored, tmdb: { releaseDate: '2027-02-12' }, today: '2027-02-01' });
  assert.deepEqual([firm.kind, firm.newStatus], ['restored', 'scheduled']);
  const earlier = run({ stored, tmdb: { releaseDate: '2027-01-29' } });
  assert.deepEqual([earlier.kind, earlier.newStatus], ['restored', 'scheduled']);
});

test('restored date already in the past becomes released', () => {
  const r = run({ stored: { status: 'tbd', releaseDate: null }, tmdb: { releaseDate: '2026-11-27' } });
  assert.equal(r.newStatus, 'released');
});
