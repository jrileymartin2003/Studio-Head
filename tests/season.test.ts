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
