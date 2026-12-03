import assert from 'node:assert/strict';
import test from 'node:test';
import { basePoints, explainScore, legsBonus, reviewTierPoints, scoreFilm, teamSeasonTotal, tierFor } from '../src/lib/season';
import { DEFAULT_RULES, resolveRules } from '../src/lib/types';

const M = 1_000_000;

test('tier boundaries use actual / bar', () => {
  const key = (r: number) => tierFor(r).key;
  assert.equal(key(0.59), 'bust');
  assert.equal(key(0.6), 'miss');
  assert.equal(key(0.89), 'miss');
  assert.equal(key(0.9), 'on_target');
  assert.equal(key(1.09), 'on_target');
  assert.equal(key(1.1), 'beat');
  assert.equal(key(1.5), 'smash');
  assert.equal(key(2.5), 'breakout');
  assert.equal(key(NaN), 'bust');
});

test('base points have diminishing returns: 4x the gross is 2x the base', () => {
  assert.equal(basePoints(100 * M), 19);
  assert.ok(Math.abs(basePoints(400 * M) - 2 * basePoints(100 * M)) < 0.2);
  assert.equal(basePoints(0), 0);
});

test('a $100M film that makes $300M beats an $800M film that makes $500M', () => {
  const small = scoreFilm({ windowGross: 300 * M, bar: 100 * M });
  const big = scoreFilm({ windowGross: 500 * M, bar: 800 * M });
  assert.equal(small.tier?.key, 'breakout');
  assert.equal(big.tier?.key, 'miss');
  assert.ok(small.total > big.total);
});

test('a big film that meets its bar still outscores a small film that meets its bar', () => {
  const big = scoreFilm({ windowGross: 800 * M, bar: 800 * M });
  const small = scoreFilm({ windowGross: 100 * M, bar: 100 * M });
  assert.ok(big.total > small.total);
});

test('weekend #1 bonus and legs bonus', () => {
  assert.equal(scoreFilm({ windowGross: 100 * M, bar: 100 * M, weekendWins: 2 }).weekendBonus, 10);
  assert.equal(legsBonus(0), 0);
  assert.equal(legsBonus(2), 10);
  assert.equal(legsBonus(9), 15);
});

test('review tiers', () => {
  assert.equal(reviewTierPoints(95), 20);
  assert.equal(reviewTierPoints(75), 10);
  assert.equal(reviewTierPoints(60), 3);
  assert.equal(reviewTierPoints(40), -5);
  assert.equal(reviewTierPoints(39), -12);
  assert.equal(reviewTierPoints(null), 0);
});

test('modes scale base and reviews but never the projection tier', () => {
  const input = { windowGross: 100 * M, bar: 100 * M, criticsPct: 90, audiencePct: 90 };
  const bal = scoreFilm({ ...input, mode: 'balanced' });
  const box = scoreFilm({ ...input, mode: 'box_heavy' });
  const crit = scoreFilm({ ...input, mode: 'critics_choice' });
  assert.equal(bal.tierPoints, box.tierPoints);
  assert.equal(bal.tierPoints, crit.tierPoints);
  assert.ok(box.base > bal.base && crit.base < bal.base);
  assert.ok(crit.critics > bal.critics && box.critics < bal.critics);
});

test('no projection means no tier, and the breakdown explains itself', () => {
  const s = scoreFilm({ windowGross: 100 * M, bar: null });
  assert.equal(s.tier, null);
  assert.equal(s.total, s.base);
  const e = scoreFilm({ windowGross: 150 * M, bar: 100 * M, weekendWins: 1 });
  assert.match(explainScore(e), /^Smash \(150% of bar\)/);
  assert.equal(teamSeasonTotal([e, s]), Math.round((e.total + s.total) * 10) / 10);
});

test('late drops per season default to 2 and the commissioner can change it within 0 to 6', () => {
  assert.equal(DEFAULT_RULES.lateDropsPerSeason, 2);
  assert.equal(resolveRules(null).lateDropsPerSeason, 2);
  const withRules = (n: unknown) => resolveRules({ scoringConfig: { rules: { lateDropsPerSeason: n as number } } }).lateDropsPerSeason;
  assert.equal(withRules(0), 0);
  assert.equal(withRules(4), 4);
  assert.equal(withRules(99), 6);
  assert.equal(withRules(-3), 0);
  assert.equal(withRules('x'), 2);
});

import { boxOfficePoints, presetWeights, resolveWeights, reviewPoints } from '../src/lib/season';
import { updateLeagueSettings } from '../src/server/actions';
import { HttpError } from '../src/server/errors';
import { MemoryRepo } from '../src/server/memoryRepo';

test('weights: a mode preset reproduces the old scoring exactly', () => {
  for (const mode of ['balanced', 'box_heavy', 'critics_choice'] as const) {
    const input = { windowGross: 180 * M, bar: 100 * M, criticsPct: 83, audiencePct: 91, weekendWins: 1 };
    assert.deepEqual(scoreFilm({ ...input, mode }), scoreFilm({ ...input, weights: presetWeights(mode) }));
  }
});

