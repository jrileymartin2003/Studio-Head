import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CONFIG, applyEmphasis, cinemaScoreToPct, computeWindowScores, resolveConfig, resultFromScores, sumTeamWeek, weeklyMovieScore,
  type WeekPoints,
} from '../src/lib/scoring';

const M = 1_000_000;
const cfg = resolveConfig();

test('worked example: cumulative 160M, 300M, 380M, 1300M gives bo 8, 7, 4, 31 (total capped at 50)', () => {
  const scores = computeWindowScores({
    series: [
      { weekendIndex: 1, wwWeekend: 120 * M, wwCumulative: 160 * M },
      { weekendIndex: 2, wwWeekend: 90 * M, wwCumulative: 300 * M },
      { weekendIndex: 3, wwWeekend: 50 * M, wwCumulative: 380 * M },
      { weekendIndex: 4, wwWeekend: 30 * M, wwCumulative: 1300 * M },
    ],
    reviewAt: () => ({ criticsPct: 80, audiencePct: 90 }),
    projOpeningWw: 100 * M,
    config: cfg,
  });
  assert.deepEqual(scores.map((s) => s.boRaw), [8, 7, 4, 31]);
  assert.equal(scores.reduce((s, x) => s + x.boRaw, 0), 50);
  // critic 80/5 = 16 and audience 90/5 = 18 are paid once, on weekend 1; surprise (120/100 - 1) * 20 = 4 on weekend 1 only
  assert.deepEqual(scores.map((s) => s.criticRaw), [16, 0, 0, 0]);
  assert.deepEqual(scores.map((s) => s.audienceRaw), [18, 0, 0, 0]);
  assert.deepEqual(scores.map((s) => s.surprise), [4, 0, 0, 0]);
});

test('box-office points never exceed the cap, however large the gross', () => {
  for (const total of [50 * M, 999 * M, 1000 * M, 1001 * M, 2_800 * M, 9_999 * M]) {
    const scores = computeWindowScores({
      series: [1, 2, 3, 4].map((k) => ({ weekendIndex: k, wwWeekend: 0, wwCumulative: (total * k) / 4 })),
      reviewAt: () => ({ criticsPct: null, audiencePct: null }),
      projOpeningWw: null,
      config: cfg,
    });
    const sum = scores.reduce((s, x) => s + x.boRaw, 0);
    assert.ok(sum <= 50 + 1e-9, `total ${total} produced ${sum}`);
    assert.ok(Math.abs(sum - Math.min(50, total / 20_000_000)) < 0.05);
  }
});

test('weekends outside the 4-weekend window score nothing', () => {
  const base = { cumPrev: 0, cum: 100 * M, wwWeekend: 100 * M, projOpeningWw: null, criticsPctAward: null, audiencePctAward: null, config: cfg };
  assert.equal(weeklyMovieScore({ ...base, weekendIndex: 0 }), null);
  assert.equal(weeklyMovieScore({ ...base, weekendIndex: 5 }), null);
  assert.ok(weeklyMovieScore({ ...base, weekendIndex: 4 }));
});

test('a lower corrected cumulative never creates negative points', () => {
  const scores = computeWindowScores({
    series: [
      { weekendIndex: 1, wwWeekend: 0, wwCumulative: 100 * M },
      { weekendIndex: 2, wwWeekend: 0, wwCumulative: 90 * M },
      { weekendIndex: 3, wwWeekend: 0, wwCumulative: 140 * M },
    ],
    reviewAt: () => ({ criticsPct: null, audiencePct: null }),
    projOpeningWw: null,
    config: cfg,
  });
  assert.deepEqual(scores.map((s) => s.boRaw), [5, 0, 2]);
});

