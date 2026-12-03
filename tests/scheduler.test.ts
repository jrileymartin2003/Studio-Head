import assert from 'node:assert/strict';
import test from 'node:test';
import { buildSeasonPlan, computeStandings, generateFixtures, matchweeksFor } from '../src/lib/scheduler';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

function checkSchedule(n: number, cycles: number, seed: number) {
  const teams = ids(n);
  const fx = generateFixtures(teams, cycles, seed);
  const expectedWeeks = matchweeksFor(n, cycles);
  assert.equal(expectedWeeks, (n % 2 === 0 ? n - 1 : n) * cycles);

  // every team plays exactly once per matchweek (odd n: exactly one team has a bye)
  for (let w = 0; w < expectedWeeks; w++) {
    const games = fx.filter((f) => f.matchweek === w);
    const seen = new Map<string, number>();
    for (const g of games) {
      seen.set(g.home, (seen.get(g.home) ?? 0) + 1);
      if (g.away) seen.set(g.away, (seen.get(g.away) ?? 0) + 1);
    }
    for (const t of teams) assert.equal(seen.get(t), 1, `n=${n} week ${w} team ${t}`);
    assert.equal(games.filter((g) => g.away === null).length, n % 2 === 0 ? 0 : 1);
  }
  assert.equal(Math.max(...fx.map((f) => f.matchweek)) + 1, expectedWeeks);

  // every pair meets exactly `cycles` times
  const meets = new Map<string, number>();
  for (const f of fx) if (f.away) meets.set([f.home, f.away].sort().join('|'), (meets.get([f.home, f.away].sort().join('|')) ?? 0) + 1);
  assert.equal(meets.size, (n * (n - 1)) / 2);
  for (const c of meets.values()) assert.equal(c, cycles);

  // byes: each team sits out exactly once per cycle when n is odd
  if (n % 2 === 1) {
    for (const t of teams) assert.equal(fx.filter((f) => f.away === null && f.home === t).length, cycles);
  }
  return fx;
}

test('every team plays once per matchweek and every pair meets `cycles` times (n = 4, 6, 8, 10)', () => {
  for (const n of [4, 6, 8, 10]) for (const cycles of [1, 2, 3]) for (const seed of [1, 42, 99999]) checkSchedule(n, cycles, seed);
});

test('odd team counts give one bye per week and one bye per team per cycle (n = 5, 7)', () => {
  for (const n of [5, 7]) for (const cycles of [1, 2]) for (const seed of [3, 11]) checkSchedule(n, cycles, seed);
});

test('home/away counts differ by at most 1 within each cycle for even n, and cycle 2 mirrors cycle 1', () => {
  for (const n of [4, 6, 8, 10]) {
    const teams = ids(n);
    const fx = generateFixtures(teams, 2, 17);
    const rounds = n - 1;
    const home = (cycle: number) => {
      const m = new Map(teams.map((t) => [t, 0]));
      for (const f of fx.filter((x) => Math.floor(x.matchweek / rounds) === cycle)) m.set(f.home, m.get(f.home)! + 1);
      return m;
    };
    for (const cycle of [0, 1]) {
      const counts = [...home(cycle).values()];
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 1, `n=${n} cycle ${cycle}: ${counts}`);
    }
    // mirroring: a team's home games in cycle 2 equal its away games in cycle 1
    for (const t of teams) assert.equal(home(1).get(t), rounds - home(0).get(t)!);
    // the same pairing hosted in cycle 1 is away in cycle 2
    for (const f of fx.filter((x) => x.matchweek < rounds)) {
      const back = fx.find((x) => x.matchweek >= rounds && x.home === f.away && x.away === f.home);
      assert.ok(back, `${f.home} v ${f.away} should be mirrored`);
    }
  }
});

test('three cycles repeat cycle 1 home/away in cycle 3', () => {
  const fx = generateFixtures(ids(6), 3, 5);
  const rounds = 5;
  for (const f of fx.filter((x) => x.matchweek < rounds)) {
    assert.ok(fx.some((x) => x.matchweek >= 2 * rounds && x.home === f.home && x.away === f.away));
  }
});

test('the schedule is deterministic for a seed and differs across seeds', () => {
  const a = generateFixtures(ids(8), 1, 123);
  const b = generateFixtures(ids(8), 1, 123);
  const c = generateFixtures(ids(8), 1, 124);
  assert.deepEqual(a, b);
  assert.notDeepEqual(a, c);
});

test('invalid inputs are rejected', () => {
  assert.throws(() => generateFixtures(['a'], 1, 1));
  assert.throws(() => generateFixtures(['a', 'a'], 1, 1));
  assert.throws(() => generateFixtures(['a', 'b'], 0, 1));
});