test('weights: straight box office points, caps and a cult-favorite review table', () => {
  const linear = { ...presetWeights(), boMethod: 'linear' as const, boPoints: 5 };
  assert.equal(boxOfficePoints(100 * M, linear), 50); // 5 points per $10M
  assert.equal(boxOfficePoints(100 * M, { ...linear, boCap: 30 }), 30);
  assert.equal(boxOfficePoints(0, linear), 0);
  const cult = { ...presetWeights(), critics: [20, 10, 3, 0, 0] as [number, number, number, number, number] }; // a bad critic score never hurts
  assert.equal(reviewPoints(12, cult.critics), 0);
  assert.equal(reviewPoints(95, cult.critics), 20);
  const noCritics = { ...presetWeights(), critics: [0, 0, 0, 0, 0] as [number, number, number, number, number] };
  const a = scoreFilm({ windowGross: 50 * M, bar: 50 * M, criticsPct: 5, audiencePct: 92, weights: noCritics });
  assert.equal(a.critics, 0); assert.equal(a.audience, 20);
  const custom = { ...presetWeights(), tiers: { ...presetWeights().tiers, bust: 0 }, weekendWin: 12 };
  assert.equal(scoreFilm({ windowGross: 1 * M, bar: 100 * M, tierRatio: 0.1, weekendWins: 2, weights: custom }).tierPoints, 0);
  assert.equal(scoreFilm({ windowGross: 1 * M, bar: 100 * M, weekendWins: 2, weights: custom }).weekendBonus, 24);
});

test('weights: resolveWeights falls back to the mode for anything missing or invalid', () => {
  assert.deepEqual(resolveWeights('balanced', null), presetWeights('balanced'));
  const w = resolveWeights('box_heavy', { boPoints: 9, tiers: { beat: 99 } as never, critics: [1, 2] as never });
  assert.equal(w.boPoints, 9); assert.equal(w.tiers.beat, 99); assert.equal(w.tiers.bust, -30);
  assert.deepEqual(w.critics.slice(0, 2), [1, 2]); assert.equal(w.critics[4], presetWeights('box_heavy').critics[4]);
});

test('settings: commissioner saves custom weights, they come back, can be reset, and lock after scoring starts', async () => {
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Weights League', ownerId: 'c1', maxTeams: 4, scoringConfig: {} });
  const base = (await updateLeagueSettings(repo, 'c1', league.id, {}));
  assert.equal(base.customWeights, false);
  const w = { ...base.weights, boMethod: 'linear' as const, boPoints: 5, critics: [20, 10, 3, 0, 0] };
  const saved = await updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: w } });
  assert.equal(saved.customWeights, true); assert.equal(saved.weights.boPoints, 5); assert.deepEqual(saved.weights.critics, [20, 10, 3, 0, 0]);
  await assert.rejects(() => updateLeagueSettings(repo, 'c2', league.id, { scoring: { weights: w } }), (e) => e instanceof HttpError && e.status === 403);
  for (const bad of [{ ...w, boMethod: 'x' }, { ...w, boPoints: 500 }, { ...w, critics: [1, 2, 3] }, { ...w, tiers: { ...w.tiers, beat: 9999 } }]) {
    await assert.rejects(() => updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: bad } }), (e) => e instanceof HttpError && e.status === 422);
  }
  const reset = await updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: null } });
  assert.equal(reset.customWeights, false); assert.equal(reset.weights.boMethod, 'curve');
});

test('weights: award bonuses default to 20/20/15/15, can be set or zeroed, and bad values are refused', async () => {
  assert.deepEqual(presetWeights().awards, { crown: 20, eye: 20, sleeper: 15, pickup: 15 });
  assert.equal(resolveWeights('balanced', { awards: { crown: 7 } as never }).awards.eye, 20);
  const repo = new MemoryRepo();
  const league = await repo.createLeague({ name: 'Bonus League', ownerId: 'c1', maxTeams: 4, scoringConfig: {} });
  const base = await updateLeagueSettings(repo, 'c1', league.id, {});
  const saved = await updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: { ...base.weights, awards: { crown: 0, eye: 50, sleeper: 10, pickup: 5 } } } });
  assert.deepEqual(saved.weights.awards, { crown: 0, eye: 50, sleeper: 10, pickup: 5 });
  const { awards, ...noAwards } = base.weights; void awards; // an older client that omits awards gets the standard bonuses
  assert.deepEqual((await updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: noAwards } })).weights.awards, { crown: 20, eye: 20, sleeper: 15, pickup: 15 });
  await assert.rejects(() => updateLeagueSettings(repo, 'c1', league.id, { scoring: { weights: { ...base.weights, awards: { crown: -1, eye: 1, sleeper: 1, pickup: 1 } } } }), (e) => e instanceof HttpError && e.status === 422);
});
