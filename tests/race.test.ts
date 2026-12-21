import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState } from '../src/server/actions';
import { DEV_USER, devBotStep, devSimWeek, resetDevWorld } from '../src/server/dev';
import { getRaceView } from '../src/server/seasonBoard';

test('season race: one total per studio, every film explained, tiers spread across a season', async () => {
  const w = await resetDevWorld({ format: 'classic' });
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  for (let i = 0; i < 80 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  const before = await getRaceView(w.repo, w.leagueId);
  assert.equal(before.teams.length, 4);
  assert.equal(before.weekendsScored, 0);
  assert.ok(before.teams.every((t) => t.total === 0 && t.films.length === 8 && t.films.every((f) => f.status === 'unreleased' && f.score === null)));

  for (let i = 0; i < 4; i++) await devSimWeek();
  const mid = await getRaceView(w.repo, w.leagueId);
  assert.ok(mid.weekendsScored >= 1);
  while ((await devSimWeek()).simulated !== null);
  const end = await getRaceView(w.repo, w.leagueId);

  for (const race of [mid, end]) {
    assert.deepEqual(race.teams.map((t) => t.rank), race.teams.map((_, i) => race.teams.findIndex((x) => x.total === race.teams[i].total) + 1));
    for (let i = 1; i < race.teams.length; i++) assert.ok(race.teams[i - 1].total >= race.teams[i].total);
    for (const t of race.teams) {
      const sum = Math.round(t.films.reduce((a, f) => a + (f.score?.total ?? 0), 0) * 10) / 10;
      assert.equal(t.total, Math.round((sum + t.bonus) * 10) / 10);
      for (const f of t.films) if (f.score) assert.match(f.explain, / = -?\d/);
    }
  }
  const scored = end.teams.flatMap((t) => t.films).filter((f) => f.score);
  assert.ok(scored.length >= 24);
  assert.ok(scored.every((f) => f.weekends >= 1 && f.weekends <= 4 && f.status === (f.weekends === 4 ? 'retired' : 'running')));
  const tiers = new Set(scored.map((f) => f.score!.tier?.key));
  assert.ok(tiers.size >= 3, 'a season should produce a spread of tiers');
});
