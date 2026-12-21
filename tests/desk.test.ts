import assert from 'node:assert/strict';
import test from 'node:test';
import { autoPick, getLeagueState } from '../src/server/actions';
import { getDeskView, importBoxOffice, importProjections, importReviews } from '../src/server/dataDesk';
import { DEV_USER, devBotStep, resetDevWorld } from '../src/server/dev';
import { HttpError } from '../src/server/errors';
import { getRaceView } from '../src/server/seasonBoard';

test('results desk: only the commissioner, all-or-nothing projections, frozen once the draft starts', async () => {
  const w = await resetDevWorld({ fresh: true, format: 'classic' });
  await assert.rejects(getDeskView(w.repo, 'bot-1', w.leagueId), (e: unknown) => e instanceof HttpError && e.status === 403);

  const desk = await getDeskView(w.repo, DEV_USER, w.leagueId);
  assert.equal(desk.films.length, 40);
  assert.equal(desk.projectionsLocked, false);
  const [a, b] = desk.films;

  // one bad line means nothing is saved, and every problem is listed
  const bad = await importProjections(w.repo, DEV_USER, w.leagueId, `tmdb_id,projection_musd\n${a.tmdbId},123.4\n999,50\n${b.tmdbId},abc`);
  assert.equal(bad.saved, 0);
  assert.equal(bad.problems.length, 2);
  assert.equal((await getDeskView(w.repo, DEV_USER, w.leagueId)).films[0].projectionMusd, a.projectionMusd);

  // by tmdb id and by title (case and punctuation ignored)
  const ok = await importProjections(w.repo, DEV_USER, w.leagueId, `title,tmdb_id,projection_musd\n,${a.tmdbId},123.4\n${b.title.toUpperCase()},,77`);
  assert.deepEqual(ok, { saved: 2, problems: [] });
  const after = (await getDeskView(w.repo, DEV_USER, w.leagueId)).films;
  assert.equal(after.find((f) => f.tmdbId === a.tmdbId)!.projectionMusd, 123.4);
  assert.equal(after.find((f) => f.tmdbId === b.tmdbId)!.projectionMusd, 77);

  await assert.rejects(importProjections(w.repo, DEV_USER, w.leagueId, 'foo,bar\n1,2'), (e: unknown) => e instanceof HttpError && e.status === 422);

  // start the draft: projections freeze
  let st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  for (let i = 0; i < 3 && !st.draft?.complete; i++) {
    if (st.draft?.onTheClock === st.me?.id) await autoPick(w.repo, DEV_USER, w.leagueId);
    else await devBotStep();
    st = await getLeagueState(w.repo, DEV_USER, w.leagueId);
  }
  assert.equal((await getDeskView(w.repo, DEV_USER, w.leagueId)).projectionsLocked, true);
  await assert.rejects(importProjections(w.repo, DEV_USER, w.leagueId, `tmdb_id,projection_musd\n${a.tmdbId},1`), (e: unknown) => e instanceof HttpError && e.status === 409);
});

test('results desk: box office and review imports validate every line and feed the race', async () => {
  const w = await resetDevWorld({ fresh: true, format: 'classic' });
  const desk = await getDeskView(w.repo, DEV_USER, w.leagueId);
  const f = desk.films[0];
  const head = 'tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final';
  const friday = f.releaseDate!;
  const notFriday = await importBoxOffice(w.repo, DEV_USER, w.leagueId, `${head}\n${f.tmdbId},2026-12-17,5,5,,1\n${f.tmdbId},2026-12-18,9,5,,1\n77,2026-12-18,1,1,,1`);
  assert.equal(notFriday.saved, 0);
  assert.equal(notFriday.problems.length, 3);
  assert.match(notFriday.problems.join('|'), /not a Friday/);
  assert.match(notFriday.problems.join('|'), /smaller than the weekend/);
  assert.match(notFriday.problems.join('|'), /not in this league/);
  assert.equal((await importBoxOffice(w.repo, DEV_USER, w.leagueId, 'nope\n1')).saved, 0);

  const good = await importBoxOffice(w.repo, DEV_USER, w.leagueId, `${head}\n${f.tmdbId},2026-12-18,120000000,120000000,,1`);
  assert.deepEqual(good, { saved: 1, problems: [] });
  assert.ok(friday.length === 10);

  const badReview = await importReviews(w.repo, DEV_USER, w.leagueId, `tmdb_id,critics_pct,audience\n${f.tmdbId},101,B+`);
  assert.equal(badReview.saved, 0);
  assert.match(badReview.problems[0], /0 to 100/);
  assert.deepEqual(await importReviews(w.repo, DEV_USER, w.leagueId, `tmdb_id,critics_pct,audience\n${f.tmdbId},88,A-`), { saved: 1, problems: [] });
  assert.equal((await getRaceView(w.repo, w.leagueId)).teams.length, 4);
});
