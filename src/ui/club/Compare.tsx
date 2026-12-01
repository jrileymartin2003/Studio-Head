'use client';
import { useEffect, useMemo, useState } from 'react';
import { sanitizeEntries } from '../../lib/club';
import type { ClubMovie, DiaryEntry } from '../../lib/club';
import { compareDiaries } from '../../lib/clubExtras';
import { Btn, Poster } from '../Atoms';
import { StarText } from './Stars';
import type { WatchApi } from './useWatchlist';

const FRIENDS_KEY = 'studiohead.friends.v1', NAME_KEY = 'studiohead.myname.v1';
interface Friend { id: string; name: string; importedAt: number; entries: DiaryEntry[] }

const read = <T,>(key: string, fallback: T): T => { try { const r = localStorage.getItem(key); return r ? (JSON.parse(r) as T) : fallback; } catch { return fallback; } };
const write = (key: string, v: unknown) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } };

/** Compare tastes with a friend by swapping diary files. Real friend lists need sign-in, which is not built yet. */
export function Compare({ entries, watch }: { entries: DiaryEntry[]; watch: WatchApi }) {
  const [name, setName] = useState('');
  const [friends, setFriends] = useState<Friend[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    setName(read<string>(NAME_KEY, ''));
    const f = read<Friend[]>(FRIENDS_KEY, []).map((x) => ({ ...x, entries: sanitizeEntries(x.entries) }));
    setFriends(f); setSel(f[0]?.id ?? null);
  }, []);
  const saveFriends = (f: Friend[]) => { setFriends(f); write(FRIENDS_KEY, f); };

  const exportMine = () => {
    const blob = new Blob([JSON.stringify({ app: 'studio-head', version: 1, name: name.trim() || 'A friend', exportedAt: new Date().toISOString(), entries }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-studio-head-diary.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const importFriend = async (file: File | undefined) => {
    if (!file) return;
    try {
      const d = JSON.parse(await file.text()) as { app?: string; name?: unknown; entries?: unknown };
      if (d.app !== 'studio-head') throw new Error('not a Studio Head diary file');
      const list = sanitizeEntries(d.entries);
      if (!list.length) throw new Error('that file has no films in it');
      const fname = (typeof d.name === 'string' && d.name.trim() ? d.name.trim() : file.name.replace(/\.json$/i, '')).slice(0, 40);
      const f: Friend = { id: `${fname.toLowerCase()}`, name: fname, importedAt: Date.now(), entries: list };
      saveFriends([f, ...friends.filter((x) => x.id !== f.id)]); setSel(f.id); setMsg(`Loaded ${fname}'s diary (${list.length} films).`);
    } catch (e) { setMsg(`Could not read that file: ${(e as Error).message}.`); }
  };
  const friend = friends.find((f) => f.id === sel) ?? null;
  const cmp = useMemo(() => (friend ? compareDiaries(entries, friend.entries) : null), [entries, friend]);
  const toClub = (e: DiaryEntry): ClubMovie => ({ key: e.key, tmdbId: e.tmdbId, title: e.title, year: e.year, posterPath: e.posterPath, genres: e.genres, overview: e.overview, director: e.director });

  const list = (title: string, items: DiaryEntry[], addable: boolean) => (
    <section className="card p-4"><h3 className="label mb-2">{title}</h3>
      {items.length === 0 ? <p className="text-sm text-mute">Nothing here yet.</p> : (
        <ul className="flex flex-col divide-y divide-line">{items.map((m) => (
          <li key={m.key} className="flex items-center gap-3 py-2">
            <Poster title={m.title} posterPath={m.posterPath} year={m.year} className="w-9" />
            <span className="min-w-0 flex-1"><span className="block font-display font-semibold leading-tight clamp1">{m.title}</span><span className="text-xs text-mute num">{m.year}</span></span>
            <StarText rating={m.rating} className="text-xs" />
            {addable && <Btn small onClick={() => (watch.has(m.key) ? watch.remove(m.key) : watch.add(toClub(m)))}>{watch.has(m.key) ? 'On watchlist ✓' : '+ Watchlist'}</Btn>}
          </li>))}</ul>)}
    </section>
  );

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mute max-w-2xl">Sign-in and live friend lists are not built yet, so for now you swap files: export your diary, send it to a friend, and load theirs here. Nothing leaves your browser.</p>
      <div className="grid gap-4 md:grid-cols-2">
        <section className="card p-4 flex flex-col gap-2"><h3 className="label">1 · Share your diary</h3>
          <label className="flex flex-col gap-1.5 text-sm"><span className="text-mute">Your name, as your friend will see it</span>
            <input value={name} maxLength={40} onChange={(e) => { setName(e.target.value); write(NAME_KEY, e.target.value); }} placeholder="e.g. Takeo" className="rounded-md border border-line bg-panel2 px-3 py-1.5" /></label>
          <div><Btn kind="gold" disabled={!entries.length} onClick={exportMine}>Download my diary file</Btn></div>
          {!entries.length && <p className="text-xs text-mute">Log a few films first.</p>}
        </section>
        <section className="card p-4 flex flex-col gap-2"><h3 className="label">2 · Load a friend&apos;s diary</h3>
          <input type="file" accept=".json,application/json" aria-label="Choose a friend's diary file" onChange={(e) => { importFriend(e.target.files?.[0]); e.target.value = ''; }} className="text-sm" />
          {msg && <p role="status" className="text-sm text-mute">{msg}</p>}
        </section>
      </div>

      {friends.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Friends">
          {friends.map((f) => <button key={f.id} role="tab" aria-selected={sel === f.id} onClick={() => setSel(f.id)} className={`rounded-md px-3 py-1.5 text-sm font-semibold border ${sel === f.id ? 'bg-panel2 border-gold text-gold' : 'border-line text-mute hover:text-ink'}`}>{f.name}</button>)}
          {friend && <button type="button" className="ml-auto text-xs text-mute hover:text-bad" onClick={() => { const rest = friends.filter((x) => x.id !== friend.id); saveFriends(rest); setSel(rest[0]?.id ?? null); }}>Remove {friend.name}</button>}
        </div>
      )}

      {friend && cmp && (
        <>
          <section className="card p-4 marquee pt-6 pb-6 flex items-center gap-4">
            <p className="font-display font-bold text-5xl text-gold glow leading-none num" aria-label={cmp.match === null ? 'No match score yet' : `${cmp.match} percent taste match`}>{cmp.match === null ? '–' : `${cmp.match}%`}</p>
            <div className="min-w-0"><p className="font-display font-semibold text-lg">Taste match with {friend.name}</p>
              <p className="text-xs text-mute">{cmp.match === null ? 'Rate more films to get a score.' : `Based on ${cmp.shared.length} shared ${cmp.shared.length === 1 ? 'film' : 'films'} and the genres you each rate highly.`}</p></div>
          </section>
          {cmp.shared.length > 0 && (
            <section className="card p-4"><h3 className="label mb-2">Films you both rated · biggest disagreements first</h3>
              <ul className="flex flex-col divide-y divide-line">{cmp.shared.slice(0, 12).map((f) => (
                <li key={f.title + f.year} className="flex items-center gap-3 py-1.5 text-sm"><span className="min-w-0 flex-1 clamp1"><span className="font-semibold">{f.title}</span> <span className="text-mute num">{f.year}</span></span>
                  <span className="text-xs text-mute">You</span><StarText rating={f.mine} className="text-xs w-16" /><span className="text-xs text-mute">{friend.name}</span><StarText rating={f.theirs} className="text-xs w-16" /></li>))}</ul></section>
          )}
          <div className="grid gap-4 lg:grid-cols-2">{list(`${friend.name} loved, you have not seen`, cmp.theyLoved, true)}{list(`You loved, ${friend.name} has not seen`, cmp.youLoved, false)}</div>
        </>
      )}
    </div>
  );
}
