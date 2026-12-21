'use client';
import { useCallback, useEffect, useState } from 'react';
import { suggestStudioName } from '../lib/studioNames';
import { api, ApiError } from './api';
import { useAuth } from './Auth';
import { Btn } from './Atoms';

interface MyLeague { id: string; name: string; maxTeams: number; teamCount: number; isCommissioner: boolean; studioName: string | null; seasonStatus: string | null }
interface Preview { id: string; name: string; maxTeams: number; teamCount: number; commissioner: string | null; studios: string[]; open: boolean; reason: string | null }

const field = 'rounded-md border border-line bg-panel2 px-3 py-2 w-full';
const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');
const EMPHASIS = [
  { id: 'balanced', name: 'Balanced', hint: 'Gross, critics and audience count at face value' },
  { id: 'box_heavy', name: 'Box-office heavy', hint: 'Big openings matter most' },
  { id: 'critics_choice', name: 'Critics’ choice', hint: 'Reviews matter most' },
] as const;
const STATUS: Record<string, string> = { drafting: 'Drafting', active: 'In season', complete: 'Finished' };
const Alert = ({ children }: { children: React.ReactNode }) => <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad text-sm">{children}</p>;

function StudioNameField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1.5 text-sm">
      <label className="label" htmlFor="studio-name">Studio name</label>
      <div className="flex gap-2">
        <input id="studio-name" value={value} onChange={(e) => onChange(e.target.value)} maxLength={40} placeholder="e.g. Gold Reel Pictures" className={field} autoComplete="off" />
        <Btn onClick={() => onChange(suggestStudioName())}>Shuffle</Btn>
      </div>
      <span className="text-xs text-mute">This is what your friends see on the standings and the draft board. You can change it later.</span>
    </div>
  );
}

