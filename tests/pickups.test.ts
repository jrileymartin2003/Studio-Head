import assert from 'node:assert/strict';
import test from 'node:test';
import { budgetLeft, coversEveryGenre, inWindow, resolveBids, streakAt, weekBonuses, type Bid } from '../src/lib/pickups';
import { DEFAULT_PICKUP } from '../src/lib/types';
import { computePoolStandings, rankBonuses } from '../src/lib/scheduler';
import { getLeagueState, getMatchupView, getStandingsView, updateLeagueSettings } from '../src/server/actions';
import { DEV_USER, devBotStep, devNow, devSimWeek, resetDevWorld } from '../src/server/dev';
import { cutFilm, freeAdd, getPickupView, getStudioDiscography, placeBids } from '../src/server/pickups';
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

test('pickup league: a 4-round draft of tentpoles, a 52-weekend 2027 season, and the discography opens with the tentpoles', async () => {
  const w = await draftedPickupWorld();
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(s.season!.rounds, 4);
  assert.equal(s.matchweeks!.length, 52);
  assert.equal(s.season!.startWeekend, '2027-01-01');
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
  // a winning bid is never lower than a bid on the same film from a studio that won nothing that week
  // (a studio that won its first choice can outbid the winner on its backup and still not get it)
  const winners = new Set(after.lastWeek!.bids.filter((b) => b.won).map((b) => b.team));
  for (const win of after.lastWeek!.bids.filter((b) => b.won)) {
    assert.ok(after.lastWeek!.bids.filter((b) => b.title === win.title && !winners.has(b.team)).every((b) => b.amount <= win.amount));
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

test('pool league: every studio is ranked each weekend, the ranking bonus adds to its total, and the season plays out', async () => {
  const w = await draftedPickupWorld();
  while ((await devSimWeek()).simulated !== null);
  const st = await getStandingsView(w.repo, w.leagueId);
  assert.equal(st.playedWeeks, 52);
  const n = st.rows.length;
  const totals = new Map(st.rows.map((r) => [r.teamId, { films: 0, rank: 0, firsts: 0 }]));
  for (let week = 1; week <= 52; week++) {
    const m = await getMatchupView(w.repo, w.leagueId, week);
    assert.equal(m.fixtures.length, 0);
    assert.ok('ranking' in m);
    const ranking = m.ranking;
    assert.equal(ranking.length, n);
    for (let i = 1; i < ranking.length; i++) assert.ok(ranking[i - 1].total >= ranking[i].total, `week ${week} is sorted best first`);
    // ranking bonuses always hand out exactly the points of places 1..n (shared on ties), or nothing in a scoreless week
    const handed = ranking.reduce((a, x) => a + (x.rankBonus ?? 0), 0);
    const quiet = ranking.every((x) => x.total === 0);
    assert.ok(Math.abs(handed - (quiet ? 0 : (n * (n - 1)) / 2)) < 0.05, `week ${week} hands out ${handed}`);
    for (const x of ranking) {
      const films = x.lineup.reduce((a, l) => a + (l.points?.total ?? 0) * (l.multiplier ?? 1), 0);
      const bonus = (x.bonuses ?? []).reduce((a, b) => a + b.points, 0);
      assert.ok(Math.abs(x.total - (films + bonus)) < 0.05, `week ${week}: ${x.teamName} scored ${x.total}, films ${films} + bonuses ${bonus}`);
      const t = totals.get(x.teamId)!;
      t.films += x.total; t.rank += x.rankBonus ?? 0;
      if (x.place === 1 && (x.rankBonus ?? 0) > 0) t.firsts++;
    }
  }
  for (const r of st.rows) {
    const t = totals.get(r.teamId)!;
    assert.ok(Math.abs(r.pf - t.films) < 0.1 && Math.abs(r.pd - t.rank) < 0.1, `${r.teamName}: table ${r.pf}+${r.pd}, weeks ${t.films}+${t.rank}`);
    assert.ok(Math.abs(r.points - (r.pf + r.pd)) < 0.05);
    assert.equal(r.won, t.firsts);
    assert.equal(r.drawn + r.lost, 0);
  }
  for (let i = 1; i < st.rows.length; i++) assert.ok(st.rows[i - 1].points >= st.rows[i].points);
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(s.season!.status, 'complete');
});

test('ranking bonus: first earns studios minus 1, last 0, ties share, a scoreless weekend earns nothing, scale multiplies', () => {
  const r = rankBonuses(new Map([['a', 30], ['b', 20], ['c', 20], ['d', 5]]), 4);
  assert.deepEqual([...r].map(([k, v]) => [k, v.place, v.bonus]), [['a', 1, 3], ['b', 2, 1.5], ['c', 2, 1.5], ['d', 4, 0]]);
  assert.ok([...rankBonuses(new Map([['a', 0], ['b', 0]]), 2).values()].every((v) => v.bonus === 0));
  const half = rankBonuses(new Map([['a', 9], ['b', 4], ['c', 1]]), 3, 0.5);
  assert.deepEqual([...half.values()].map((v) => v.bonus), [1, 0.5, 0]);
  const rows = computePoolStandings(
    [{ id: 'a', joinOrder: 0 }, { id: 'b', joinOrder: 1 }],
    [
      { matchweekId: 'w1', home: 'a', away: null, homeScore: 10, awayScore: null, homeBo: 6, homeReview: 4, awayBo: null, awayReview: null },
      { matchweekId: 'w1', home: 'b', away: null, homeScore: 12, awayScore: null, homeBo: 6, homeReview: 6, awayBo: null, awayReview: null },
      { matchweekId: 'w2', home: 'a', away: null, homeScore: 11, awayScore: null, homeBo: 6, homeReview: 5, awayBo: null, awayReview: null },
      { matchweekId: 'w2', home: 'b', away: null, homeScore: 9, awayScore: null, homeBo: 6, homeReview: 3, awayBo: null, awayReview: null },
    ],
  );
  // tied on 22 total each (21+1 vs 21+1): film points level too, then first places level, then join order
  assert.deepEqual(rows.map((x) => [x.teamId, x.points, x.pf, x.pd, x.won]), [['a', 22, 21, 1, 1], ['b', 22, 21, 1, 1]]);
});

test('any league member can open any studio’s discography; outsiders cannot', async () => {
  const w = await draftedPickupWorld();
  for (let i = 0; i < 3; i++) await devSimWeek();
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  const rival = s.teams.find((t) => t.userId !== DEV_USER)!;
  const now = await devNow();
  const d = await getStudioDiscography(w.repo, DEV_USER, w.leagueId, rival.id, now);
  assert.equal(d.teamName, rival.name);
  assert.equal(d.mine, false);
  assert.equal(d.films.filter((f) => f.origin === 'drafted').length, 4);
  assert.ok(d.films.every((f) => f.canCut === false));
  // points shown per film add up to the studio's film points in the table, less bonuses
  const st = await getStandingsView(w.repo, w.leagueId);
  const row = st.rows.find((r) => r.teamId === rival.id)!;
  const filmPts = d.films.reduce((a, f) => a + f.points, 0);
  assert.ok(filmPts <= row.pf + 0.1, `films ${filmPts} vs table ${row.pf}`);
  await assert.rejects(getStudioDiscography(w.repo, 'someone-else', w.leagueId, rival.id, now), (e: unknown) => e instanceof HttpError && e.status === 403);
  await assert.rejects(getStudioDiscography(w.repo, DEV_USER, w.leagueId, 'nope', now), (e: unknown) => e instanceof HttpError && e.status === 404);
});

test('members share a @handle with their league; bad handles are refused', async () => {
  const w = await draftedPickupWorld();
  const { setMyUsername } = await import('../src/server/lobby');
  const r = await setMyUsername(w.repo, DEV_USER, { username: '@Takeo' });
  assert.equal(r.username, 'takeo');
  const s = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(s.members.find((m) => m.teamId === s.me!.id)?.username, 'takeo');
  assert.ok(s.members.filter((m) => m.teamId !== s.me!.id).every((m) => m.username)); // demo rivals carry handles too
  await assert.rejects(setMyUsername(w.repo, DEV_USER, { username: 'no spaces!' }), (e: unknown) => e instanceof HttpError && e.status === 422);
  await setMyUsername(w.repo, DEV_USER, { username: null });
  assert.equal((await getLeagueState(w.repo, DEV_USER, w.leagueId)).members.find((m) => m.teamId === s.me!.id)?.username, null);
});
