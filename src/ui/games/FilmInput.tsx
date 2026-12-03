'use client';
import { useEffect, useMemo, useState } from 'react';
import { fold } from '../../lib/games/connect';
import { FILMS, type Film } from '../../lib/games/films';
import { searchFilms, type FilmHit } from './filmLookup';

/**
 * Type-ahead over the Matinee film list. Picking a suggestion (or pressing Enter on the first) calls onPick.
 * With `live`, any movie TMDB knows is also suggested (they come back as films with a tmdbId and an empty cast to be filled in).
 */
export function FilmInput({ onPick, label, disabled, exclude = [], live = false }: { onPick: (f: Film) => void; label: string; disabled?: boolean; exclude?: number[]; live?: boolean }) {
  const [text, setText] = useState('');
  const [remote, setRemote] = useState<FilmHit[]>([]);
  const local = useMemo(() => {
    const q = fold(text);
    return q.length < 2 ? [] : FILMS.filter((f) => !exclude.includes(f.id) && fold(f.title).includes(q)).slice(0, 6);
  }, [text, exclude]);
  useEffect(() => {
    if (!live || fold(text).length < 2) { setRemote([]); return; }
    let ok = true;
    const t = setTimeout(() => { searchFilms(text).then((r) => ok && setRemote(r)); }, 250);
    return () => { ok = false; clearTimeout(t); };
  }, [text, live]);
  const matches: Film[] = useMemo(() => {
    const have = new Set(local.map((f) => `${fold(f.title)}|${f.year}`));
    const extra = remote.filter((h) => !have.has(`${fold(h.title)}|${h.year}`)).slice(0, 5)
      .map((h): Film => ({ id: -h.tmdbId, title: h.title, year: h.year, cast: [], tmdbId: h.tmdbId }));
    return [...local, ...extra];
  }, [local, remote]);
  const pick = (f: Film) => { setText(''); setRemote([]); onPick(f); };
  return (
    <div className="flex flex-col gap-2">
      <label className="label" htmlFor="film-input">{label}</label>
      <input id="film-input" value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} autoComplete="off" placeholder={live ? 'Type any film title' : 'Start typing a film title'}
        onKeyDown={(e) => { if (e.key === 'Enter' && matches[0]) pick(matches[0]); }}
        className="w-full rounded-md bg-panel2 border border-line px-3 py-2 text-base focus:outline-none focus:border-gold disabled:opacity-50" />
      {matches.length > 0 && (
        <ul className="flex flex-col rounded-md border border-line overflow-hidden" aria-label="Matching films">
          {matches.map((f) => <li key={f.id}><button type="button" onClick={() => pick(f)} className="w-full text-left px-3 py-2 hover:bg-panel2 flex justify-between gap-3"><span>{f.title}</span><span className="text-mute text-sm">{f.year}</span></button></li>)}
        </ul>
      )}
      {text.length >= 2 && matches.length === 0 && <p className="text-sm text-mute">{live ? 'No film found. Check the spelling or try another title.' : 'No match in the Matinee list. Try another title.'}</p>}
    </div>
  );
}
