'use client';
import { useEffect, useState } from 'react';
import { PLACES } from '../../lib/club';
import type { ClubMovie, DiaryEntry } from '../../lib/club';
import { Btn, Poster } from '../Atoms';
import { StarInput } from './Stars';
import type { LogData } from './useDiary';

const today = () => new Date().toISOString().slice(0, 10);

export function LogDialog({ movie, existing, onSave, onRemove, onClose }: { movie: ClubMovie; existing?: DiaryEntry; onSave: (d: LogData) => void; onRemove?: () => void; onClose: () => void }) {
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const [watchedOn, setWatchedOn] = useState(existing ? existing.watchedOn : today());
  const [unknownDate, setUnknownDate] = useState(!!existing && !existing.watchedOn);
  const [note, setNote] = useState(existing?.note ?? '');
  const [where, setWhere] = useState(existing?.where ?? '');
  const [rewatch, setRewatch] = useState(existing?.rewatch ?? false);
  const data = (r: number) => ({ rating: r, watchedOn: unknownDate ? '' : watchedOn || today(), note: note.trim(), rewatch, where: where || undefined });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const sub = [movie.year, movie.director, movie.genres.slice(0, 3).join(' · ')].filter(Boolean).join(' · ');
  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={`Log ${movie.title}`} onClick={(e) => e.stopPropagation()} className="card w-full sm:max-w-lg max-h-[92vh] overflow-y-auto p-4 sm:p-5 rounded-b-none sm:rounded-b-lg animate-rise">
        <div className="flex gap-3">
          <Poster title={movie.title} posterPath={movie.posterPath} year={movie.year} className="w-20" />
          <div className="min-w-0">
            <p className="label !text-gold">{existing ? 'Edit your entry' : 'Log a film'}</p>
            <h3 className="font-display font-semibold text-xl leading-tight mt-0.5">{movie.title}</h3>
            <p className="text-xs text-mute mt-1">{sub}</p>
            {movie.overview && <p className="text-xs text-mute mt-2 line-clamp-3">{movie.overview}</p>}
          </div>
        </div>
        <div className="mt-4 flex flex-col gap-3">
          <div>
            <p className="label mb-1.5">Your rating</p>
            <div className="flex items-center gap-3"><StarInput value={rating} onChange={setRating} /><span className="num text-sm text-mute">{rating ? `${rating} / 5` : 'Tap a star'}</span></div>
          </div>
          <label className="flex flex-col gap-1.5"><span className="label">Watched on</span>
            <input type="date" value={unknownDate ? '' : watchedOn} max={today()} disabled={unknownDate} onChange={(e) => setWatchedOn(e.target.value)} className="rounded-md border border-line bg-panel2 px-2 py-1.5 w-full sm:w-48 text-sm disabled:opacity-40" />
          </label>
          <label className="flex items-start gap-2 text-sm -mt-1"><input type="checkbox" checked={unknownDate} onChange={(e) => { setUnknownDate(e.target.checked); if (!e.target.checked && !watchedOn) setWatchedOn(today()); }} className="accent-[color:var(--gold)] size-4 mt-0.5" /><span>I can&apos;t remember when<span className="block text-xs text-mute">Saved as &ldquo;a while ago&rdquo; and left out of Year in film.</span></span></label>
          <div className="flex flex-col gap-1.5"><span className="label">Where did you watch it? (optional)</span>
            <div className="flex flex-wrap items-center gap-2">
              {PLACES.map((p) => <button key={p} type="button" aria-pressed={where === p} onClick={() => setWhere(where === p ? '' : p)} className={`rounded-md px-3 py-1 text-sm font-semibold border ${where === p ? 'bg-panel2 border-gold text-gold' : 'border-line text-mute hover:text-ink'}`}>{p}</button>)}
              <label className="ml-1 flex items-center gap-2 text-sm"><input type="checkbox" checked={rewatch} onChange={(e) => setRewatch(e.target.checked)} className="accent-[color:var(--gold)] size-4" />Rewatch</label>
            </div>
          </div>
          <label className="flex flex-col gap-1.5"><span className="label">Review or note (optional)</span>
            <textarea value={note} maxLength={400} rows={3} onChange={(e) => setNote(e.target.value)} placeholder="What stayed with you?" className="rounded-md border border-line bg-panel2 px-2 py-1.5 text-sm resize-y" />
          </label>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Btn kind="gold" disabled={!rating} onClick={() => { onSave(data(rating)); onClose(); }}>{existing ? 'Save changes' : 'Add to diary'}</Btn>
          {!rating && <Btn onClick={() => { onSave(data(0)); onClose(); }}>Seen it, no rating</Btn>}
          <Btn onClick={onClose}>Cancel</Btn>
          {existing && onRemove && <button type="button" className="ml-auto text-xs text-bad hover:underline" onClick={() => { onRemove(); onClose(); }}>Remove from diary</button>}
        </div>
      </div>
    </div>
  );
}
