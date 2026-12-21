'use client';
import { useState } from 'react';
import type { PollRow, PollView, Rating } from '../lib/awards';

const RATING: Record<Rating, string> = {
  Called: 'bg-gold/25 text-gold', Safe: 'bg-good/20 text-good', Likely: 'bg-good/10 text-good', Lean: 'bg-ink/10 text-fg', 'Toss-up': 'bg-bad/15 text-bad',
};
const move = (m: number | null) => (m == null || m === 0 ? null : <span className={m > 0 ? 'text-good' : 'text-bad'}>{m > 0 ? '▲' : '▼'}{Math.abs(m)}</span>);

function Row({ r, meId }: { r: PollRow; meId: string | null }) {
  const [open, setOpen] = useState(false);
  const lead = r.contenders[0];
  return (
    <li className="border-b border-line">
      <button type="button" className="w-full flex items-center gap-3 px-3 py-2.5 text-left" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="flex-1 min-w-0">
          <span className="block font-semibold clamp1">{r.name}</span>
          <span className="block text-xs text-mute clamp1">{lead.nominee.label}{r.kind === 'film' && <> · {lead.nominee.ownerId === meId ? 'yours' : lead.nominee.ownerName}</>}{lead.nominee.ownerId === meId && r.kind === 'manager' && ' · you'}</span>
        </span>
        <span className="num text-lg font-semibold">{lead.probability}%</span>
        <span className={`px-2 py-0.5 rounded text-[11px] font-semibold whitespace-nowrap ${RATING[r.rating]}`}>{r.rating}</span>
      </button>
      {r.alert && <p className="px-3 pb-2 text-xs text-gold" role="status">{r.alert}</p>}
      {open && (
        <div className="px-3 pb-3">
          <p className="text-xs text-mute mb-1.5">{r.blurb}</p>
          <ul>
            {r.contenders.map((c) => (
              <li key={c.nominee.key} className="flex items-center gap-2 py-1 border-t border-line first:border-0 text-sm">
                <span className="flex-1 min-w-0"><span className="clamp1">{c.nominee.label}</span><span className="block text-xs text-mute clamp1">{c.nominee.detail}{r.kind === 'film' && <> · {c.nominee.ownerId === meId ? 'you' : c.nominee.ownerName}</>}</span></span>
                <span className="text-xs num">{move(c.move)}</span>
                <span className="num w-10 text-right">{c.probability}%</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}

export function AwardsPoll({ v, meId }: { v: PollView | null; meId: string | null }) {
  const rows = v?.rows ?? [];
  const groups: Array<[string, PollRow[]]> = [['Film awards', rows.filter((r) => r.kind === 'film')], ['Studio awards', rows.filter((r) => r.kind === 'manager')]];
  return (
    <section className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5" aria-label="Awards poll">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <h2 className="font-display font-semibold text-[28px] sm:text-[32px] leading-tight">The awards poll</h2>
        <p className="text-xs text-mute">Monday bulletin · after {v?.weekendsScored ?? 0} weekend{v?.weekendsScored === 1 ? '' : 's'}</p>
      </div>
      <p className="text-sm text-mute mb-3">{v?.headline ?? 'Loading the bulletin…'} Odds are estimates from the current lead and how much of the season is left. Tap a race for the field.</p>
      {groups.map(([title, list]) => list.length > 0 && (
        <div key={title} className="mb-3 last:mb-0">
          <p className="label mb-1.5">{title}</p>
          <ul className="border-t border-ink">{list.map((r) => <Row key={r.id} r={r} meId={meId} />)}</ul>
        </div>
      ))}
    </section>
  );
}
