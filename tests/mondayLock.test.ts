import assert from 'node:assert/strict';
import test from 'node:test';
import { runMondayLock } from '../src/server/jobs/mondayLock';
import { updateLineup } from '../src/server/actions';
import { FakeFeeds, makeWorld } from './world';

const WEEK1_MONDAY = new Date('2026-12-21T14:00:00Z');
const WEEK2_MONDAY = new Date('2026-12-28T14:00:00Z');

const snapshotOf = async (w: Awaited<ReturnType<typeof makeWorld>>) => ({
  fixtures: JSON.stringify(w.repo.fixtures),
  standings: JSON.stringify([...w.repo.standings.entries()]),
});

test('provisional then final; rerun is idempotent and never double counts', async () => {
  const w = await makeWorld();
  const feeds = new FakeFeeds();
  const deps = { repo: w.repo, boxOffice: feeds, reviews: feeds };

  const r1 = await runMondayLock(deps, WEEK1_MONDAY);
  assert.equal(r1.seasons[0].matchweeks[0].status, 'provisional');
  const mw1 = (await w.repo.listMatchweeks(w.season.id))[0];
  assert.equal(mw1.status, 'provisional');
  const provisionalFixtures = w.repo.fixtures.filter((f) => f.matchweekId === mw1.id).map((f) => ({ ...f }));
  assert.ok(provisionalFixtures.every((f) => f.status === 'provisional' && f.homeScore !== null));
  assert.equal(w.repo.standings.get(w.season.id)!.provisional, true);

  feeds.final = true;
  const r2 = await runMondayLock(deps, new Date('2026-12-22T14:00:00Z'));
  assert.equal(r2.seasons[0].matchweeks[0].status, 'final');
  const finalFixtures = w.repo.fixtures.filter((f) => f.matchweekId === mw1.id);
  assert.ok(finalFixtures.every((f) => f.status === 'final'));
  assert.ok(finalFixtures.some((f, i) => f.homeScore !== provisionalFixtures[i].homeScore), 'final actuals replace estimates');
  const table = w.repo.standings.get(w.season.id)!;
  assert.equal(table.provisional, false);
  assert.equal(table.rows.reduce((n, r) => n + r.played, 0), 4, 'two fixtures, two teams each, counted once');

  // the later estimate must not overwrite the final box office rows
  feeds.final = false;
  const before = await snapshotOf(w);
  await runMondayLock(deps, new Date('2026-12-22T20:00:00Z'));
  assert.deepEqual(await snapshotOf(w), before);
  assert.ok(w.repo.boxOffice.filter((b) => b.weekendStart === '2026-12-18').every((b) => b.isFinal));
  assert.equal(w.repo.jobRuns.filter((j) => j.job === 'monday-lock' && j.status === 'ok').length, 3);
});

test('a lineup edit after week 1 cannot change week 1, and week 2 uses the edited lineup', async () => {
  const w = await makeWorld();
  const feeds = new FakeFeeds();
  feeds.final = true;
  const deps = { repo: w.repo, boxOffice: feeds, reviews: feeds };
  await runMondayLock(deps, WEEK1_MONDAY);
  const wk1 = JSON.stringify(w.repo.fixtures.filter((f) => f.matchweekId === w.repo.matchweeks[0].id));

  // team 1 swaps flex with its first bench movie, during week 2's open window
  const team = w.teams[0];
  const slots = await w.repo.listRosterSlots(w.season.id, team.id);
  const flex = slots.find((s) => s.slot === 'flex')!;
  const bench1 = slots.find((s) => s.slot === 'bench' && s.benchOrder === 1)!;
  const body = {
    slots: Object.fromEntries(slots.filter((s) => s.slot !== 'bench').map((s) => [s.slot, s.slot === 'flex' ? bench1.movieId : s.movieId])),
    bench: [flex.movieId, slots.find((s) => s.slot === 'bench' && s.benchOrder === 2)!.movieId],
  };
  await updateLineup(w.repo, team.userId, team.id, body, new Date('2026-12-22T15:00:00Z'));
  // editing after week 2's lock is refused
  await assert.rejects(() => updateLineup(w.repo, team.userId, team.id, body, new Date('2026-12-24T18:00:00Z')), (e: { status?: number }) => e.status === 423);

  await runMondayLock(deps, new Date('2026-12-22T16:00:00Z')); // rerun week 1
  assert.equal(JSON.stringify(w.repo.fixtures.filter((f) => f.matchweekId === w.repo.matchweeks[0].id)), wk1);

  await runMondayLock(deps, WEEK2_MONDAY);
  const mw2 = w.repo.matchweeks[1];
  const snap2 = w.repo.lineupSnapshots.find((s) => s.matchweekId === mw2.id && s.teamId === team.id && s.slot === 'flex')!;
  assert.equal(snap2.originalMovieId, bench1.movieId);
  const snap1 = w.repo.lineupSnapshots.find((s) => s.matchweekId === w.repo.matchweeks[0].id && s.teamId === team.id && s.slot === 'flex')!;
  assert.equal(snap1.originalMovieId, flex.movieId);
});

