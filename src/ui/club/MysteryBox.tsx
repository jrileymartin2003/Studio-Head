'use client';
import { useRef, useState } from 'react';
import type { ClubMovie, DiaryEntry, Rec } from '../../lib/club';
import { Btn, Poster } from '../Atoms';
import type { WatchApi } from './useWatchlist';

export const BOX_UNLOCK = 10;
const sig = (e: DiaryEntry[]) => e.map((x) => `${x.key}:${x.rating}`).sort().join('|');
const trailer = (m: ClubMovie) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year} official trailer`)}`;

function BoxIcon({ open, className = '' }: { open: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 26 L32 36 L54 26 V50 L32 60 L10 50 Z" fill="rgba(140,100,55,.28)" />
      <path d="M32 36 V60" />
      <path d="M21 31 L43 21" strokeDasharray="3 3" opacity=".6" />
      <g style={{ transformOrigin: '10px 26px', transform: open ? 'rotate(-28deg) translate(-2px,-6px)' : 'none', transition: 'transform 500ms cubic-bezier(.23,1,.32,1)' }}>
        <path d="M10 26 L32 16 L54 26 L32 36 Z" fill="rgba(140,100,55,.4)" />
      </g>
    </svg>
  );
}

/**
 * "What's in the box?" One random recommendation from the same engine as Discover, picked from your strongest matches.
 * Locked until the diary holds BOX_UNLOCK films, so there is enough taste to go on.
 */
export function MysteryBox({ entries, watch, openLog }: { entries: DiaryEntry[]; watch: WatchApi; openLog: (m: ClubMovie) => void }) {
  const count = entries.length;
  const locked = count < BOX_UNLOCK;
  const [rec, setRec] = useState<Rec | null>(null);
  const [busy, setBusy] = useState(false);
  const [shaking, setShaking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const cache = useRef<{ sig: string; recs: Rec[] } | null>(null);
  const shown = useRef(new Set<string>());

  const open = async () => {
    if (locked || busy) return;
    setBusy(true); setErr(null); setShaking(true);
    const wait = new Promise((r) => setTimeout(r, window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 0 : 900));
    try {
      const s = sig(entries);
      if (!cache.current || cache.current.sig !== s) {
        const r = await fetch('/api/club/recs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entries }) });
        const body = await r.json();
        if (!r.ok) throw new Error(body.error ?? 'The box was empty. Try again.');
        cache.current = { sig: s, recs: body.recs ?? [] };
        shown.current.clear();
      }
      // Draw from the strongest matches, skipping anything already in the diary, on the watchlist or pulled this visit.
      const fresh = cache.current.recs.filter((x) => !shown.current.has(x.key) && !watch.has(x.key));
      if (fresh.length === 0) shown.current.clear();
      const pool = (fresh.length ? fresh : cache.current.recs).slice(0, 10);
      if (pool.length === 0) throw new Error('Nothing in the box yet. Rate a few more films.');
      const pick = pool[Math.floor(Math.random() * pool.length)];
      shown.current.add(pick.key);
      await wait;
      setRec(pick);
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); setShaking(false); }
  };

  return (
    <section className="card p-5 sm:p-6 relative overflow-hidden" aria-labelledby="box-h">
      <div className="flex flex-wrap items-center gap-5">
        <button type="button" onClick={open} disabled={locked || busy} aria-describedby="box-note"
          className={`press shrink-0 grid place-items-center size-[92px] border transition-colors ${locked ? 'border-line text-mute cursor-not-allowed opacity-60' : 'border-[#7a5a3a] text-[#c9a878] hover:border-gold hover:text-gold'}`}>
          <span className="sr-only">{locked ? 'Locked' : rec ? 'Open another box' : 'Open the box'}</span>
          <BoxIcon open={!!rec && !busy} className={`size-16 ${shaking ? 'animate-[shake_.18s_steps(2)_infinite]' : ''}`} />
        </button>
        <div className="min-w-0 flex-1">
          <h3 id="box-h" className="titlecard !text-[clamp(26px,3vw,36px)]">What’s in the box?</h3>
          <p id="box-note" className="text-[13px] text-mute mt-1.5">
            {locked
              ? <>Log {BOX_UNLOCK - count} more {BOX_UNLOCK - count === 1 ? 'film' : 'films'} to unlock it. One random pick, chosen from what you love.</>
              : busy ? 'Something’s in there…' : rec ? 'Not this one? Open another.' : 'One random film, chosen from what you love. Open it if you dare.'}
          </p>
          {locked && (
            <div className="mt-3 flex items-center gap-3">
              <div className="h-1 flex-1 max-w-[240px] bg-ink/10 overflow-hidden"><div className="h-full bg-gold" style={{ width: `${(count / BOX_UNLOCK) * 100}%` }} /></div>
              <span className="num text-xs text-mute">{count} / {BOX_UNLOCK}</span>
            </div>
          )}
        </div>
      </div>
      {err && <p role="alert" className="text-sm text-bad mt-3">{err}</p>}
      {rec && !locked && (
        <div key={rec.key} className="mt-5 pt-5 border-t border-line flex gap-4 animate-rise" aria-live="polite">
          <Poster title={rec.title} posterPath={rec.posterPath} year={rec.year} className="w-[96px] sm:w-[120px] self-start poster-in" />
          <div className="min-w-0 flex-1 flex flex-col gap-2">
            <p className="marker text-ember text-[17px] -rotate-1">inside the box:</p>
            <h4 className="font-display font-semibold text-[26px] leading-tight">{rec.title}</h4>
            <p className="text-xs text-mute num">{[rec.year, rec.director, rec.genres.slice(0, 3).join(' · ')].filter(Boolean).join(' · ')}</p>
            <p className="text-sm leading-snug">{rec.why}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <Btn small kind="gold" onClick={() => openLog(rec)}>Seen it? Log</Btn>
              <Btn small onClick={() => (watch.has(rec.key) ? watch.remove(rec.key) : watch.add(rec))}>{watch.has(rec.key) ? 'On watchlist ✓' : '+ Watchlist'}</Btn>
              <a href={trailer(rec)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-mute hover:text-ink underline underline-offset-2">Trailer ↗</a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
