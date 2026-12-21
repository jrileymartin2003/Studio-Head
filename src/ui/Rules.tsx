'use client';
import { MOVE_LIMITS, TIERS, boxOfficePoints, resolveWeights } from '../lib/season';
import { resolveConfig } from '../lib/scoring';
import { resolveRules, rosterSize } from '../lib/types';
import type { LeagueState } from './types';

const M = 1_000_000;
const pct = (r: number) => `${Math.round(r * 100)}%`;
const sign = (n: number) => (n > 0 ? `+${n}` : String(n));
const money = (n: number) => (n >= 1000 * M ? `$${n / (1000 * M)}B` : `$${n / M}M`);
const MODE_NAME = { balanced: 'Balanced', box_heavy: 'Box-office heavy', critics_choice: 'Critics’ choice' } as const;

function Sec({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return <section className="card p-3 sm:p-4 flex flex-col gap-3" aria-labelledby={id}><h3 id={id} className="hd text-3xl">{title}</h3>{children}</section>;
}
const Row = ({ k, v }: { k: string; v: React.ReactNode }) => <div className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 border-b border-line/60 py-1.5 last:border-0"><dt className="text-mute">{k}</dt><dd className="font-semibold text-right">{v}</dd></div>;

/** The league's rulebook, written from its own settings. Everyone sees the same page; the Head of Production edits the numbers under League settings. */
export function Rules({ s }: { s: LeagueState }) {
  const rules = resolveRules(s.league);
  const cfg = resolveConfig(s.league.scoringConfig);
  const w = resolveWeights(cfg.emphasis, cfg.weights);
  const custom = !!cfg.weights;
  const roster = rosterSize(rules.squad);
  const screens = rules.squad.slots.map((x) => x.group ?? 'Flex');
  const lates = rules.lateDropsPerSeason;
  const pickup = rules.format === 'pickup';
  const p = rules.pickup;
  return (
    <div className="flex flex-col gap-4">
      {pickup ? (<>
      <Sec id="r-league" title="This league">
        <dl className="text-sm">
          <Row k="Studios" v={`${s.teams.length} of up to ${s.league.maxTeams}`} />
          <Row k="Draft" v={`${p.draftRounds} tentpoles each · ${rules.snake ? 'snake order' : 'same order every round'} · ${rules.pickSeconds}s per pick`} />
          <Row k="Tentpoles" v={`score ${p.tentpoleMultiplier}× their points`} />
          <Row k="Season" v={`${s.matchweeks?.length || p.seasonWeekends} weekends, every studio against the whole league, then awards night`} />
          <Row k="Ranking bonus" v={p.bonus.rankScale ? `+${(s.teams.length - 1) * p.bonus.rankScale} for the best weekend, down to +0 for the worst` : 'off'} />
          <Row k="Weekly pickup" v={`blind bids from a $${p.budget}M season budget · films opening in the next ${p.windowWeekends} weekend${p.windowWeekends === 1 ? '' : 's'}`} />
          <Row k="Cuts" v={`${p.cutsPerSeason} per season, before a film opens`} />
          <Row k="Scoring" v={custom ? `Custom points (started from ${MODE_NAME[cfg.emphasis]})` : MODE_NAME[cfg.emphasis]} />
        </dl>
        <p className="text-xs text-mute">The Head of Production can change these under League settings. Draft rounds and season length lock at the first pick.</p>
      </Sec>
      <Sec id="r-how" title="How the season works">
        <ol className="list-decimal pl-5 text-sm flex flex-col gap-1.5 marker:text-gold">
          <li><span className="font-semibold">Draft your tentpoles.</span> A snake draft of {p.draftRounds} rounds. Tentpoles score {p.tentpoleMultiplier}× their points all season.</li>
          <li><span className="font-semibold">Pick up a film every week.</span> Films opening in the next {p.windowWeekends} weekend{p.windowWeekends === 1 ? '' : 's'} that nobody owns are on the wire. Bid blind on up to 3, best first. Bids lock Thursday at 6:00 PM Eastern. The highest bid wins and pays; a tie goes to the studio lower in the table. You win one film a week, and every bid is shown afterwards.</li>
          <li><span className="font-semibold">Free adds.</span> If you won nothing at the lock, you may take one unclaimed film for $0 until Friday at 6:00 PM Eastern.</li>
          <li><span className="font-semibold">Every film scores.</span> Each film you own scores on its first {cfg.windowWeekends} weekends. There are no lineups to set.</li>
          <li><span className="font-semibold">Everyone against everyone.</span> Each weekend every studio is ranked on its weekend score.{p.bonus.rankScale ? ` First earns +${(s.teams.length - 1) * p.bonus.rankScale}, each place below ${p.bonus.rankScale === 1 ? 'one' : p.bonus.rankScale} less, last +0; tied studios share the points of the places they cover. A weekend where nobody scores earns nobody anything.` : ' The ranking bonus is off in this league.'}</li>
          <li><span className="font-semibold">The table.</span> Your total is every weekend score plus every ranking bonus. The highest total at the end of the season is the Studio Head. Ties go to film points, then first-place weekends.</li>
          <li><span className="font-semibold">The cutting room floor.</span> Drop up to {p.cutsPerSeason} films a season, any time before a film&apos;s opening weekend locks. A pickup refunds half its bid; a tentpole refunds nothing but lets you win a second pickup that week. The film goes back on the wire. Trades are not allowed.</li>
        </ol>
      </Sec>
      <Sec id="r-bonus" title="Weekly bonuses">
        <dl className="text-sm">
          <Row k="Your film is number one at the box office" v={`+${p.bonus.numberOne}`} />
          <Row k={`Sleeper: a pickup bought for $${p.bonus.sleeperMaxBid}M or less opens at Beat or better`} v={`+${p.bonus.sleeper}`} />
          <Row k={`Streak: a pickup ${p.bonus.streakAfter} weeks running, then every week it continues`} v={`+${p.bonus.streak} a week`} />
          <Row k="Two or more of your films open the same weekend" v={`+${p.bonus.openingNight}`} />
          <Row k="Full slate: a film in every genre by the last weekend" v={`+${p.bonus.fullSlate}`} />
        </dl>
        <p className="text-xs text-mute">A film that moves out of the season refunds its bid in full.</p>
      </Sec>
      </>) : (<>
      <Sec id="r-league" title="This league">
        <dl className="text-sm">
          <Row k="Studios" v={`${s.teams.length} of up to ${s.league.maxTeams}`} />
          <Row k="Films per studio" v={`${roster} (${rules.squad.slots.length} on screen, ${rules.squad.bench} on the backlot)`} />
          <Row k="Screens" v={screens.join(' · ')} />
          <Row k="Draft" v={`${rules.snake ? 'Snake order' : 'Same order every round'} · ${rules.pickSeconds}s per pick · ${roster} rounds`} />
          <Row k="Genre rule" v={rules.strictGenres ? 'Every genre screen must stay fillable' : 'Draft anyone'} />
          <Row k="Scoring" v={custom ? `Custom points (started from ${MODE_NAME[cfg.emphasis]})` : MODE_NAME[cfg.emphasis]} />
        </dl>
        <p className="text-xs text-mute">The Head of Production can change these under League settings until the draft starts (the pick timer, late drops and awards can change later).</p>
      </Sec>

      <Sec id="r-how" title="How the season works">
        <ol className="list-decimal pl-5 text-sm flex flex-col gap-1.5 marker:text-gold">
          <li><span className="font-semibold">Draft.</span> Studios take turns picking upcoming films until everyone has {roster}. Every film has a projected opening weekend.</li>
          <li><span className="font-semibold">Set your slate.</span> Each screen shows one genre, and Flex takes any film. Films on the backlot score nothing unless you swap them in.</li>
          <li><span className="font-semibold">Weekends decide it.</span> Each film earns points from its box office, its reviews and how it did against its projection. Points add up all season, and the studio with the most wins.</li>
        </ol>
      </Sec>
      </>)}

      <Sec id="r-score" title="How a film scores">
        <p className="text-sm text-mute">Every film is judged against its <span className="text-ink">own</span> projection, so a small film that blows past its number can beat a giant that only meets its own.</p>
        <div>
          <p className="label mb-1.5">1 · Projection tier (opening weekend vs projection)</p>
          <div className="overflow-x-auto"><table className="w-full text-sm num"><thead><tr className="text-left text-mute"><th className="py-1 pr-3 font-normal">Tier</th><th className="py-1 pr-3 font-normal">Opening vs projection</th><th className="py-1 font-normal text-right">Points</th></tr></thead>
            <tbody>{TIERS.map((t, i) => (
              <tr key={t.key} className="border-t border-line/60"><td className="py-1 pr-3 font-semibold">{t.label}</td>
                <td className="py-1 pr-3 text-mute">{i === 0 ? `under ${pct(t.below)}` : t.below === Infinity ? `${pct(TIERS[i - 1].below)} or more` : `${pct(TIERS[i - 1].below)} to ${pct(t.below)}`}</td>
                <td className={`py-1 text-right font-semibold ${w.tiers[t.key] < 0 ? 'text-bad' : 'text-good'}`}>{sign(w.tiers[t.key])}</td></tr>))}</tbody></table></div>
        </div>
        <div>
          <p className="label mb-1.5">2 · Box office (first {cfg.windowWeekends} weekends, worldwide)</p>
          <p className="text-sm">{w.boMethod === 'linear' ? `${w.boPoints} points for every $10M.` : `Points = ${w.boPoints} × √(gross ÷ $10M). Big grosses keep paying, with diminishing returns so one blockbuster cannot decide everything.`}{w.boCap > 0 ? ` Capped at ${w.boCap} points per film.` : ''}</p>
          <p className="text-sm text-mute num mt-1">{[40 * M, 100 * M, 250 * M, 500 * M, 1000 * M].map((g) => `${money(g)} → ${boxOfficePoints(g, w)}`).join(' · ')}</p>
          <p className="text-sm mt-1">Weekend #1 overall: <span className="font-semibold text-good">+{w.weekendWin}</span> each time.</p>
        </div>
        <div>
          <p className="label mb-1.5">3 · Reviews (critics and audience, each scored on its own)</p>
          <div className="overflow-x-auto"><table className="text-sm num"><thead><tr className="text-left text-mute"><th className="py-1 pr-6 font-normal">Score</th><th className="py-1 pr-6 font-normal text-right">Critics</th><th className="py-1 font-normal text-right">Audience</th></tr></thead>
            <tbody>{['90 or higher', '75 to 89', '60 to 74', '40 to 59', 'Under 40'].map((label, i) => (
              <tr key={label} className="border-t border-line/60"><td className="py-1 pr-6">{label}</td>
                <td className={`py-1 pr-6 text-right font-semibold ${w.critics[i] < 0 ? 'text-bad' : w.critics[i] > 0 ? 'text-good' : 'text-mute'}`}>{sign(w.critics[i])}</td>
                <td className={`py-1 text-right font-semibold ${w.audience[i] < 0 ? 'text-bad' : w.audience[i] > 0 ? 'text-good' : 'text-mute'}`}>{sign(w.audience[i])}</td></tr>))}</tbody></table></div>
          <p className="text-xs text-mute mt-1">Audience uses the audience percent, or CinemaScore when that is what is available.</p>
        </div>
        <div>
          <p className="label mb-1.5">Who set these</p>
          <p className="text-sm">{custom ? `The Head of Production customised the points (started from ${MODE_NAME[cfg.emphasis]}).` : `${MODE_NAME[cfg.emphasis]} scoring, unchanged.`} The Head of Production can adjust every number under League settings until the first weekend is scored.</p>
        </div>
      </Sec>

      {!pickup && (
      <Sec id="r-moves" title="Roster moves">
        <ul className="text-sm flex flex-col gap-1.5 list-disc pl-5 marker:text-gold">
          <li><span className="font-semibold">Swap:</span> trade an unreleased film for a free unreleased one until the Monday of its release week. {MOVE_LIMITS.swapsPerWeek} per week.</li>
          <li><span className="font-semibold">Late drop:</span> {lates > 0 ? `after a film opens on Friday you may drop it until Sunday night and take a free unreleased film. ${lates} per season. The dropped film goes on the claim list.` : 'turned off in this league.'}</li>
          <li><span className="font-semibold">Claim:</span> {lates > 0 ? 'give up an unreleased film for one on the claim list. Claims are settled Monday, worst studio first.' : 'not available while late drops are off.'}</li>
          <li><span className="font-semibold">Pickup limit:</span> {MOVE_LIMITS.pickupsPerSeason} per season across swaps, late drops and claims. Rosters always stay at {roster} films, and a film must fit its genre screen.</li>
        </ul>
      </Sec>
      )}

      <Sec id="r-awards" title="Season awards">
        <p className="text-sm text-mute">Awarded from the numbers when the season ends (the awards poll shows who is ahead). Some add points to the winner’s studio:</p>
        <ul className="text-sm flex flex-col gap-1 list-disc pl-5 marker:text-gold">
          {([['Genre Crown', w.awards.crown, 'highest scoring film in each genre'], ['Eye for Talent', w.awards.eye, 'biggest beat of its projected opening'], ['Sleeper of the Year', w.awards.sleeper, 'best score from a late-round pick'], ['Best Pickup', w.awards.pickup, 'best film added by swap, late drop or claim']] as const).map(([name, pts, what]) => (
            <li key={name}><span className="font-semibold">{name}</span> {pts > 0 ? `+${pts}` : 'trophy only'} · {what}</li>
          ))}
        </ul>
        <p className="text-sm text-mute">Trophies only: Studio of the Year, Best Legs, Critics’ Darling, Crowd Pleaser, Split Decision, Record Opening, Escape Artist, Sold Too Early{rules.razzie ? ', The Razzie' : ''}{rules.biggestLoser ? ', The Turkey' : ''}.</p>
      </Sec>
      <Sec id="r-money" title="Play money only">
        <p className="text-sm text-mute">Studio Head is free. There are no entry fees and no prizes of value. Every budget, bid and fee in $M is play money inside the game: it cannot be bought, sold or cashed out. See the <a href="/terms" className="underline underline-offset-2 hover:text-ink">Terms of Use</a>.</p>
      </Sec>
    </div>
  );
}
