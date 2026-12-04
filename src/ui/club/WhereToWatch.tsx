'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { REGIONS, SERVICES, JUSTWATCH_CREDIT, ownedHits, isRegion } from '../../lib/watch';
import type { WatchOptions } from '../../lib/watch';
import { imageUrl } from '../../lib/tmdb';

const KEY = 'studiohead.services.v1';
interface Prefs { services: string[]; region: string }

/** The streaming services you have and your region. Stored in this browser; no account is linked. */
export function useServices() {
  const [prefs, setPrefs] = useState<Prefs>({ services: [], region: 'US' });
  useEffect(() => {
    try {
      const p = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null;
      if (p) setPrefs({ services: Array.isArray(p.services) ? p.services.filter((s) => SERVICES.some((d) => d.key === s)) : [], region: isRegion(p.region) ? p.region : 'US' });
    } catch { /* defaults */ }
  }, []);
  const save = useCallback((next: Prefs) => { setPrefs(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* not saved */ } }, []);
  const toggle = useCallback((key: string) => save({ ...prefs, services: prefs.services.includes(key) ? prefs.services.filter((s) => s !== key) : [...prefs.services, key] }), [prefs, save]);
  const setRegion = useCallback((region: string) => save({ ...prefs, region }), [prefs, save]);
  return { ...prefs, toggle, setRegion };
}

type Slot = WatchOptions | null; // null: nothing found. Missing key: not looked up yet.
const memo = new Map<string, Slot>();

/** Looks up where each film streams, four at a time. `available` is false when the site has no TMDB token. */
export function useWatchOptions(ids: number[], region: string) {
  const [, bump] = useState(0);
  const [available, setAvailable] = useState(true);
  const idKey = ids.join(',');
  useEffect(() => {
    let live = true;
    const todo = ids.filter((id) => !memo.has(`${id}|${region}`)).slice(0, 80);
    let next = 0;
    const worker = async () => {
      while (live && next < todo.length) {
        const id = todo[next++];
        try {
          const b = await (await fetch(`/api/club/providers?id=${id}&region=${region}`)).json() as { available: boolean; watch: WatchOptions | null };
          if (!b.available) { if (live) setAvailable(false); return; }
          memo.set(`${id}|${region}`, b.watch);
        } catch { memo.set(`${id}|${region}`, null); }
        if (live) bump((n) => n + 1);
      }
    };
    void Promise.all([worker(), worker(), worker(), worker()]);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idKey, region]);
  return { available, get: (id: number | null): Slot | undefined => (id ? memo.get(`${id}|${region}`) : null) };
}

export function ServicePicker({ services, region, toggle, setRegion, only, setOnly }: {
  services: string[]; region: string; toggle: (k: string) => void; setRegion: (r: string) => void; only: boolean; setOnly: (v: boolean) => void;
}) {
  return (
    <section className="band band-curtain sm:p-7" aria-label="Your streaming services">
      <p className="eyebrow">Ways to view</p>
      <h3 className="hd text-4xl sm:text-5xl mt-1">Where do you <span className="accent-gold">watch?</span></h3>
      <p className="text-sm text-cream/80 mt-2 max-w-2xl">Pick the services you have. Films on your watchlist that stream on them get a Watch button. Streaming services don’t let other sites sign in to your account, so that button opens the film’s watch page, where one click takes you to the service.</p>
      <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Streaming services you have">
        {SERVICES.map((s) => {
          const on = services.includes(s.key);
          return <button key={s.key} type="button" aria-pressed={on} onClick={() => toggle(s.key)}
            className={`pill border px-4 py-1.5 text-sm font-semibold transition-colors ${on ? 'bg-gold border-gold text-[color:var(--on-gold)]' : 'border-cream/30 text-cream hover:border-cream'}`}>{on ? '✓ ' : ''}{s.label}</button>;
        })}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
        <label className="flex items-center gap-2"><span className="label !text-cream/70">Region</span>
          <select value={region} onChange={(e) => setRegion(e.target.value)} className="pill border border-cream/30 bg-black/30 px-3 py-1 text-sm">
            {REGIONS.map(([c, n]) => <option key={c} value={c}>{n}</option>)}
          </select></label>
        <label className={`flex items-center gap-2 ${services.length ? '' : 'opacity-50'}`}><input type="checkbox" disabled={!services.length} checked={only && services.length > 0} onChange={(e) => setOnly(e.target.checked)} className="accent-[#f2b134]" /><span>Only show films I can stream now</span></label>
      </div>
    </section>
  );
}

const Logo = ({ name, logo, mine }: { name: string; logo: string | null; mine?: boolean }) => {
  const u = imageUrl(logo, 'w185');
  return u
    ? <img src={u} alt={name} title={name} className={`size-7 rounded-md object-cover ${mine ? 'ring-2 ring-gold' : 'opacity-80'}`} />
    : <span title={name} className={`rounded-md bg-panel2 px-1.5 py-0.5 text-[10px] font-semibold ${mine ? 'ring-2 ring-gold' : ''}`}>{name}</span>;
};

/** One film's "ways to view": your services first, then everything else it streams on. */
export function WhereToWatch({ w, mine, available, title }: { w: Slot | undefined; mine: string[]; available: boolean; title: string }) {
  if (!available) return <p className="text-[11px] text-mute">Where-to-watch appears when the site is connected to TMDB.</p>;
  if (w === undefined) return <p className="text-[11px] text-mute" role="status">Checking where to watch…</p>;
  if (w === null || (!w.stream.length && !w.free.length && !w.rent.length && !w.buy.length)) return <p className="text-[11px] text-mute">Not available to stream, rent or buy in this region yet.</p>;
  const hits = ownedHits(w, mine);
  const rest = [...w.stream, ...w.free].filter((p) => !hits.includes(p));
  const href = w.link ?? `https://www.justwatch.com/us/search?q=${encodeURIComponent(title)}`;
  return (
    <div className="flex flex-col gap-1.5">
      {hits.length > 0 && (
        <a href={href} target="_blank" rel="noopener noreferrer" className="pill bg-gold text-[color:var(--on-gold)] font-semibold text-xs px-3 py-1.5 self-start">▶ Watch on {hits.map((h) => h.name).slice(0, 2).join(' or ')} ↗</a>
      )}
      {(hits.length > 0 || rest.length > 0) && (
        <p className="flex flex-wrap items-center gap-1.5"><span className="label">Stream</span>{hits.map((p) => <Logo key={p.id} name={p.name} logo={p.logo} mine />)}{rest.slice(0, 5).map((p) => <Logo key={p.id} name={p.name} logo={p.logo} />)}</p>
      )}
      {hits.length === 0 && rest.length === 0 && (
        <p className="text-[11px] text-mute">Rent or buy only: {[...w.rent, ...w.buy].map((p) => p.name).filter((n, i, a) => a.indexOf(n) === i).slice(0, 3).join(', ')}.{' '}<a href={href} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-ink">See options ↗</a></p>
      )}
      {hits.length === 0 && rest.length > 0 && <a href={href} target="_blank" rel="noopener noreferrer" className="text-[11px] text-mute underline underline-offset-2 hover:text-ink self-start">All ways to watch ↗</a>}
      <span className="sr-only">{JUSTWATCH_CREDIT}</span>
    </div>
  );
}

export const Credit = () => <p className="text-[11px] text-mute">{JUSTWATCH_CREDIT}</p>;
