'use client';
import { useState } from 'react';
import { api, ApiError } from './api';
import { Btn } from './Atoms';
import { Commish } from './Commish';
import { StudioCard } from './StudioCard';
import type { LeagueState } from './types';

const msg = (e: unknown) => (e instanceof ApiError || e instanceof Error ? e.message : 'something went wrong');

/** A real league before its draft: who has joined, the invite link, league settings, and the Head of Production's Start button. */
export function WaitingRoom({ s, leagueId, reload }: { s: LeagueState; leagueId: string; reload: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const commissioner = s.me?.userId === s.league.ownerId;
  const enough = s.teams.length >= 2;

  const start = async () => {
    setBusy(true); setErr(null);
    try { await api('POST', `/api/leagues/${leagueId}/start`); await reload(); } catch (e) { setErr(msg(e)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <section className="card p-5 flex flex-col gap-4" aria-label="Studios in this league">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div><p className="label">The waiting room</p><h3 className="hd text-4xl">{s.league.name}</h3></div>
          <p className="num text-sm text-mute">{s.teams.length} of {s.league.maxTeams} studios</p>
        </div>
        <ol className="grid gap-2 sm:grid-cols-2">
          {s.teams.map((t) => (
            <li key={t.id} className={`rounded-md border px-3 py-2 flex items-center justify-between gap-2 ${t.id === s.me?.id ? 'border-gold/60 bg-gold/5' : 'border-line bg-panel2'}`}>
              <span className="font-semibold clamp1">{t.name}</span>
              <span className="label shrink-0">{t.userId === s.league.ownerId ? 'Head of Production' : t.id === s.me?.id ? 'You' : ''}</span>
            </li>
          ))}
          {Array.from({ length: Math.max(0, s.league.maxTeams - s.teams.length) }, (_, i) => (
            <li key={`open-${i}`} className="rounded-md border border-dashed border-line px-3 py-2 text-mute text-sm">Open seat</li>
          ))}
        </ol>
        {commissioner ? (
          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <p className="text-sm text-mute">Start the draft when everyone has joined. It builds the season calendar and freezes the film pool; after that, nobody else can join. You can set rules and scoring below first.</p>
            <div><Btn kind="gold" disabled={busy || !enough} onClick={start}>{busy ? 'Opening the draft…' : 'Start the draft'}</Btn></div>
            {!enough && <p className="text-xs text-mute">You need at least two studios. Send the invite link below.</p>}
            {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-4 py-2 text-bad text-sm">{err}</p>}
          </div>
        ) : (
          <p className="text-sm text-mute border-t border-line pt-4">Waiting for the Head of Production to start the draft. This page updates by itself.</p>
        )}
      </section>
      <StudioCard s={s} isDemo={false} reload={reload} />
      <Commish s={s} leagueId={leagueId} isDemo={false} reload={reload} restartDraft={() => {}} />
    </div>
  );
}
