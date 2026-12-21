'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ClubMovie, DiaryEntry } from '../../lib/club';
import { PLACES } from '../../lib/club';
import { applyFilters, NO_FILTERS, type Filters } from '../../lib/clubFilters';
import { Btn, Poster } from '../Atoms';
import { FilterBar } from './FilterBar';
import { ImportPanel } from './ImportPanel';
import { MysteryBox } from './MysteryBox';
import { StarText } from './Stars';
import type { Diary as DiaryApi } from './useDiary';
import type { WatchApi } from './useWatchlist';

interface SearchResp { results: ClubMovie[]; source: 'tmdb' | 'catalog'; note?: string }
type Sort = 'recent' | 'top' | 'title';

export function Diary({ diary, watch, openLog }: { diary: DiaryApi; watch: WatchApi; openLog: (m: ClubMovie) => void }) {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<SearchResp | null>(null);
  const [searching, setSearching] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sort, setSort] = useState<Sort>('recent');
  const [place, setPlace] = useState('');
  const [flt, setFlt] = useState<Filters>(NO_FILTERS);
  const [lookingUp, setLookingUp] = useState(false);
  const tried = useRef(new Set<string>());
  const reqId = useRef(0);
  const logged = useMemo(() => new Set(diary.entries.map((e) => e.key)), [diary.entries]);

  useEffect(() => {
    const term = q.trim();
    if (!term) { setRes(null); setErr(null); setSearching(false); return; }
    const id = ++reqId.current;
    setSearching(true);
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/club/search?q=${encodeURIComponent(term)}`, { cache: 'no-store' });
        const data = await r.json();
        if (id !== reqId.current) return;
        if (!r.ok) throw new Error(data.error ?? 'search failed');
        setRes(data); setErr(null);
      } catch (e) { if (id === reqId.current) setErr((e as Error).message); } finally { if (id === reqId.current) setSearching(false); }
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const stats = useMemo(() => {
    const e = diary.entries;
    const rated = e.filter((x) => x.rating > 0);
    const g = new Map<string, number>();
    e.forEach((x) => x.genres.forEach((n) => g.set(n, (g.get(n) ?? 0) + 1)));
    const top = [...g].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '—';
    const yr = new Date().getFullYear().toString();
    return { count: e.length, avg: rated.length ? rated.reduce((s, x) => s + x.rating, 0) / rated.length : 0, rated: rated.length, top, thisYear: e.filter((x) => x.watchedOn.startsWith(yr)).length };
  }, [diary.entries]);

  // Backfill cast, studio and director for films logged before filters existed (needs a TMDB token on the server).
  const { entries, patchMany, ready } = diary;
  useEffect(() => {
    if (!ready) return;
    const need = entries.filter((e) => e.tmdbId !== null && e.cast === undefined && !tried.current.has(e.key)).slice(0, 25);
    if (!need.length) return;
    need.forEach((e) => tried.current.add(e.key));
    let live = true;
    setLookingUp(true);
    (async () => {
      try {
        const r = await fetch(`/api/club/details?ids=${need.map((e) => e.tmdbId).join(',')}`, { cache: 'no-store' });
        const body = (await r.json()) as { details: Record<string, { director: string | null; cast: string[]; studio: string | null; genres: string[] }>; available: boolean };
        if (!body.available) return; // applied even if the list changed meanwhile: patches are keyed by film
        const patches: Record<string, Partial<ClubMovie>> = {};
        for (const e of need) {
          const d = body.details[String(e.tmdbId)];
          if (d) patches[e.key] = { cast: d.cast, studio: d.studio, director: e.director || d.director, genres: e.genres.length ? e.genres : d.genres };
        }
        patchMany(patches);
      } catch { /* offline or no server: filters just stay genre and director only */ } finally { if (live) setLookingUp(false); }
    })();
    return () => { live = false; setLookingUp(false); };
  }, [entries, patchMany, ready]);

  const sorted = useMemo(() => {
    const e = applyFilters(diary.entries.filter((x) => !place || x.where === place), flt);
    if (sort === 'top') e.sort((a, b) => b.rating - a.rating || b.watchedOn.localeCompare(a.watchedOn));
    else if (sort === 'title') e.sort((a, b) => a.title.localeCompare(b.title));
    else e.sort((a, b) => b.watchedOn.localeCompare(a.watchedOn) || b.loggedAt - a.loggedAt);
    return e;
  }, [diary.entries, sort, place, flt]);

  const find = (key: string) => diary.entries.find((x) => x.key === key);
  return (
    <div className="flex flex-col gap-4">
      <section className="card p-4 awning-top pt-5 max-w-2xl" aria-label="Log a film">
        <label htmlFor="club-q" className="label">Log a film you have seen</label>
        <input id="club-q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a title or director…" autoComplete="off"
          className="mt-1.5 w-full rounded-md border border-line bg-panel2 px-3 py-2 text-base focus:outline-none focus:border-gold" />
        {searching && <p className="text-xs text-mute mt-2">Searching…</p>}
        {err && <p role="alert" className="text-xs text-bad mt-2">{err}</p>}
        {res && !searching && (
          <>
            {res.results.length === 0 && <p className="text-sm text-mute mt-3">No matches for “{q.trim()}”.</p>}
            <ul className="mt-3 flex flex-col divide-y divide-line">
              {res.results.map((m) => (
                <li key={m.key} className="flex items-center gap-3 py-2">
                  <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-10" />
                  <div className="min-w-0 flex-1">
                    <p className="font-display font-semibold leading-tight clamp1">{m.title}</p>
                    <p className="text-xs text-mute clamp1">{[m.year, m.director, m.genres.slice(0, 3).join(' · ')].filter(Boolean).join(' · ')}</p>
                  </div>
                  {logged.has(m.key) && <StarText rating={find(m.key)!.rating} className="text-sm" />}
                  {!logged.has(m.key) && <Btn small onClick={() => (watch.has(m.key) ? watch.remove(m.key) : watch.add(m))}>{watch.has(m.key) ? 'On watchlist ✓' : '+ Watchlist'}</Btn>}
                  <Btn small kind={logged.has(m.key) ? undefined : 'gold'} onClick={() => openLog(find(m.key) ?? m)}>{logged.has(m.key) ? 'Edit' : 'Log'}</Btn>
                </li>
              ))}
            </ul>
            {res.note && <p className="text-[11px] text-mute mt-2">{res.note}</p>}
          </>
        )}
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-label="Your numbers">
        {[['Films logged', String(stats.count)], ['Average rating', stats.rated ? stats.avg.toFixed(1) + ' ★' : '—'], ['Most-watched genre', stats.top], [`Logged in ${new Date().getFullYear()}`, String(stats.thisYear)]].map(([l, v]) => (
          <div key={l} className="card px-3 py-2.5 min-w-0"><p className="label">{l}</p><p className="num text-lg font-semibold mt-0.5 clamp1">{v}</p></div>
        ))}
      </section>

      <MysteryBox entries={diary.entries} watch={watch} openLog={openLog} />

      <ImportPanel diary={diary} watch={watch} />

      <section aria-label="Diary">
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <h3 className="eyebrow">Your diary · {stats.count} {stats.count === 1 ? 'film' : 'films'}</h3>
          {stats.count > 1 && (
            <div className="flex gap-2">
              <select aria-label="Filter by where you watched" value={place} onChange={(e) => setPlace(e.target.value)} className="rounded-md border border-line bg-panel2 px-2 py-1 text-xs">
                <option value="">Anywhere</option>{PLACES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
              <select aria-label="Sort diary" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="rounded-md border border-line bg-panel2 px-2 py-1 text-xs">
                <option value="recent">Recently watched</option><option value="top">Highest rated</option><option value="title">Title A to Z</option>
              </select>
            </div>
          )}
        </div>
        {diary.ready && stats.count > 1 && <div className="mb-3"><FilterBar items={diary.entries} value={flt} onChange={setFlt} shown={sorted.length} noun={stats.count === 1 ? 'film' : 'films'} lookingUp={lookingUp} /></div>}
        {!diary.ready ? null : stats.count === 0 ? (
          <div className="card p-6 text-center text-mute">
            <p className="hd text-2xl text-ink">Your diary is empty</p>
            <p className="text-sm mt-1">Search above and log a few films you love, and a few you did not. Three rated films unlock Discover.</p>
          </div>
        ) : (
          sorted.length === 0 ? <div className="card p-6 text-center text-mute"><p className="hd text-2xl text-ink">No films match</p><p className="text-sm mt-1">Try clearing a filter.</p><div className="mt-3"><Btn small onClick={() => { setFlt(NO_FILTERS); setPlace(''); }}>Clear filters</Btn></div></div> :
          <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 gap-3">
            {sorted.map((e: DiaryEntry) => (
              <li key={e.key}>
                <button type="button" onClick={() => openLog(e)} className="card card-hover w-full text-left overflow-hidden" aria-label={`${e.title}, ${e.rating ? e.rating + ' stars' : 'not rated'}. Edit`}>
                  <Poster title={e.title} posterPath={e.posterPath} year={e.year} className="w-full !rounded-none" />
                  <span className="block px-2 py-1.5">
                    <span className="block font-display font-semibold text-[13px] leading-tight line-clamp-1">{e.title}</span>
                    <span className="flex items-center justify-between gap-1 text-[11px]">{e.rating ? <StarText rating={e.rating} /> : <span className="text-mute">Seen</span>}<span className="num text-mute">{e.year}</span></span>
                    {(e.rewatch || e.where || !e.watchedOn) && <span className="block text-[10px] label !tracking-wider mt-0.5 clamp1">{[!e.watchedOn && 'A while ago', e.rewatch && 'Rewatch', e.where].filter(Boolean).join(' · ')}</span>}
                    {e.note && <span className="block text-[11px] text-mute line-clamp-1 mt-0.5">“{e.note}”</span>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