/** Signed in, no league open: your leagues, an invite to accept, and a form to start a league of your own. */
export function Lobby({ joinId, onOpen, onJoined }: { joinId: string | null; onOpen: (leagueId: string) => void; onJoined: () => void }) {
  const auth = useAuth();
  const [leagues, setLeagues] = useState<MyLeague[] | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [savedName, setSavedName] = useState('');
  const [preview, setPreview] = useState<Preview | null>(null);
  const [previewErr, setPreviewErr] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // invite
  const [joinName, setJoinName] = useState('');
  // new league
  const [leagueName, setLeagueName] = useState('');
  const [studioName, setStudioName] = useState('');
  const [size, setSize] = useState(6);
  const [emphasis, setEmphasis] = useState<(typeof EMPHASIS)[number]['id']>('balanced');

  const load = useCallback(async () => {
    try {
      const [mine, me] = await Promise.all([api<MyLeague[]>('GET', '/api/leagues'), api<{ displayName: string }>('GET', '/api/me')]);
      setLeagues(mine); setDisplayName(me.displayName); setSavedName(me.displayName);
    } catch (e) { setErr(msg(e)); setLeagues([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    setPreview(null); setPreviewErr(null);
    if (joinId) api<Preview>('GET', `/api/leagues/${encodeURIComponent(joinId)}/preview`).then(setPreview).catch((e) => setPreviewErr(msg(e)));
  }, [joinId]);

  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); } catch (e) { setErr(msg(e)); } finally { setBusy(false); } };
  const saveName = () => run(async () => { const r = await api<{ displayName: string }>('PUT', '/api/me', { displayName }); setSavedName(r.displayName); setDisplayName(r.displayName); });
  const join = () => run(async () => { await api('POST', `/api/leagues/${encodeURIComponent(joinId!)}/join`, { teamName: joinName }); onJoined(); onOpen(joinId!); });
  const create = () => run(async () => {
    const r = await api<{ league: { id: string } }>('POST', '/api/leagues', { name: leagueName, maxTeams: size, emphasis, teamName: studioName });
    onOpen(r.league.id);
  });

  const alreadyIn = !!joinId && !!leagues?.some((l) => l.id === joinId);
  return (
    <div className="flex flex-col gap-4">
      {err && <Alert>{err}</Alert>}

      {joinId && (
        <section className="card p-5 flex flex-col gap-3 border-gold/50" aria-label="League invite">
          <p className="eyebrow">You’re invited</p>
          {previewErr ? <Alert>{previewErr}</Alert> : !preview ? <p className="text-mute text-sm">Opening your invite…</p> : (
            <>
              <h3 className="hd text-4xl">{preview.name}</h3>
              <p className="text-sm text-mute">
                {preview.commissioner ? `Run by ${preview.commissioner}. ` : ''}{preview.teamCount} of {preview.maxTeams} studios{preview.studios.length ? `: ${preview.studios.join(', ')}` : ''}.
              </p>
              {alreadyIn ? <div><Btn kind="gold" onClick={() => onOpen(joinId)}>You’re already in. Open the league</Btn></div>
                : preview.open ? (
                  <form className="flex flex-col gap-3 max-w-lg" onSubmit={(e) => { e.preventDefault(); if (!busy && joinName.trim().length >= 2) join(); }}>
                    <StudioNameField value={joinName} onChange={setJoinName} />
                    <div><Btn kind="gold" disabled={busy || joinName.trim().length < 2} onClick={join}>{busy ? 'Joining…' : 'Join this league'}</Btn></div>
                  </form>
                ) : <Alert>Sorry, {preview.reason}. Ask the Head of Production about starting a new league.</Alert>}
            </>
          )}
        </section>
      )}

      <section className="card p-5 flex flex-col gap-3" aria-label="Your leagues">
        <p className="label">Your leagues</p>
        {leagues === null ? <p className="text-mute text-sm">Loading your leagues…</p> : leagues.length === 0 ? (
          <p className="text-sm text-mute">You’re not in a league yet. Start one below, or open an invite link from a friend.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {leagues.map((l) => (
              <li key={l.id} className="rounded-md border border-line bg-panel2 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold clamp1">{l.name}</p>
                  <p className="text-xs text-mute clamp1">{l.studioName ?? 'No studio'} · {l.teamCount}/{l.maxTeams} studios · {l.seasonStatus ? STATUS[l.seasonStatus] ?? l.seasonStatus : 'Waiting to start'}{l.isCommissioner ? ' · Commissioner' : ''}</p>
                </div>
                <Btn small kind="gold" onClick={() => onOpen(l.id)}>Open</Btn>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card p-5 flex flex-col gap-4" aria-label="Start a league">
        <div><p className="label">Start a league</p><h3 className="hd text-4xl">Open your own <span className="accent-gold">studio</span></h3></div>
        <form className="grid gap-4 max-w-2xl" onSubmit={(e) => { e.preventDefault(); if (!busy && leagueName.trim().length >= 2 && studioName.trim().length >= 2) create(); }}>
          <label className="flex flex-col gap-1.5 text-sm"><span className="label">League name</span>
            <input value={leagueName} onChange={(e) => setLeagueName(e.target.value)} maxLength={60} placeholder="e.g. Friday Night Film Club" className={field} autoComplete="off" />
          </label>
          <StudioNameField value={studioName} onChange={setStudioName} />
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm"><span className="label">Studios (players)</span>
              <select value={size} onChange={(e) => setSize(Number(e.target.value))} className={field}>
                {[2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <option key={n} value={n}>{n === 2 ? '2 · head to head' : n}</option>)}
              </select>
              <span className="text-xs text-mute">Changeable until the draft starts.</span>
            </label>
            <fieldset className="flex flex-col gap-1.5 text-sm"><legend className="label mb-1.5">Scoring style</legend>
              {EMPHASIS.map((o) => (
                <label key={o.id} className="flex items-start gap-2 cursor-pointer"><input type="radio" name="emphasis" checked={emphasis === o.id} onChange={() => setEmphasis(o.id)} className="mt-1" />
                  <span><span className="font-semibold">{o.name}</span> <span className="text-xs text-mute">{o.hint}</span></span></label>
              ))}
            </fieldset>
          </div>
          <div><Btn kind="gold" disabled={busy || leagueName.trim().length < 2 || studioName.trim().length < 2} onClick={create}>{busy ? 'Creating…' : 'Create league'}</Btn></div>
        </form>
      </section>

      <section className="card p-5 flex flex-col gap-2" aria-label="Your account">
        <p className="label">Your account · {auth.user?.email ?? 'signed in'}</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (displayName.trim() && displayName.trim() !== savedName && !busy) saveName(); }}>
          <label className="flex-1 min-w-[220px] flex flex-col gap-1.5 text-sm"><span className="label">Your name</span>
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} className={field} autoComplete="name" />
          </label>
          <Btn small disabled={busy || !displayName.trim() || displayName.trim() === savedName} onClick={saveName}>Save name</Btn>
          <Btn small onClick={() => { auth.signOut(); }}>Sign out</Btn>
        </form>
      </section>
    </div>
  );
}
