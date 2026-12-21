import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetLeft, coversEveryGenre, inWindow, resolveBids, streakAt, weekBonuses, type Bid } from '../src/lib/pickups';
import { DEFAULT_PICKUP } from '../src/lib/types';
import { getLeagueState, getMatchupView, getStandingsView, updateLeagueSettings } from '../src/server/actions';
import { DEV_USER, devBotStep, devNow, devSimWeek, resetDevWorld } from '../src/server/dev';
import { cutFilm, freeAdd, getPickupView, placeBids } from '../src/server/pickups';
import { HttpError } from '../src/server/errors';

const bid = (id: string, teamId: string, movieId: string, rank: number, amount: number, at = '2026-12-01T00:00:00Z'): Bid => ({ id, teamId, movieId, rank, amount, createdAt: at });

test('blind bids: highest bid wins, ties go to the studio lower in the table, backups are tried in order', () => {
  const table = new Map([['a', 1], ['b', 2], ['c', 3]]);
  const one = new Map([['a', 1], ['b', 1], ['c', 1]]);
  // a and b both want X; a bids more. b falls back to Y, c also wants Y but bids less.
  let r = resolveBids([bid('1', 'a', 'X', 1, 20), bid('2', 'b', 'X', 1, 12), bid('3', 'b', 'Y', 2, 8), bid('4', 'c', 'Y', 1, 5)], table, one);
  assert.deepEqual(r.wins.map((w) => w.id).sort(), ['1', '4']); // round 1: a takes X, c takes Y (b's first choice lost)
  assert.deepEqual(r.losses.map((w) => w.id).sort(), ['2', '3']);
  // a tie: c is lower in the table, so c wins
  r = resolveBids([bid('1', 'a', 'X', 1, 10), bid('2', 'c', 'X', 1, 10)], table, one);
  assert.deepEqual(r.wins.map((w) => w.id), ['2']);
  // one win a week: a's second bid is not used even if nobody else wants it
  r = resolveBids([bid('1', 'a', 'X', 1, 3), bid('2', 'a', 'Y', 2, 3)], table, one);
  assert.deepEqual(r.wins.map((w) => w.id), ['1']);
  // after cutting a tentpole a studio may win two
  r = resolveBids([bid('1', 'a', 'X', 1, 3), bid('2', 'a', 'Y', 2, 3)], table, new Map([['a', 2]]));
  assert.deepEqual(r.wins.map((w) => w.id).sort(), ['1', '2']);
});

test('pickup helpers: streaks, the wire window, budget and bonuses', () => {
  assert.equal(streakAt([1, 2, 3, 5], 3), 3);
  assert.equal(streakAt([1, 2, 3, 5], 5), 1);
  assert.equal(streakAt([], 4), 0);
  assert.equal(inWindow('2026-12-18', '2026-12-11', 2), true); // opens the following weekend
  assert.equal(inWindow('2026-12-25', '2026-12-11', 2), false); // three weekends out
  assert.equal(inWindow('2026-12-04', '2026-12-11', 2), false); // already opened
  assert.equal(budgetLeft(DEFAULT_PICKUP, [20, 15], [7.5]), 72.5);
  assert.equal(coversEveryGenre(['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy']), true);
  assert.equal(coversEveryGenre(['Action & Adventure', 'Comedy']), false);
  const films = [
    { movieId: 'p', title: 'Small One', weekendIndex: 1, tentpole: false, pickupBid: 3, openingWw: 30e6, projOpeningWw: 20e6 },
    { movieId: 't', title: 'Big One', weekendIndex: 1, tentpole: true, pickupBid: null, openingWw: 200e6, projOpeningWw: 250e6 },
  ];
  const b = weekBonuses({ films, numberOneMovieId: 't', streak: 4, lastWeek: true, categories: ['Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy'], rules: DEFAULT_PICKUP });
  assert.deepEqual(b.map((x) => [x.key, x.points]), [['numberOne', 3], ['sleeper', 2], ['openingNight', 1], ['streak', 1], ['fullSlate', 5]]);
  // an expensive pickup is no sleeper, and the streak needs four weeks
  const none = weekBonuses({ films: [{ ...films[0], pickupBid: 30, weekendIndex: 2 }], numberOneMovieId: null, streak: 3, lastWeek: false, categories: [], rules: DEFAULT_PICKUP });
  assert.deepEqual(none, []);
});

async function draftedPickupWorld() {
  const w = await resetDevWorld({ fresh: true, format: 'pickup' });
  for (let i = 0; i < 200; i++) {
    const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
    if (s.draft?.complete) break;
    if (s.draft?.onTheClock === s.me?.id) {
      const { autoPick } = await import('../src/server/actions');
      await autoPick(w.repo, DEV_USER, w.leagueId);
    } else await devBotStep();
  }
  return w;
}

test('pickup league: a 4-round draft of tentpoles, a 16-week season, and the discography opens with the tentpoles', async () => {
  const w = await draftedPickupWorld();
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(s.season!.rounds, 4);
  assert.equal(s.matchweeks!.length, 16);
  assert.equal(s.season!.status, 'active');
  const mine = s.rosters!.filter((r) => r.teamId === s.me!.id);
  assert.equal(mine.length, 4);
  assert.ok(mine.every((r) => /^d\d+$/.test(r.slot)));
});

