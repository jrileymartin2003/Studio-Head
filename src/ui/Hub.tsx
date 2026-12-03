'use client';
import type { PollView } from '../lib/awards';
import type { RaceView } from '../server/seasonBoard';
import { AwardsPoll } from './AwardsPoll';
import { SeasonRace } from './SeasonRace';
import type { LeagueState } from './types';

export function Hub(p: { s: LeagueState; race: RaceView | null; poll: PollView | null }) {
  const meId = p.s.me?.id ?? null;
  return (
    <div className="flex flex-col gap-4">
      <SeasonRace v={p.race} meId={meId} />
      <AwardsPoll v={p.poll} meId={meId} />
    </div>
  );
}
