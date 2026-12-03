'use client';
import { useMemo } from 'react';
import type { PollView } from '../lib/awards';
import type { RaceView } from '../server/seasonBoard';
import { resolveRules } from '../lib/types';
import { AwardsPoll } from './AwardsPoll';
import { Ceremony } from './Ceremony';
import { StudioReport } from './StudioReport';
import { SeasonRace } from './SeasonRace';
import type { LeagueState } from './types';

export function Hub(p: { s: LeagueState; race: RaceView | null; poll: PollView | null }) {
  const meId = p.s.me?.id ?? null;
  const rules = resolveRules(p.s.league);
  const opts = useMemo(() => ({ razzie: rules.razzie, biggestLoser: rules.biggestLoser }), [rules.razzie, rules.biggestLoser]);
  return (
    <div className="flex flex-col gap-4">
      <SeasonRace v={p.race} meId={meId} />
      <AwardsPoll v={p.poll} meId={meId} />
      <Ceremony race={p.race} opts={opts} meId={meId} />
      <StudioReport race={p.race} opts={opts} meId={meId} />
    </div>
  );
}
