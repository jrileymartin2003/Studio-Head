'use client';
import { useMemo, useState } from 'react';
import { computeAwards, type Award, type AwardOptions } from '../lib/awards';
import type { RaceView } from '../server/seasonBoard';

function trophyText(a: Award, final: boolean): string {
  const w = a.nominees[0];
  return `${a.name}${final ? '' : ' (so far)'}: ${w.label}${a.kind === 'film' ? ` (${w.ownerName})` : ''}. ${w.detail}. Studio Head`;
}

function Trophy({ a, final, meId }: { a: Award; final: boolean; meId: string | null }) {
  const [copied, setCopied] = useState(false);
  const w = a.nominees[0];
  const copy = async () => {
    try { await navigator.clipboard.writeText(trophyText(a, final)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard refused: the text is on screen */ }
  };
  return (
    <div className="rounded-lg border border-gold/50 bg-gradient-to-b from-gold/15 to-transparent p-4 text-center">
      <p className="label !text-gold">{a.name}{final ? '' : ' · so far'}</p>
      <p className="font-display font-semibold text-2xl mt-1">{w.label}</p>
      <p className="text-sm text-mute">{a.kind === 'film' ? `${w.ownerId === meId ? 'Your studio' : w.ownerName} · ` : w.ownerId === meId ? 'That’s you · ' : ''}{w.detail}</p>
      {a.bonus > 0 && <p className="text-xs text-gold mt-1">+{a.bonus} bonus points</p>}
      {a.nominees.length > 1 && <p className="text-xs text-mute mt-2">Nominees: {a.nominees.slice(1, 3).map((n) => `${n.label} (${n.detail})`).join(' · ')}</p>}
      <button type="button" onClick={copy} className="mt-3 rounded-md border border-line px-3 py-1 text-xs font-semibold hover:border-mute">{copied ? 'Copied' : 'Copy trophy card'}</button>
    </div>
  );
}

export function Ceremony({ race, opts, meId }: { race: RaceView | null; opts: AwardOptions; meId: string | null }) {
  const awards = useMemo(() => (race ? computeAwards(race, opts) : []), [race, opts]);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const final = race?.season?.status === 'complete';
  const toggle = (id: string) => setShown((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  return (
    <section className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5" aria-label="Awards ceremony">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <h2 className="font-display font-semibold text-xl">The awards ceremony</h2>
        <p className="text-xs text-mute">{final ? 'Final results' : 'Preview: winners so far, not final'}</p>
      </div>
      <p className="text-sm text-mute mb-3">Open each envelope to see who is on top. Trophy cards copy as text you can paste into the group chat.{awards.some((a) => a.bonus > 0) ? ' Genre Crowns, Eye for Talent and Sleeper of the Year pay bonus points once the season is complete.' : ''}</p>
      {awards.length === 0 && <p className="py-6 text-center text-mute">No envelopes yet. Awards open after the first weekend is scored.</p>}
      {awards.length > 0 && <div className="flex gap-2 mb-3"><button type="button" className="rounded-md border border-line px-3 py-1 text-xs font-semibold hover:border-mute" onClick={() => setShown(new Set(shown.size === awards.length ? [] : awards.map((a) => a.id)))}>{shown.size === awards.length ? 'Close all' : 'Open all'}</button></div>}
      <div className="grid gap-3 sm:grid-cols-2">
        {awards.map((a) => shown.has(a.id)
          ? <Trophy key={a.id} a={a} final={!!final} meId={meId} />
          : (
            <button key={a.id} type="button" onClick={() => toggle(a.id)} className="rounded-lg border border-line bg-panel2 p-4 text-center hover:border-gold/60" aria-label={`Open the ${a.name} envelope`}>
              <p className="label">{a.kind === 'film' ? 'Film award' : 'Studio award'}</p>
              <p className="font-display font-semibold text-lg mt-1">{a.name}</p>
              <p className="text-xs text-mute mt-1">{a.blurb}</p>
              <p className="text-xs text-gold mt-2">Open envelope</p>
            </button>
          ))}
      </div>
    </section>
  );
}
