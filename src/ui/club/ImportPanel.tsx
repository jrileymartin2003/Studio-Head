'use client';
import { useState } from 'react';
import { parseImport } from '../../lib/clubExtras';
import type { ImportRow } from '../../lib/clubExtras';
import type { ClubMovie } from '../../lib/club';
import { Btn, Poster } from '../Atoms';
import type { WatchApi } from './useWatchlist';
import type { Diary } from './useDiary';

interface Row { row: ImportRow; movie: ClubMovie | null; on: boolean }

/** Bring films in from a Letterboxd export (diary.csv or ratings.csv) or a pasted list, such as an A-List history. */
export function ImportPanel({ diary, watch }: { diary: Diary; watch: WatchApi }) {
  const [text, setText] = useState('');
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const readFile = async (f: File | undefined) => { if (f) setText((await f.text()).slice(0, 400_000)); };
  const find = async () => {
    const parsed = parseImport(text);
    if (!parsed.length) { setMsg('Nothing to import yet. Paste titles (one per line) or choose a file.'); return; }
    setBusy(true); setMsg(null); setRows(null);
    try {
      const out: Row[] = [];
      for (let i = 0; i < parsed.length; i += 40) {
        const chunk = parsed.slice(i, i + 40);
        const r = await fetch('/api/club/import', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rows: chunk.map((c) => ({ title: c.title, year: c.year })) }) });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? 'import failed');
        chunk.forEach((c, j) => out.push({ row: c, movie: d.matches[j] ?? null, on: !!d.matches[j] }));
        setMsg(`Matched ${out.length} of ${parsed.length}…`);
      }
      setRows(out); setMsg(null);
    } catch (e) { setMsg((e as Error).message); } finally { setBusy(false); }
  };
  const chosen = rows?.filter((r) => r.on && r.movie) ?? [];
  const toDiary = () => {
    const n = diary.saveMany(chosen.map((r) => ({ movie: r.movie!, data: { rating: r.row.rating ?? 0, watchedOn: r.row.watchedOn ?? '', note: '', rewatch: r.row.rewatch } })));
    setMsg(`Added ${n} ${n === 1 ? 'film' : 'films'} to your diary${n < chosen.length ? ` (${chosen.length - n} were already there)` : ''}. Films without a rating are saved as seen, and films without a date are saved as \u201ca while ago\u201d, so they stay out of Year in film. Open one to rate it or add a date.`);
    setRows(null); setText('');
  };
  const toWatchlist = () => { chosen.forEach((r) => watch.add(r.movie!)); setMsg(`Added ${chosen.length} to your watchlist.`); setRows(null); setText(''); };

  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-display font-semibold text-lg">Import films</summary>
      <p className="text-sm text-mute mt-2 max-w-2xl">Choose a Letterboxd export (<span className="num">diary.csv</span> or <span className="num">ratings.csv</span>), or paste a list of titles, one per line, like <span className="num">Inception (2010)</span>. Ratings and watched dates come along from Letterboxd files. A plain list, such as an A-List history, imports as seen but unrated.</p>
      <div className="mt-3 flex flex-col gap-2">
        <input type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="Choose a file" onChange={(e) => readFile(e.target.files?.[0])} className="text-sm" />
        <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder={'Inception (2010)\nParasite (2019)\nCoco'} aria-label="Paste titles" className="rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm font-mono resize-y" />
        <div><Btn kind="gold" disabled={busy || !text.trim()} onClick={find}>{busy ? 'Matching…' : 'Find these films'}</Btn></div>
      </div>
      {msg && <p role="status" className="text-sm text-mute mt-3">{msg}</p>}
      {rows && (
        <div className="mt-3">
          <p className="text-sm">{chosen.length} of {rows.length} matched. Untick any wrong match.</p>
          <ul className="mt-2 max-h-72 overflow-y-auto divide-y divide-line border border-line rounded-md">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-2 px-2 py-1.5">
                <input type="checkbox" disabled={!r.movie} checked={r.on} aria-label={`Include ${r.row.title}`} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, on: e.target.checked } : x)))} className="accent-[color:var(--gold)] size-4" />
                {r.movie ? <Poster title={r.movie.title} posterPath={r.movie.posterPath} year={r.movie.year} className="w-7" /> : <span className="w-7" />}
                <span className="min-w-0 flex-1 text-sm">
                  {r.movie ? <><span className="font-semibold">{r.movie.title}</span> <span className="text-mute num">{r.movie.year}</span></> : <span className="text-mute">No match for “{r.row.title}”</span>}
                  {r.row.title.toLowerCase() !== r.movie?.title.toLowerCase() && r.movie && <span className="block text-[11px] text-mute clamp1">from “{r.row.title}”{r.row.year ? ` (${r.row.year})` : ''}</span>}
                </span>
                {r.row.rating ? <span className="text-gold text-xs num">{r.row.rating}★</span> : null}
              </li>
            ))}
          </ul>
          <div className="mt-3 flex flex-wrap gap-2"><Btn kind="gold" disabled={!chosen.length} onClick={toDiary}>Add {chosen.length} to diary</Btn><Btn disabled={!chosen.length} onClick={toWatchlist}>Add to watchlist instead</Btn></div>
        </div>
      )}
    </details>
  );
}
