import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState } from '../src/server/actions';
import { DEV_USER, devBotStep, devSimWeek, resetDevWorld } from '../src/server/dev';
import { buildPoll, computeAwards, remainingShare } from '../src/lib/awards';
import { getPollView } from '../src/server/poll';
import { getRaceView } from '../src/server/seasonBoard';

async function draftedWorld() {
  const w = await resetDevWorld();
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  for (let i = 0; i < 80 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  return w;
}

test('awards: nothing before a weekend is scored; after it, winners are the true maxima', async () => {
  const w = await draftedWorld();
  assert.equal(computeAwards(await getRaceView(w.repo, w.leagueId)).length, 0);
  for (let i = 0; i < 6; i++) await devSimWeek();
  const race = await getRaceView(w.repo, w.leagueId);
  const awards = computeAwards(race);
  const film = (id: string) => race.teams.flatMap((t) => t.films).find((f) => f.movieId === id)!;
  const record = awards.find((a) => a.id === 'record')!;
  const maxOpening = Math.max(...race.teams.flatMap((t) => t.films).map((f) => f.opening ?? 0));
  assert.equal(film(record.nominees[0].key).opening, maxOpening);
  const eye = awards.find((a) => a.id === 'eye')!;
  assert.ok(eye.nominees.every((n) => film(n.key).bar! >= 25e6));
  for (let i = 1; i < eye.nominees.length; i++) assert.ok(eye.nominees[i - 1].value >= eye.nominees[i].value);
  const sleeper = awards.find((a) => a.id === 'sleeper');
  if (sleeper) assert.ok(sleeper.nominees.every((n) => (film(n.key).round ?? 0) >= 5));
  const studio = awards.find((a) => a.id === 'studio')!;
  assert.equal(studio.nominees[0].label, race.teams[0].teamName);
  assert.ok(awards.some((a) => a.id.startsWith('crown:')));
  const noJokes = computeAwards(race, { razzie: false, biggestLoser: false });
  assert.ok(!noJokes.some((a) => a.id === 'razzie' || a.id === 'loser'));
});

test('poll: odds sum sensibly, movement appears from the second bulletin, and everything is Called at season end', async () => {
  const w = await draftedWorld();
  await devSimWeek(); await devSimWeek();
  const first = await getPollView(w.repo, w.leagueId);
  assert.ok(first.rows.length > 0);
  for (const r of first.rows) {
    const sum = r.contenders.reduce((a, c) => a + c.probability, 0);
    assert.ok(sum >= 95 && sum <= 105, `${r.name} odds sum ${sum}`);
    assert.ok(r.contenders[0].probability >= r.contenders[r.contenders.length - 1].probability);
    assert.notEqual(r.rating, 'Called');
  }
  assert.ok(first.rows.some((r) => r.contenders.some((c) => c.move !== null)));
  while ((await devSimWeek()).simulated !== null);
  const end = await getPollView(w.repo, w.leagueId);
  assert.equal(remainingShare(await getRaceView(w.repo, w.leagueId)) < 0.5, true);
  assert.ok(end.rows.length >= first.rows.length - 2);
  const none = buildPoll({ season: null, mode: 'balanced', weekendsScored: 0, teams: [] }, null);
  assert.equal(none.rows.length, 0);
  assert.match(none.headline, /No bulletins yet/);
});

test('award bonuses are paid at season end only, and match the awards won', async () => {
  const w = await draftedWorld();
  for (let i = 0; i < 6; i++) await devSimWeek();
  const mid = await getRaceView(w.repo, w.leagueId);
  assert.ok(mid.teams.every((t) => t.bonus === 0), 'no bonuses while the season is running');
  while ((await devSimWeek()).simulated !== null);
  const end = await getRaceView(w.repo, w.leagueId);
  const bonusAwards = computeAwards(end).filter((a) => a.bonus > 0 && a.kind === 'film');
  assert.ok(bonusAwards.length >= 3);
  let expected = 0;
  for (const a of bonusAwards) { const win = a.nominees.filter((n) => n.value === a.nominees[0].value); expected += a.bonus; assert.ok(win.length >= 1); }
  const paid = Math.round(end.teams.reduce((a, t) => a + t.bonus, 0) * 10) / 10;
  assert.equal(paid, Math.round(expected * 10) / 10);
  for (const t of end.teams) {
    const filmsTotal = Math.round(t.films.reduce((a, f) => a + (f.score?.total ?? 0), 0) * 10) / 10;
    assert.equal(t.total, Math.round((filmsTotal + t.bonus) * 10) / 10);
  }
});
