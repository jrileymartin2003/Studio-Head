'use client';
import { useEffect, useRef, useState } from 'react';
import { suggestStudioName } from '../lib/studioNames';
import { api, ApiError } from './api';
import { Btn } from './Atoms';
import type { LeagueState } from './types';

const field = 'rounded-md border border-line bg-panel2 px-3 py-2 w-full';
const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');

/** Your studio's name (editable any time) and, before the draft, the league's invite link. */
export function StudioCard({ s, isDemo, reload }: { s: LeagueState; isDemo: boolean; reload: () => Promise<unknown> }) {
  const me = s.me;
  const [name, setName] = useState(me?.name ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const linkRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setName(me?.name ?? ''); }, [me?.name]);

  const link = typeof window === 'undefined' ? '' : `${window.location.origin}${window.location.pathname}#join=${s.league.id}`;
  const canInvite = !isDemo && !s.season && s.teams.length < s.league.maxTeams;
  const changed = !!me && name.trim() !== me.name;

  const save = async () => {
    if (!me) return;
    setBusy(true); setErr(null); setOk(null);
    try { await api('PUT', `/api/teams/${me.id}`, { name }); await reload(); setOk('Studio renamed.'); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { linkRef.current?.select(); }
  };

  if (!me && !canInvite) return null;
  return (
    <section className="card p-5 flex flex-col gap-5" aria-label="Your studio">
      {me && (
        <div className="flex flex-col gap-2">
          <p className="label">Your studio</p>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); if (changed && !busy) save(); }}>
            <label className="flex-1 min-w-[220px] flex flex-col gap-1.5 text-sm"><span className="sr-only">Studio name</span>
              <input value={name} onChange={(e) => { setName(e.target.value); setOk(null); }} maxLength={40} className={field} placeholder="Name your studio" />
            </label>
            <Btn small onClick={() => { setName(suggestStudioName()); setOk(null); }}>Shuffle</Btn>
            <Btn small kind="gold" disabled={!changed || busy || name.trim().length < 2} onClick={save}>{busy ? 'Saving…' : 'Save name'}</Btn>
          </form>
          <p className="text-xs text-mute">2 to 40 characters. Other studios in this league see it on the standings, the draft board and every matchup.</p>
          {err && <p role="alert" className="text-sm text-bad">{err}</p>}
          {ok && <p role="status" className="text-sm text-gold">{ok}</p>}
        </div>
      )}
      {canInvite && (
        <div className="flex flex-col gap-2">
          <p className="label">Invite link · {s.teams.length} of {s.league.maxTeams} studios</p>
          <div className="flex flex-wrap gap-2">
            <input ref={linkRef} readOnly value={link} onFocus={(e) => e.currentTarget.select()} aria-label="Invite link" className={`${field} flex-1 min-w-[220px] num text-xs`} />
            <Btn small kind="gold" onClick={copy}>{copied ? 'Copied' : 'Copy link'}</Btn>
          </div>
          <p className="text-xs text-mute">Anyone with this link can pick a studio name and join until the draft starts or the league fills up.</p>
        </div>
      )}
    </section>
  );
}