test('a postponed active movie is replaced by the first live bench movie; critic points are awarded once', async () => {
  const w = await makeWorld();
  const feeds = new FakeFeeds();
  feeds.final = true;
  const deps = { repo: w.repo, boxOffice: feeds, reviews: feeds };
  const team = w.teams[0];
  const slots = await w.repo.listRosterSlots(w.season.id, team.id);
  const flex = slots.find((s) => s.slot === 'flex')!;
  const bench = slots.filter((s) => s.slot === 'bench').sort((a, b) => (a.benchOrder ?? 0) - (b.benchOrder ?? 0));
  // make every movie of the team release 12-18 so the bench is live, then postpone flex's movie
  for (const s of slots) await w.repo.updateMovieRelease(s.movieId, { releaseDate: '2026-12-18', releaseStatus: 'scheduled' });
  await w.repo.updateMovieRelease(flex.movieId, { releaseDate: '2027-06-01', releaseStatus: 'postponed' });

  await runMondayLock(deps, WEEK1_MONDAY);
  const snap = w.repo.lineupSnapshots.find((s) => s.matchweekId === w.repo.matchweeks[0].id && s.teamId === team.id && s.slot === 'flex')!;
  assert.equal(snap.originalMovieId, flex.movieId);
  assert.equal(snap.movieId, bench[0].movieId);
  assert.equal(snap.subbedIn, true);
  // the sub is used once: flex2 (if also vacated) could not take the same bench movie
  const used = w.repo.lineupSnapshots.filter((s) => s.matchweekId === w.repo.matchweeks[0].id && s.teamId === team.id && s.slot !== 'bench').map((s) => s.movieId);
  assert.equal(new Set(used).size, used.length);

  // critic and audience points land on the first weekend only
  const movieId = slots.find((s) => s.slot === 'action')!.movieId;
  await runMondayLock(deps, WEEK2_MONDAY);
  const w1 = (await w.repo.listMovieWeekScores('2026-12-18')).find((s) => s.movieId === movieId)!;
  const w2 = (await w.repo.listMovieWeekScores('2026-12-25')).find((s) => s.movieId === movieId)!;
  assert.ok(w1.criticRaw > 0 && w1.audienceRaw > 0 && w1.boRaw > 0);
  assert.equal(w2.criticRaw, 0);
  assert.equal(w2.audienceRaw, 0);
  assert.ok(w2.boRaw >= 0);
});

test('emphasis changes points but not raw scores', async () => {
  const a = await makeWorld('balanced');
  const b = await makeWorld('box_heavy');
  const fa = new FakeFeeds(); fa.final = true;
  const fb = new FakeFeeds(); fb.final = true;
  await runMondayLock({ repo: a.repo, boxOffice: fa, reviews: fa }, WEEK1_MONDAY);
  await runMondayLock({ repo: b.repo, boxOffice: fb, reviews: fb }, WEEK1_MONDAY);
  assert.deepEqual(a.repo.weekScores, b.repo.weekScores);
  assert.notEqual(JSON.stringify(a.repo.fixtures.map((f) => f.homeScore)), JSON.stringify(b.repo.fixtures.map((f) => f.homeScore)));
});
