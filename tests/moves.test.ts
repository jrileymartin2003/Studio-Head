import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState } from '../src/server/actions';
import { DEV_USER, devBotStep, devNow, devSimWeek, resetDevWorld } from '../src/server/dev';
import { canSwapAt, claim, getMovesView, lateDrop, processClaims, swap } from '../src/server/moves';
import { HttpError } from '../src/server/errors';
import { addDays, openingWeekendStart, weekendEndsAt } from '../src/lib/calendar';

async function world() {
  const w = await resetDevWorld({ fresh: true, format: 'classic' });
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  for (let i = 0; i < 80 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  return w;
}
const fails = async (p: Promise<unknown>, re: RegExp) => { await assert.rejects(p, (e: unknown) => e instanceof HttpError && re.test(e.message)); };

test('swaps: one-for-one, unreleased only, genre must fit, two per week', async () => {
  const w = await world();
  const now = await devNow();
  const v = await getMovesView(w.repo, DEV_USER, w.leagueId, now);
  assert.equal(v.mine.length, 8);
  const swappable = v.mine.filter((m) => m.canSwap);
  assert.ok(swappable.length >= 3, 'demo needs a few films that have not opened');
  const released = v.mine.find((m) => !m.canSwap);
  const freeOk = v.free.filter((f) => f.canSwap);
  assert.ok(freeOk.length > 0);

  if (released) await fails(swap(w.repo, DEV_USER, w.leagueId, { out: released.movieId, in: freeOk[0].movieId }, now), /can no longer be swapped/);
  await fails(swap(w.repo, DEV_USER, w.leagueId, { out: swappable[0].movieId, in: swappable[1].movieId }, now), /not free/);

  // Find a legal pair (same genre), do it, and check ownership moved and the roster is still 8.
  const pair = swappable.flatMap((m) => freeOk.filter((f) => f.category === m.category).map((f) => [m, f] as const))[0];
  assert.ok(pair, 'a same-genre free film should exist');
  await swap(w.repo, DEV_USER, w.leagueId, { out: pair[0].movieId, in: pair[1].movieId }, now);
  const after = await getMovesView(w.repo, DEV_USER, w.leagueId, now);
  assert.equal(after.mine.length, 8);
  assert.ok(after.mine.some((m) => m.movieId === pair[1].movieId) && !after.mine.some((m) => m.movieId === pair[0].movieId));
  assert.ok(after.free.some((f) => f.movieId === pair[0].movieId));
  assert.equal(after.used.swapsThisWeek, 1);

  // second swap allowed, third refused
  const again = after.mine.filter((m) => m.canSwap).flatMap((m) => after.free.filter((f) => f.canSwap && f.category === m.category).map((f) => [m, f] as const))[0];
  await swap(w.repo, DEV_USER, w.leagueId, { out: again[0].movieId, in: again[1].movieId }, now);
  const third = (await getMovesView(w.repo, DEV_USER, w.leagueId, now));
  const t3 = third.mine.filter((m) => m.canSwap).flatMap((m) => third.free.filter((f) => f.canSwap && f.category === m.category).map((f) => [m, f] as const))[0];
  if (t3) await fails(swap(w.repo, DEV_USER, w.leagueId, { out: t3[0].movieId, in: t3[1].movieId }, now), /both swaps/);
});

test('late drop, claim and reverse-standings resolution', async () => {
  const w = await world();
  const season = (await w.repo.getLatestSeason(w.leagueId))!;
  const base = await getMovesView(w.repo, DEV_USER, w.leagueId, await devNow());
  // Put the league clock on the Saturday of one of my films' opening weekends, so it is inside its late-drop window.
  let ctx: { now: Date; drop: string; swapIn: string } | null = null;
  for (const m of [...base.mine].sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''))) {
    const now = new Date(`${addDays(openingWeekendStart(m.releaseDate!), 1)}T12:00:00.000Z`);
    const v = await getMovesView(w.repo, DEV_USER, w.leagueId, now);
    const out = v.mine.find((x) => x.movieId === m.movieId)!;
    const into = v.free.find((f) => f.canSwap && f.category === m.category);
    if (out.canLateDrop && into) { ctx = { now, drop: m.movieId, swapIn: into.movieId }; break; }
  }
  assert.ok(ctx, 'the demo draft should give at least one film with a same-genre free replacement');
  const { now, drop, swapIn } = ctx!;

  await lateDrop(w.repo, DEV_USER, w.leagueId, { out: drop, in: swapIn }, now);
  const view = await getMovesView(w.repo, DEV_USER, w.leagueId, now);
  assert.ok(view.listed.some((l) => l.movieId === drop));
  assert.equal(view.used.lateDrops, 1);
  assert.equal(view.mine.length, 8);
  assert.ok(view.mine.some((m) => m.movieId === swapIn));
  const give = view.mine.find((m) => m.canSwap)!;
  await fails(claim(w.repo, DEV_USER, w.leagueId, { film: drop, give: give.movieId }, now), /claim back/);

  // Two bots claim it. The one with fewer points wins.
  const bots = (await w.repo.listTeams(w.leagueId)).filter((t) => t.userId !== DEV_USER);
  const picks: Array<{ bot: typeof bots[number]; give: string }> = [];
  for (const bot of bots.slice(0, 2)) {
    const slots = await w.repo.listRosterSlots(season.id, bot.id);
    const movies = new Map((await w.repo.getMovies(slots.map((x) => x.movieId))).map((m) => [m.id, m]));
    const g = slots.find((x) => x.slot === 'bench' && canSwapAt(movies.get(x.movieId)!, now));
    assert.ok(g, 'each bot should have an unreleased bench film');
    await claim(w.repo, bot.userId, w.leagueId, { film: drop, give: g!.movieId }, now);
    picks.push({ bot, give: g!.movieId });
  }
  assert.equal((await w.repo.listTransactions(season.id)).filter((t) => t.status === 'pending').length, 2);
  assert.deepEqual(await processClaims(w.repo, w.leagueId, now), { resolved: 0 }, 'not before the weekend ends');

  const end = new Date(Date.parse(weekendEndsAt(openingWeekendStart((await w.repo.getMovies([drop]))[0].releaseDate!))) + 3_600_000);
  assert.deepEqual(await processClaims(w.repo, w.leagueId, end), { resolved: 1 });
  const tx = await w.repo.listTransactions(season.id);
  const claims = tx.filter((t) => t.kind === 'claim');
  assert.equal(claims.filter((t) => t.status === 'won').length, 1);
  assert.equal(claims.filter((t) => t.status === 'lost').length, 1);
  assert.equal(tx.find((t) => t.kind === 'late_drop')!.status, 'claimed');
  const winner = claims.find((t) => t.status === 'won')!;
  const owned = (await w.repo.listRosterSlots(season.id, winner.teamId)).map((x) => x.movieId);
  assert.ok(owned.includes(drop) && !owned.includes(winner.movieOutId));
  assert.equal(owned.length, 8);
  const loserOwned = (await w.repo.listRosterSlots(season.id, claims.find((t) => t.status === 'lost')!.teamId)).map((x) => x.movieId);
  assert.ok(loserOwned.includes(claims.find((t) => t.status === 'lost')!.movieOutId), 'the losing claimant keeps the film they offered');
  assert.deepEqual(await processClaims(w.repo, w.leagueId, end), { resolved: 0 }, 'resolving twice does nothing');
});