test('critic and audience points are awarded once, at the first weekend a value exists', () => {
  const scores = computeWindowScores({
    series: [1, 2, 3].map((k) => ({ weekendIndex: k, wwWeekend: 10 * M, wwCumulative: 10 * M * k })),
    reviewAt: (k) => (k >= 2 ? { criticsPct: 85, audiencePct: k === 3 ? 70 : null } : { criticsPct: null, audiencePct: null }),
    projOpeningWw: null,
    config: cfg,
  });
  assert.deepEqual(scores.map((s) => s.criticRaw), [0, 17, 0]);
  assert.deepEqual(scores.map((s) => s.audienceRaw), [0, 0, 14]);
});

test('surprise bonus: zero at or below projection, 10 at +50%, never more', () => {
  const at = (open: number) =>
    weeklyMovieScore({ weekendIndex: 1, cumPrev: 0, cum: open, wwWeekend: open, projOpeningWw: 100 * M, criticsPctAward: null, audiencePctAward: null, config: cfg })!.surprise;
  assert.equal(at(80 * M), 0);
  assert.equal(at(100 * M), 0);
  assert.equal(at(110 * M), 2);
  assert.equal(at(125 * M), 5);
  assert.equal(at(150 * M), 10);
  assert.equal(at(900 * M), 10);
});

test('emphasis multipliers scale bo, critic and audience but never surprise', () => {
  const raw = { boRaw: 10, criticRaw: 16, audienceRaw: 18, surprise: 4 };
  assert.deepEqual(applyEmphasis(raw, 'balanced'), { bo: 10, review: 38, total: 48 });
  assert.deepEqual(applyEmphasis(raw, 'box_heavy'), { bo: 15, review: 24.4, total: 39.4 });
  assert.deepEqual(applyEmphasis(raw, 'critics_choice'), { bo: 6, review: 44, total: 50 });
  const custom = applyEmphasis(raw, 'balanced', { emphasisTable: { balanced: { bo: 2, cr: 0, au: 0 } } });
  assert.deepEqual(custom, { bo: 20, review: 4, total: 24 });
});

test('draw margin boundaries: exactly 1.0 is a draw, 1.01 is a win, 0-0 is a draw', () => {
  assert.deepEqual(resultFromScores(10, 9, 1), { result: 'D', homePts: 1, awayPts: 1 });
  assert.deepEqual(resultFromScores(9, 10, 1), { result: 'D', homePts: 1, awayPts: 1 });
  assert.deepEqual(resultFromScores(10.01, 9, 1), { result: 'H', homePts: 3, awayPts: 0 });
  assert.deepEqual(resultFromScores(9, 10.01, 1), { result: 'A', homePts: 0, awayPts: 3 });
  assert.deepEqual(resultFromScores(0, 0, 0), { result: 'D', homePts: 1, awayPts: 1 });
  assert.deepEqual(resultFromScores(5, 4.99, 0), { result: 'H', homePts: 3, awayPts: 0 });
  assert.equal(resultFromScores(37.1, 36.1, DEFAULT_CONFIG.drawMargin).result, 'D');
});

test('team week sums only scoring movies; vacated slots and unknown movies add nothing', () => {
  const pts = new Map<string, WeekPoints>([
    ['a', { bo: 10, review: 5, total: 15 }],
    ['b', { bo: 2.5, review: 0.25, total: 2.75 }],
  ]);
  assert.deepEqual(sumTeamWeek(['a', 'b', null, 'zzz'], pts), { bo: 12.5, review: 5.25, total: 17.75 });
});

test('cinemaScoreToPct converts every grade and rejects unknown ones', () => {
  const expected: Record<string, number> = { 'A+': 97, A: 93, 'A-': 88, 'B+': 82, B: 76, 'B-': 70, 'C+': 64, C: 58, 'C-': 52, D: 40, F: 25 };
  for (const [g, v] of Object.entries(expected)) assert.equal(cinemaScoreToPct(g), v);
  assert.equal(cinemaScoreToPct(' a- '), 88);
  assert.equal(cinemaScoreToPct('D+'), 40);
  assert.equal(cinemaScoreToPct('Z'), null);
});
