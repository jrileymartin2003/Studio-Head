import assert from 'node:assert/strict';
import test from 'node:test';
import { lineupLockAt, nextFriday, openingWeekendStart, reviewCutoff, seasonEndDate, weekendEndsAt, weekendIndex, weekendStartOf } from '../src/lib/calendar';

test('opening weekend: Thursday previews belong to the Friday, Mon-Wed open the coming Friday, Sat/Sun belong to the weekend just started', () => {
  // 2026-12-18 is a Friday
  assert.equal(openingWeekendStart('2026-12-18'), '2026-12-18'); // Fri
  assert.equal(openingWeekendStart('2026-12-17'), '2026-12-18'); // Thu
  assert.equal(openingWeekendStart('2026-12-16'), '2026-12-18'); // Wed
  assert.equal(openingWeekendStart('2026-12-14'), '2026-12-18'); // Mon
  assert.equal(openingWeekendStart('2026-12-19'), '2026-12-18'); // Sat
  assert.equal(openingWeekendStart('2026-12-20'), '2026-12-18'); // Sun
});

test('weekend index counts from the opening weekend', () => {
  assert.equal(weekendIndex('2026-12-18', '2026-12-18'), 1);
  assert.equal(weekendIndex('2026-12-18', '2027-01-08'), 4);
  assert.equal(weekendIndex('2026-12-18', '2027-01-15'), 5);
  assert.equal(weekendIndex('2026-12-25', '2026-12-18'), 0);
  assert.equal(weekendStartOf('2026-12-17', 3), '2027-01-01');
});

test('lineup lock is Thursday 6:00 PM New York time, across daylight saving', () => {
  assert.equal(lineupLockAt('2026-12-18'), '2026-12-17T23:00:00.000Z'); // EST
  assert.equal(lineupLockAt('2027-07-09'), '2027-07-08T22:00:00.000Z'); // EDT
  assert.equal(lineupLockAt('2027-03-12'), '2027-03-11T23:00:00.000Z'); // before DST starts (Mar 14)
  assert.equal(lineupLockAt('2027-03-19'), '2027-03-18T22:00:00.000Z'); // after
});

test('season helpers', () => {
  assert.equal(nextFriday('2026-12-18'), '2026-12-18');
  assert.equal(nextFriday('2026-12-19'), '2026-12-25');
  assert.equal(seasonEndDate('2026-12-18', 3), '2027-01-03'); // Sunday of the third weekend
  assert.equal(weekendEndsAt('2026-12-18'), '2026-12-21T00:00:00.000Z');
  assert.equal(reviewCutoff('2026-12-18'), '2026-12-23T00:00:00.000Z');
});
