import { buildPoll, DEFAULT_AWARD_OPTIONS, type PollView } from '../lib/awards';
import { resolveConfig } from '../lib/scoring';
import { resolveWeights } from '../lib/season';
import { resolveRules } from '../lib/types';
import type { Repo } from './repo';
import { getRaceView } from './seasonBoard';
import { HttpError } from './errors';

/** Monday bulletin: odds for every award now, with movement against the previous weekend. */
export async function getPollView(repo: Repo, leagueId: string): Promise<PollView> {
  const league = await repo.getLeague(leagueId);
  if (!league) throw new HttpError(404, 'league not found');
  const rules = resolveRules(league);
  const opts = { ...DEFAULT_AWARD_OPTIONS, razzie: rules.razzie, biggestLoser: rules.biggestLoser, bonuses: resolveWeights(resolveConfig(league.scoringConfig).emphasis, league.scoringConfig.weights).awards };
  const now = await getRaceView(repo, leagueId);
  const prev = now.weekendsScored > 0 ? await getRaceView(repo, leagueId, now.weekendsScored - 1) : null;
  return buildPoll(now, prev, opts);
}
