'use client';
import { useMemo } from 'react';
import type { PollView } from '../lib/awards';
import type { RaceView } from '../server/seasonBoard';
import { resolveConfig } from '../lib/scoring';
import { resolveWeights } from '../lib/season';
import { resolveRules } from '../lib/types';
import { AwardsPoll } from './AwardsPoll';
import { Ceremony } from './Ceremony';
import { Commish } from './Commish';
import { StudioCard } from './StudioCard';
import { Rules } from './Rules';
import { StudioReport } from './StudioReport';
import { SeasonRace } from './SeasonRace';
import type { LeagueState } from './types';

export type HubTab = 'season' | 'rules' | 'settings';
const TABS: Array<{ id: HubTab; label: string }> = [{ id: 'season', label: 'Season' }, { id: 'rules', label: 'Rules & scoring' }, { id: 'settings', label: 'League settings' }];

/** The league page everyone shares. The Head of Production sees the same screens with the settings unlocked, plus the results desk. */
export function Hub(p: {
  board?: React.ReactNode; // pickup leagues: the table and the weekend's ranking
  s: LeagueState; race: RaceView | null; poll: PollView | null; drafted: boolean; tab: HubTab; setTab: (t: HubTab) => void;
  leagueId: string; isDemo: boolean; reload: () => Promise<unknown>; restartDraft: () => void; goDraft: () => void;
}) {
  const meId = p.s.me?.id ?? null;
  const rules = resolveRules(p.s.league);
  const cfg = resolveConfig(p.s.league.scoringConfig);
  const bonuses = resolveWeights(cfg.emphasis, cfg.weights).awards;
  const key = JSON.stringify(bonuses);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const opts = useMemo(() => ({ razzie: rules.razzie, biggestLoser: rules.biggestLoser, bonuses }), [rules.razzie, rules.biggestLoser, key]);
  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" aria-label="League pages" className="flex gap-5 sm:gap-8 overflow-x-auto border-b border-line [scrollbar-width:none] [mask-image:linear-gradient(90deg,#000_82%,transparent)] sm:[mask-image:none]">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={p.tab === t.id} onClick={() => p.setTab(t.id)}
            className={`relative py-3 font-cond text-[16px] font-semibold uppercase tracking-[.14em] whitespace-nowrap transition-colors ${p.tab === t.id ? 'text-gold after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:bg-gold' : 'text-mute hover:text-ink'}`}>{t.label}</button>
        ))}
      </div>
      {p.tab === 'season' && (p.drafted ? (
        <>
          {p.board}
          {!p.board && <SeasonRace v={p.race} meId={meId} />}
          <AwardsPoll v={p.poll} meId={meId} />
          <Ceremony race={p.race} opts={opts} meId={meId} members={p.s.members ?? []} />
          <StudioReport race={p.race} opts={opts} meId={meId} />
        </>
      ) : (
        <div className="card p-8 text-center text-mute flex flex-col items-center gap-3">The season race opens once the draft is finished. Until then, read the rules{p.s.me ? ' or head to the draft.' : '.'}
          <div className="flex gap-2"><button type="button" className="rounded-full border border-line px-4 py-1.5 text-sm font-semibold text-ink hover:border-mute" onClick={() => p.setTab('rules')}>Rules & scoring</button><button type="button" className="rounded-md border border-gold/60 text-gold px-3 py-1.5 text-sm font-semibold" onClick={p.goDraft}>Go to the draft</button></div>
        </div>
      ))}
      {p.tab === 'rules' && <Rules s={p.s} />}
      {p.tab === 'settings' && <><StudioCard s={p.s} isDemo={p.isDemo} reload={p.reload} /><Commish s={p.s} leagueId={p.leagueId} isDemo={p.isDemo} reload={p.reload} restartDraft={p.restartDraft} /></>}
    </div>
  );
}