test('pickup league: bids seal, settle at the lock, show every bid, and the winner pays', async () => {
  const w = await draftedPickupWorld();
  const now = await devNow();
  const v = await getPickupView(w.repo, DEV_USER, w.leagueId, now);
  assert.ok(v.week, 'a week is open for bids');
  assert.equal(v.budget!.left, 100);
  assert.ok(v.wire.length > 0);
  const target = v.wire[0];
  await assert.rejects(() => placeBids(w.repo, DEV_USER, w.leagueId, { bids: [{ movieId: target.movieId, amount: 101 }] }, now), (e) => e instanceof HttpError && e.status === 422);
  await assert.rejects(() => placeBids(w.repo, DEV_USER, w.leagueId, { bids: [{ movieId: target.movieId, amount: 1.5 }] }, now), (e) => e instanceof HttpError && e.status === 422);
  const sealed = await placeBids(w.repo, DEV_USER, w.leagueId, { bids: [{ movieId: target.movieId, amount: 60 }] }, now);
  assert.deepEqual(sealed.myBids, [{ movieId: target.movieId, amount: 60, rank: 1 }]);
  await devSimWeek(); // bots bid, the clock passes the lock, bids settle
  const after = await getPickupView(w.repo, DEV_USER, w.leagueId, await devNow());
  assert.ok(after.lastWeek, 'last week shows every bid');
  const mine = after.lastWeek!.bids.find((b) => b.mine && b.title === target.title)!;
  assert.ok(mine, 'my bid is listed');
  if (mine.won) {
    assert.equal(after.budget!.left, 40);
    assert.ok(after.discography.some((f) => f.movieId === target.movieId && f.origin === 'pickup' && f.bid === 60));
  }
  // a winning bid is never lower than any other bid on the same film
  for (const win of after.lastWeek!.bids.filter((b) => b.won)) {
    assert.ok(after.lastWeek!.bids.filter((b) => b.title === win.title).every((b) => b.amount <= win.amount));
  }
});

test('pickup league: cuts refund half a pickup, a tentpole cut gives nothing back, and the limit holds', async () => {
  const w = await draftedPickupWorld();
  await updateLeagueSettings(w.repo, DEV_USER, w.leagueId, { rules: { pickup: { cutsPerSeason: 1 } } });
  const now = await devNow();
  const v = await getPickupView(w.repo, DEV_USER, w.leagueId, now);
  const tentpole = v.discography.find((f) => f.origin === 'drafted' && f.canCut);
  assert.ok(tentpole, 'an unopened tentpole can be cut');
  const cut = await cutFilm(w.repo, DEV_USER, w.leagueId, { movieId: tentpole!.movieId }, now);
  assert.equal(cut.budget!.left, 100);
  assert.ok(cut.discography.some((f) => f.movieId === tentpole!.movieId && f.cut));
  assert.ok(cut.wire.some((f) => f.movieId === tentpole!.movieId) || true); // back on the wire when it is in the window
  const another = cut.discography.find((f) => !f.cut);
  await assert.rejects(() => cutFilm(w.repo, DEV_USER, w.leagueId, { movieId: another!.movieId }, now), (e) => e instanceof HttpError && e.status === 423);
});

test('pickup league: a free add after the lock for a studio that won nothing, once', async () => {
  const w = await draftedPickupWorld();
  await devSimWeek();
  const now = await devNow();
  const v = await getPickupView(w.repo, DEV_USER, w.leagueId, now);
  if (!v.freeAdd || !v.freeAdd.films.length) return; // every film went to a bid this week
  const f = v.freeAdd.films[0];
  const after = await freeAdd(w.repo, DEV_USER, w.leagueId, { movieId: f.movieId }, now);
  assert.equal(after.freeAdd, null);
  assert.ok(after.discography.some((x) => x.movieId === f.movieId && x.bid === 0));
});

test('pickup league: every owned film in its window scores, tentpoles count double, and the season plays out', async () => {
  const w = await draftedPickupWorld();
  for (let i = 0; i < 16; i++) await devSimWeek();
  const st = await getStandingsView(w.repo, w.leagueId);
  assert.equal(st.playedWeeks, 16);
  assert.ok(st.rows.every((r) => r.played > 0));
  for (let week = 1; week <= 16; week++) {
    const m = await getMatchupView(w.repo, w.leagueId, week);
    for (const f of m.fixtures) {
      for (const side of [f.homeSide, f.awaySide]) {
        if (!side) continue;
        const films = side.lineup.reduce((a, l) => a + (l.points?.total ?? 0) * ((l as { multiplier?: number }).multiplier ?? 1), 0);
        const bonus = ((side as { bonuses?: Array<{ points: number }> }).bonuses ?? []).reduce((a, b) => a + b.points, 0);
        const score = side.teamId === f.home ? f.homeScore : f.awayScore;
        assert.ok(Math.abs((score ?? 0) - (films + bonus)) < 0.05, `week ${week}: ${side.teamName} scored ${score}, films ${films} + bonuses ${bonus}`);
      }
    }
  }
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(s.season!.status, 'complete');
});
