import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState, getMatchupView, getStandingsView } from '../src/server/actions';
import { DEV_USER, devBotStep, devMoveRelease, devSimWeek, getDevWorld, resetDevWorld } from '../src/server/dev';

test('demo league: bots and autopick finish the draft, every week scores, and the finished season stays viewable', async () => {
  const w = await resetDevWorld({ format: 'classic' });
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  assert.equal(st.draft?.complete, false);
  assert.ok((st.pool?.length ?? 0) >= 32, 'enough films open inside the season to fill four rosters');
  assert.ok(st.pool!.every((p) => (p.movie?.releaseDate ?? '') >= '2027-01-01'), 'no 2026 releases');

  for (let i = 0; i < 80 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  assert.equal(st.draft?.complete, true);
  assert.equal(st.rosters?.length, 32); // 4 teams x (6 active + 2 bench), every genre slot filled
  assert.equal(st.season?.status, 'active');

  // Every week scores; the Monday job is idempotent so running past the end is harmless.
  let weeks = 0;
  for (;;) { const r = await devSimWeek(); if (r.simulated === null) break; weeks++; assert.ok(weeks <= 18); }
  assert.equal(weeks, 18);

  const table = await getStandingsView(w.repo, w.leagueId);
  assert.equal(table.season?.status, 'complete'); // regression: a completed season must not vanish from the table
  assert.equal(table.playedWeeks, 18);
  assert.equal(table.rows.length, 4);
  for (const r of table.rows) {
    assert.equal(r.played, 18);
    assert.equal(r.won + r.drawn + r.lost, 18);
    assert.equal(r.points, r.won * 3 + r.drawn);
    assert.equal(r.form.length, 18);
  }
  assert.deepEqual(table.rows.map((r) => r.rank), [1, 2, 3, 4]);
  const m = await getMatchupView(w.repo, w.leagueId, 1);
  assert.equal(m.preview, false);
  assert.ok(m.fixtures.every((f) => f.status === 'final'));
});

test('demo: a delayed film is flagged postponed, its holder is notified, and it comes back when restored', async () => {
  const w = await resetDevWorld({ format: 'classic' });
  const world = await getDevWorld();
  assert.equal(world, w);
  const movie = w.repo.movies.find((m) => m.title === 'Sonic the Hedgehog 4')!;
  // Put it in someone's active slot by drafting everything first.
  for (let i = 0; i < 80; i++) {
    const st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
    if (st.draft?.complete) break;
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
  }
  const holder = w.repo.rosterSlots.find((r) => r.movieId === movie.id && r.slot !== 'bench');
  const delayed = await devMoveRelease(movie.id, { days: 21 });
  assert.deepEqual(delayed.changes.filter((c) => c.movieId === movie.id).map((c) => c.kind), ['postponed']);
  assert.equal(w.repo.movies.find((m) => m.id === movie.id)!.releaseStatus, 'postponed');
  if (holder) assert.ok(w.repo.notifications.some((n) => n.movieId === movie.id && n.kind === 'swap_to_bench'));
  const back = await devMoveRelease(movie.id, { restore: true });
  assert.deepEqual(back.changes.filter((c) => c.movieId === movie.id).map((c) => c.kind), ['restored']);
  assert.notEqual(w.repo.movies.find((m) => m.id === movie.id)!.releaseStatus, 'postponed');
});