test('late drops can be capped by the commissioner, down to zero', async () => {
  const w = await world();
  const league = (await w.repo.getLeague(w.leagueId))!;
  await w.repo.updateLeagueConfig(w.leagueId, { ...league.scoringConfig, rules: { ...(league.scoringConfig.rules ?? {}), lateDropsPerSeason: 0 } });
  const base = await getMovesView(w.repo, DEV_USER, w.leagueId, await devNow());
  assert.equal(base.rules.lateDropsPerSeason, 0);
  // the earliest of my films that has an unowned film of its genre to swap in on its opening weekend
  let m = null as (typeof base.mine)[number] | null, f = undefined as Awaited<ReturnType<typeof getMovesView>>['free'][number] | undefined, now = new Date();
  for (const cand of [...base.mine].sort((a, b) => (a.releaseDate ?? '').localeCompare(b.releaseDate ?? ''))) {
    now = new Date(`${addDays(openingWeekendStart(cand.releaseDate!), 1)}T12:00:00.000Z`);
    f = (await getMovesView(w.repo, DEV_USER, w.leagueId, now)).free.find((x) => x.canSwap && x.category === cand.category);
    if (f) { m = cand; break; }
  }
  assert.ok(m && f);
  await fails(lateDrop(w.repo, DEV_USER, w.leagueId, { out: m!.movieId, in: f!.movieId }, now), /turned off/);
});
