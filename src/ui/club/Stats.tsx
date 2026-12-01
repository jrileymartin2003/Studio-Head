'use client';
import { useMemo, useState } from 'react';
import type { DiaryEntry } from '../../lib/club';
import { yearsOf, yearStats } from '../../lib/clubExtras';
import { Btn, Poster } from '../Atoms';
import { ShareDialog } from './ShareDialog';
import { StarText } from './Stars';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function Bars({ items, max, label }: { items: Array<{ k: string; n: number; hot?: boolean }>; max: number; label: string }) {
  return (
    <div className="flex items-end gap-1 h-28" role="img" aria-label={label}>
      {items.map((b) => (
        <div key={b.k} className="flex-1 min-w-0 flex flex-col items-center justify-end h-full gap-1" title={`${b.k}: ${b.n}`}>
          <span className="num text-[10px] text-mute">{b.n || ''}</span>
          <div className={`w-full rounded-t ${b.hot ? 'bg-gold' : 'bg-curtain'}`} style={{ height: `${max ? (b.n / max) * 70 : 0}%`, minHeight: b.n ? 3 : 0 }} />
          <span className="text-[10px] text-mute">{b.k}</span>
        </div>
      ))}
    </div>
  );
}

export function Stats({ entries, ready, goDiary }: { entries: DiaryEntry[]; ready: boolean; goDiary: () => void }) {
  const years = useMemo(() => yearsOf(entries), [entries]);
  const [pick, setPick] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const undated = useMemo(() => entries.filter((e) => !e.watchedOn).length, [entries]);
  const year = pick && years.includes(pick) ? pick : years[0];
  const s = useMemo(() => (year ? yearStats(entries, year) : null), [entries, year]);
  if (!ready) return null;
  if (!s) return <div className="card p-6 text-center"><p className="font-display font-semibold text-xl">{undated ? 'No dated films yet' : 'No films logged yet'}</p><p className="text-sm text-mute mt-1">{undated ? `${undated} ${undated === 1 ? 'film is' : 'films are'} saved as “a while ago”, which stays out of Year in film. Log a film with a date and it shows up here.` : 'Your year in film fills in as you log what you watch.'}</p><div className="mt-3"><Btn kind="gold" onClick={goDiary}>Go to your diary</Btn></div></div>;
  const gmax = Math.max(1, ...s.genres.map((g) => g.count));
  const pmax = Math.max(1, ...s.perMonth);
  const bmax = Math.max(1, ...s.buckets);
  const placeTotal = Object.values(s.places).reduce((a, b) => a + b, 0);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm"><span className="label">Year</span>
          <select value={year} onChange={(e) => setPick(e.target.value)} className="rounded-md border border-line bg-panel2 px-2 py-1 num">{years.map((y) => <option key={y}>{y}</option>)}</select></label>
        <Btn onClick={() => setSharing(true)}>Make a share image</Btn>
      </div>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Headline numbers">
        {[['Films watched', String(s.count)], ['Average rating', s.rated ? s.avg.toFixed(1) + ' ★' : '—'], ['Rewatches', String(s.rewatches)], ['Busiest month', s.busiestMonth === null ? '—' : `${MONTHS[s.busiestMonth]} (${s.perMonth[s.busiestMonth]})`]].map(([l, v]) => (
          <div key={l} className="card px-3 py-2.5 min-w-0"><p className="label">{l}</p><p className="num text-lg font-semibold mt-0.5 clamp1">{v}</p></div>
        ))}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="card p-4"><h3 className="label mb-3">Films per month</h3><Bars label="Films per month" max={pmax} items={s.perMonth.map((n, i) => ({ k: MONTHS[i], n, hot: i === s.busiestMonth }))} /></section>
        <section className="card p-4"><h3 className="label mb-3">How you rate</h3>
          {s.rated ? <Bars label="Rating distribution" max={bmax} items={s.buckets.map((n, i) => ({ k: i % 2 ? String((i + 1) / 2) : '', n, hot: false }))} /> : <p className="text-sm text-mute">Rate a few films to see this.</p>}
          <p className="text-[11px] text-mute mt-2">Half-star steps from ½ to 5 stars.</p></section>
        <section className="card p-4"><h3 className="label mb-3">Top genres</h3>
          <ul className="flex flex-col gap-2">{s.genres.map((g) => <li key={g.name} className="flex items-center gap-2 text-sm"><span className="w-24 shrink-0 clamp1">{g.name}</span><span className="flex-1 h-2.5 rounded bg-white/10 overflow-hidden"><span className="block h-full bg-gold" style={{ width: `${(g.count / gmax) * 100}%` }} /></span><span className="num text-xs text-mute w-5 text-right">{g.count}</span></li>)}</ul>
          {s.directors.length > 0 && <p className="text-xs text-mute mt-3">Most-watched director: <span className="text-ink font-semibold">{s.directors[0].name}</span> ({s.directors[0].count})</p>}</section>
        <section className="card p-4"><h3 className="label mb-3">Where you watched</h3>
          {placeTotal ? <ul className="flex flex-col gap-2">{Object.entries(s.places).map(([p, n]) => <li key={p} className="flex items-center gap-2 text-sm"><span className="w-24 shrink-0">{p}</span><span className="flex-1 h-2.5 rounded bg-white/10 overflow-hidden"><span className="block h-full bg-curtain" style={{ width: `${(n / placeTotal) * 100}%` }} /></span><span className="num text-xs text-mute w-5 text-right">{n}</span></li>)}</ul> : <p className="text-sm text-mute">Mark Theater, Streaming or Home when you log a film.</p>}</section>
      </div>

      {s.best.length > 0 && (
        <section className="card p-4"><h3 className="label mb-3">Highest rated of {year}</h3>
          <ul className="grid grid-cols-3 gap-3 max-w-md">{s.best.map((m) => <li key={m.key}><Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-full" /><p className="text-[12px] font-semibold leading-tight mt-1 line-clamp-1">{m.title}</p><StarText rating={m.rating} className="text-[12px]" /></li>)}</ul>
          {s.lowest && <p className="text-xs text-mute mt-3">Lowest rated: <span className="text-ink">{s.lowest.title}</span> <StarText rating={s.lowest.rating} /></p>}</section>
      )}
      {undated > 0 && <p className="text-xs text-mute">{undated} {undated === 1 ? 'film' : 'films'} saved as “a while ago” {undated === 1 ? 'is' : 'are'} not counted here.</p>}
      {sharing && <ShareDialog card={{ kind: 'year', stats: s }} onClose={() => setSharing(false)} />}
    </div>
  );
}
