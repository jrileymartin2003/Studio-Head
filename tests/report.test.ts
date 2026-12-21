import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState } from '../src/server/actions';
import { DEV_USER, devBotStep, devSimWeek, resetDevWorld } from '../src/server/dev';
import { computeAwards } from '../src/lib/awards';
import { buildReport, gradeFor } from '../src/lib/report';
import { getRaceView } from '../src/server/seasonBoard';

test('draft grade thresholds', () => {
  assert.equal(gradeFor(20, 100), 'A');
  assert.equal(gradeFor(5, 100), 'B');
  assert.equal(gradeFor(0, 100), 'C');
  assert.equal(gradeFor(-10, 100), 'D');
  assert.equal(gradeFor(-30, 100), 'F');
  assert.equal(gradeFor(10, 0), 'C');
});

test('studio report: stats add up and every award has a "why" line', async () => {
  const w = await resetDevWorld({ fresh: true, format: 'classic' });
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  for (let i = 0; i < 80 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  const empty = buildReport(await getRaceView(w.repo, w.leagueId));
  assert.equal(empty.final, false);
  assert.ok(empty.teams.every((t) => t.scoredFilms === 0 && t.avgRatio === null && t.draftGrade === null));
  assert.equal(empty.superlatives.length, 0);

  while ((await devSimWeek()).simulated !== null);
  const race = await getRaceView(w.repo, w.leagueId);
  const report = buildReport(race);
  assert.equal(report.final, true);
  assert.equal(report.teams.length, 4);
  for (const t of report.teams) {
    const scored = race.teams.find((x) => x.teamId === t.teamId)!.films.filter((f) => f.score);
    assert.equal(t.scoredFilms, scored.length);
    assert.equal(Object.values(t.tiers).reduce((a, b) => a + b, 0), scored.filter((f) => f.score!.tier).length);
    assert.equal(Math.round(t.genres.reduce((a, g) => a + g.points, 0) * 10) / 10, Math.round(scored.reduce((a, f) => a + f.score!.total, 0) * 10) / 10);
    if (t.talentRate != null) assert.ok(t.talentRate >= 0 && t.talentRate <= 1);
  }
  // Expected points are the league mean for each round, so draft deltas cancel out across the league.
  const sum = report.teams.reduce((a, t) => a + (t.draftDelta ?? 0), 0);
  assert.ok(Math.abs(sum) < 0.5, `draft deltas should net to zero, got ${sum}`);
  assert.ok(report.superlatives.some((s) => s.label === 'Sharpest eye'));
  assert.equal(report.why.length, computeAwards(race).length);
  assert.ok(report.why.every((l) => l.endsWith('.')));
});
