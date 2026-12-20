'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { TOP_N } from '../../lib/club';
import type { ClubMovie, DiaryEntry } from '../../lib/club';
import { Btn, Poster, XMark } from '../Atoms';
import { StarText } from './Stars';
import { ShareDialog } from './ShareDialog';
import type { Top10Api } from './useTop10';

export function Top10({ top, entries }: { top: Top10Api; entries: DiaryEntry[] }) {
  const [picking, setPicking] = useState<number | null>(null); // rank to insert at
  const [sharing, setSharing] = useState(false);
  const ratingOf = useMemo(() => new Map(entries.map((e) => [e.key, e.rating])), [entries]);
  const full = top.items.length >= TOP_N;
  const rows = Array.from({ length: TOP_N }, (_, i) => top.items[i] ?? null);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mute max-w-2xl">A living list. Add a film at any rank and everything below it shifts down; when the list is full, a new entry bumps #10 off. Change it whenever your taste does.</p>
      <ol className="flex flex-col gap-2" aria-label="Your Top 10">
        {rows.map((m, i) => (
          <li key={m?.key ?? `empty-${i}`} className={`card flex items-center gap-3 p-2.5 sm:p-3 ${m ? '' : 'border-dashed bg-transparent'}`}>
            <span className={`font-display font-bold w-9 sm:w-11 text-center shrink-0 leading-none ${i < 3 && m ? 'text-gold text-3xl glow' : 'text-mute text-2xl'}`} aria-hidden="true">{i + 1}</span>
            {m ? (
              <>
                <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-11 sm:w-12" />
                <div className="min-w-0 flex-1">
                  <p className="font-display font-semibold leading-tight line-clamp-2">{m.title}</p>
                  <p className="text-xs text-mute clamp1">{[m.year, m.director, m.genres.slice(0, 2).join(' · ')].filter(Boolean).join(' · ')}</p>
                  {(ratingOf.get(m.key) ?? 0) > 0 && <StarText rating={ratingOf.get(m.key)!} className="text-xs" />}
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button type="button" aria-label={`Move ${m.title} up`} disabled={i === 0} onClick={() => top.move(i, -1)} className="size-8 rounded-md border border-line text-mute hover:text-ink hover:border-mute disabled:opacity-30 disabled:cursor-not-allowed">▲</button>
                  <button type="button" aria-label={`Move ${m.title} down`} disabled={i === top.items.length - 1} onClick={() => top.move(i, 1)} className="size-8 rounded-md border border-line text-mute hover:text-ink hover:border-mute disabled:opacity-30 disabled:cursor-not-allowed">▼</button>
                  <button type="button" aria-label={`Remove ${m.title}`} onClick={() => top.remove(i)} className="size-8 rounded-md border border-line text-mute hover:text-bad hover:border-bad"><XMark /></button>
                </div>
              </>
            ) : (
              <>
                <p className="flex-1 text-sm text-mute">Empty</p>
                <Btn small onClick={() => setPicking(i + 1)}>Add a film at #{i + 1}</Btn>
              </>
            )}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2"><Btn kind="gold" onClick={() => setPicking(full ? 1 : top.items.length + 1)}>{full ? 'Add a film (bumps #10 off)' : 'Add a film'}</Btn>{top.items.length > 0 && <Btn onClick={() => setSharing(true)}>Make a share image</Btn>}</div>

      {top.log.length > 0 && (
        <section aria-label="History">
          <h3 className="eyebrow mb-2">Recent changes</h3>
          <ul className="card divide-y divide-line">
            {top.log.slice(0, 8).map((l) => (
              <li key={l.at + l.text} className="px-3 py-2 text-sm flex justify-between gap-3"><span className="min-w-0">{l.text}</span><span className="num text-[11px] text-mute shrink-0">{new Date(l.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span></li>
            ))}
          </ul>
        </section>
      )}
      {sharing && <ShareDialog card={{ kind: 'top10', items: top.items }} onClose={() => setSharing(false)} />}
      {picking !== null && <Picker top={top} entries={entries} initialRank={picking} onClose={() => setPicking(null)} />}
    </div>
  );
}

function Picker({ top, entries, initialRank, onClose }: { top: Top10Api; entries: DiaryEntry[]; initialRank: number; onClose: () => void }) {
  const [rank, setRank] = useState(Math.min(initialRank, TOP_N));
  const [tab, setTab] = useState<'diary' | 'search'>(entries.length ? 'diary' : 'search');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<ClubMovie[]>([]);
  const [busy, setBusy] = useState(false);
  const reqId = useRef(0);
  const onList = useMemo(() => new Set(top.items.map((m) => m.key)), [top.items]);
  const fromDiary = useMemo(() => [...entries].sort((a, b) => b.rating - a.rating || a.title.localeCompare(b.title)).filter((e) => !onList.has(e.key)), [entries, onList]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  useEffect(() => {
    const term = q.trim();
    if (tab !== 'search' || !term) { setFound([]); return; }
    const id = ++reqId.current; setBusy(true);
    const t = setTimeout(async () => {
      try { const r = await fetch(`/api/club/search?q=${encodeURIComponent(term)}`, { cache: 'no-store' }); const d = await r.json(); if (id === reqId.current && r.ok) setFound(d.results); } catch { /* leave results as they were */ } finally { if (id === reqId.current) setBusy(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q, tab]);
  const max = Math.min(top.items.length + 1, TOP_N);
  const bumps = top.items.length >= TOP_N ? top.items[TOP_N - 1] : null;
  const pick = (m: ClubMovie) => { top.add(m, rank); onClose(); };
  const list: ClubMovie[] = tab === 'diary' ? fromDiary : found.filter((m) => !onList.has(m.key));
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Add to your Top 10" onClick={(e) => e.stopPropagation()} className="card w-full sm:max-w-lg max-h-[88vh] flex flex-col p-4 sm:p-5 rounded-b-none sm:rounded-b-lg animate-rise">
        <div className="flex items-center justify-between gap-3">
          <h3 className="hd text-3xl">Add to your Top 10</h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-mute hover:text-ink"><XMark /></button>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm"><span className="label">Place at rank</span>
          <select value={rank} onChange={(e) => setRank(Number(e.target.value))} className="rounded-md border border-line bg-panel2 px-2 py-1 num">
            {Array.from({ length: Math.max(max, Math.min(initialRank, TOP_N)) }, (_, i) => i + 1).map((n) => <option key={n} value={n}>#{n}</option>)}
          </select>
        </label>
        {bumps && <p className="text-xs text-bad mt-1.5">This pushes {bumps.title} (#{TOP_N}) off the list.</p>}
        <div className="mt-3 flex gap-2" role="tablist">
          {(['diary', 'search'] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-full px-3 py-1 text-sm font-semibold border ${tab === t ? 'bg-panel2 border-gold text-gold' : 'border-line text-mute'}`}>{t === 'diary' ? 'From my diary' : 'Search'}</button>)}
        </div>
        {tab === 'search' && <input autoFocus type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a title or director…" className="mt-3 w-full rounded-md border border-line bg-panel2 px-3 py-2 focus:outline-none focus:border-gold" />}
        <ul className="mt-3 overflow-y-auto flex flex-col divide-y divide-line min-h-[120px]">
          {busy && <li className="py-3 text-sm text-mute">Searching…</li>}
          {!busy && list.length === 0 && <li className="py-3 text-sm text-mute">{tab === 'diary' ? (entries.length ? 'Everything in your diary is already on the list.' : 'Your diary is empty. Use Search, or log films first.') : q.trim() ? 'No matches.' : 'Type a title to search.'}</li>}
          {list.map((m) => (
            <li key={m.key}>
              <button type="button" onClick={() => pick(m)} className="w-full flex items-center gap-3 py-2 text-left hover:bg-panel2/60 px-1 rounded">
                <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-9" />
                <span className="min-w-0 flex-1"><span className="block font-display font-semibold leading-tight clamp1">{m.title}</span><span className="block text-xs text-mute clamp1">{[m.year, m.director].filter(Boolean).join(' · ')}</span></span>
                {tab === 'diary' && (m as DiaryEntry).rating > 0 && <StarText rating={(m as DiaryEntry).rating} className="text-xs" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