test('season plan carries lock times, a Friday calendar and a seeded draft order', () => {
  const plan = buildSeasonPlan({ teamIds: ids(4), startWeekend: '2026-12-18', cycles: 2, seed: 9 });
  assert.equal(plan.matchweeks.length, 6);
  assert.equal(plan.matchweeks[0].weekendStart, '2026-12-18');
  assert.equal(plan.matchweeks[0].lineupLocksAt, '2026-12-17T17:00:00.000Z');
  assert.equal(plan.matchweeks[5].weekendStart, '2027-01-22');
  assert.deepEqual([...plan.draftOrder].sort(), ids(4));
  assert.equal(plan.fixtures.length, 12);
});

// ---------------------------------------------------------------- standings
const fx = (home: string, away: string | null, hs: number | null, as: number | null, hb = 0, hr = 0, ab = 0, ar = 0) =>
  ({ home, away, homeScore: hs, awayScore: as, homeBo: hb, homeReview: hr, awayBo: ab, awayReview: ar });

test('standings: 3 for a win, 1 for a draw, sorted by points then differential then points for', () => {
  const teams = ['A', 'B', 'C', 'D'].map((id, i) => ({ id, joinOrder: i + 1 }));
  const rows = computeStandings(teams, [
    fx('A', 'B', 50, 30, 40, 10, 20, 10), // A wins
    fx('C', 'D', 40, 40, 30, 10, 30, 10), // exact draw
    fx('A', 'C', 20, 20.5, 10, 10, 10, 10.5), // within the 1.0 margin: draw
    fx('B', 'D', 10, 45), // D wins big
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.teamId, r]));
  assert.deepEqual([by.A.points, by.B.points, by.C.points, by.D.points], [4, 0, 2, 4]);
  assert.deepEqual([by.A.won, by.A.drawn, by.A.lost, by.A.played], [1, 1, 0, 2]);
  assert.equal(by.A.pf, 70);
  assert.equal(by.A.pa, 50.5);
  assert.equal(by.A.pd, 19.5);
  assert.equal(by.D.pd, 35);
  assert.equal(by.A.boPts, 50);
  assert.equal(by.A.reviewPts, 20);
  // A and D tie on 4 points; D has the better differential
  assert.deepEqual(rows.map((r) => r.teamId), ['D', 'A', 'C', 'B']);
  assert.deepEqual(rows.map((r) => r.rank), [1, 2, 3, 4]);
});

test('standings ignore byes and unscored fixtures, and include teams with no games', () => {
  const teams = ['A', 'B', 'C'].map((id, i) => ({ id, joinOrder: i + 1 }));
  const rows = computeStandings(teams, [fx('A', null, 55, null), fx('A', 'B', null, null), fx('B', 'C', 30, 10)]);
  const by = Object.fromEntries(rows.map((r) => [r.teamId, r]));
  assert.equal(by.A.played, 0);
  assert.equal(by.B.points, 3);
  assert.equal(rows.length, 3);
});

test('tiebreaker: head-to-head points decide teams level on points, differential and points for (and beat join order)', () => {
  // A and B both finish 3 pts, pf 18, pa 18. A beat B head-to-head. C beat D so C leads on 6.
  const teams = [{ id: 'B', joinOrder: 1 }, { id: 'A', joinOrder: 2 }, { id: 'C', joinOrder: 3 }, { id: 'D', joinOrder: 4 }];
  const rows = computeStandings(teams, [
    fx('A', 'B', 12, 6),
    fx('C', 'A', 12, 6),
    fx('B', 'C', 12, 6),
    fx('C', 'D', 12, 6),
  ]);
  const by = Object.fromEntries(rows.map((r) => [r.teamId, r]));
  assert.equal(by.A.points, 3);
  assert.equal(by.B.points, 3);
  assert.equal(by.A.pd, by.B.pd);
  assert.equal(by.A.pf, by.B.pf);
  assert.deepEqual(rows.map((r) => r.teamId), ['C', 'A', 'B', 'D']); // join order alone would put B above A
});

test('tiebreaker: full tie falls back to join order, deterministically', () => {
  const teams = [{ id: 'X', joinOrder: 2 }, { id: 'Y', joinOrder: 1 }];
  assert.deepEqual(computeStandings(teams, []).map((r) => r.teamId), ['Y', 'X']);
});

import { cyclesFor } from '../src/lib/scheduler';
test('cyclesFor sizes the season to about 18 weekends for any league size from 2 to 10', () => {
  assert.equal(cyclesFor(4), 6);
  for (let n = 2; n <= 10; n++) { const w = matchweeksFor(n, cyclesFor(n)); assert.ok(w >= 12 && w <= 24, `${n} studios: ${w} weeks`); }
  assert.equal(matchweeksFor(2, cyclesFor(2)), 18);
});
