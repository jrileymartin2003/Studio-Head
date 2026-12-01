'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClubMovie, DiaryEntry, Rec, TasteProfile } from '../../lib/club';
import { applyFilters, NO_FILTERS, type Filters } from '../../lib/clubFilters';
import { Btn, Poster } from '../Atoms';
import { FilterBar } from './FilterBar';
import type { WatchApi } from './useWatchlist';

interface RecResp { recs: Rec[]; taste: TasteProfile; engine: 'claude' | 'tmdb' | 'catalog'; note?: string }
const ENGINE: Record<RecResp['engine'], string> = { claude: 'Picks and reasons by Claude', tmdb: 'Matched through TMDB similar films', catalog: 'From the built-in film list' };
const sig = (e: DiaryEntry[]) => e.map((x) => `${x.key}:${x.rating}`).sort().join('|');
const trailer = (m: ClubMovie) => `https://www.youtube.com/results?search_query=${encodeURIComponent(`${m.title} ${m.year} official trailer`)}`;

export function Discover({ entries, ready, watch, openLog, goDiary }: { entries: DiaryEntry[]; ready: boolean; watch: WatchApi; openLog: (m: ClubMovie) => void; goDiary: () => void }) {
  const ratedCount = entries.filter((e) => e.rating > 0).length;
  const [data, setData] = useState<RecResp | null>(null);
  const [usedSig, setUsedSig] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const started = useRef(false);
  const [flt, setFlt] = useState<Filters>(NO_FILTERS);

  const run = useCallback(async () => {
    setBusy(true); setErr(null);
    try {
      const r = await fetch('/api/club/recs', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entries }) });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error ?? 'could not get picks');
      setData(body); setUsedSig(sig(entries)); setHidden(new Set());
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [entries]);

  // Arriving from the Daily Matinee actor spotlight: start with that actor filtered.
  useEffect(() => {
    try { const a = sessionStorage.getItem('studiohead.discover.actor'); if (a) { sessionStorage.removeItem('studiohead.discover.actor'); setFlt((f) => ({ ...f, actor: a })); } } catch { /* no prefill */ }
  }, []);
  useEffect(() => { if (ready && ratedCount >= 3 && !started.current) { started.current = true; run(); } }, [ready, ratedCount, run]);

  if (!ready) return null;
  if (ratedCount < 3) {
    return (
      <div className="card p-6 text-center">
        <p className="font-display font-semibold text-xl">Rate {3 - ratedCount} more {3 - ratedCount === 1 ? 'film' : 'films'} to unlock your picks</p>
        <p className="text-sm text-mute mt-1">Discover learns from what you love and what you do not, so log a mix.</p>
        <div className="mt-3"><Btn kind="gold" onClick={goDiary}>Go to your diary</Btn></div>
      </div>
    );
  }
  const stale = data && usedSig !== sig(entries);
  const pool = data?.recs.filter((r) => !hidden.has(r.key)) ?? [];
  const shown = applyFilters(pool, flt);
  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4 marquee pt-6 pb-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="label !text-gold">Your taste</p>
            {data ? (
              <p className="mt-1 text-sm">
                {data.taste.genres.filter((g) => g.weight > 0).slice(0, 4).map((g) => g.name).join(' · ') || 'Still learning'}
                <span className="text-mute"> · {data.taste.rated} films, average <span className="num">{data.taste.avg.toFixed(1)}</span> ★</span>
              </p>
            ) : <p className="mt-1 text-sm text-mute">Reading your diary…</p>}
          </div>
          <Btn kind="gold" disabled={busy} onClick={run}>{busy ? 'Finding films…' : stale ? 'Refresh with new ratings' : 'Refresh picks'}</Btn>
        </div>
        {data && <p className="text-[11px] text-mute mt-2">{ENGINE[data.engine]}.{data.engine !== 'claude' && ' Add ANTHROPIC_API_KEY to .env.local for a personal reason on every pick.'}</p>}
        {data?.note && <p className="text-[11px] text-mute mt-1">{data.note}</p>}
      </section>
      {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad text-sm">{err}</p>}
      {data && pool.length > 0 && <FilterBar items={pool} value={flt} onChange={setFlt} shown={shown.length} noun="picks" />}
      {shown.length === 0 && data && !busy && <div className="card p-6 text-center text-mute">{pool.length > 0 ? 'No picks match those filters. Clear a filter to see more.' : 'No picks left. Press refresh, or log more films.'}</div>}
      <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {shown.map((r) => (
          <li key={r.key} className="card p-3 flex gap-3 min-w-0 animate-rise">
            <Poster title={r.title} posterPath={r.posterPath} year={r.year} className="w-[84px] sm:w-24 self-start" />
            <div className="min-w-0 flex-1 flex flex-col gap-1.5">
              <div>
                <h3 className="font-display font-semibold text-base leading-tight">{r.title}</h3>
                <p className="text-xs text-mute num">{[r.year, r.director, r.studio].filter(Boolean).join(' · ')}</p>
                {r.cast && r.cast.length > 0 && <p className="text-xs text-mute clamp1">With {r.cast.slice(0, 3).join(', ')}</p>}
              </div>
              {r.genres.length > 0 && <p className="flex flex-wrap gap-1">{r.genres.slice(0, 3).map((g) => <span key={g} className="rounded-[4px] bg-white/5 px-1.5 label">{g}</span>)}</p>}
              <p className="text-sm leading-snug">{r.why}</p>
              <div className="mt-auto pt-1 flex flex-wrap items-center gap-2">
                <Btn small kind="gold" onClick={() => openLog(r)}>Seen it? Log</Btn>
                <Btn small onClick={() => (watch.has(r.key) ? watch.remove(r.key) : watch.add(r))}>{watch.has(r.key) ? 'On watchlist ✓' : '+ Watchlist'}</Btn>
                <a href={trailer(r)} target="_blank" rel="noreferrer" className="text-xs font-semibold text-mute hover:text-ink underline underline-offset-2">Trailer ↗</a>
                <button type="button" className="ml-auto text-xs text-mute hover:text-bad" onClick={() => setHidden((h) => new Set(h).add(r.key))}>Not for me</button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
