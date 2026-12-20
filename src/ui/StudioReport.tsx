'use client';
import { Poster } from './Atoms';
import { useMemo, useState } from 'react';
import type { AwardOptions } from '../lib/awards';
import { buildReport, type StudioStats } from '../lib/report';
import { TIERS } from '../lib/season';
import type { RaceView } from '../server/seasonBoard';
import { f1 } from './format';

const GRADE_CLS = { A: 'text-good', B: 'text-good', C: 'text-fg', D: 'text-bad', F: 'text-bad' } as const;

function Card({ s, meId }: { s: StudioStats; meId: string | null }) {
  const maxGenre = Math.max(1, ...s.genres.map((g) => Math.abs(g.points)));
  return (
    <div className="rounded-lg border border-line bg-panel2 p-3 sm:p-4 grid gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-semibold">#{s.rank} {s.teamName}{s.teamId === meId && <span className="label !text-gold"> · you</span>}</p>
        <p className="num text-xl font-semibold text-gold">{f1(s.total)}</p>
      </div>
      {s.scoredFilms === 0 ? <p className="text-sm text-mute">No films scored yet.</p> : (
        <>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            <div><dt className="label">Avg vs projection</dt><dd className="num font-semibold">{s.avgRatio == null ? '—' : `${Math.round(s.avgRatio * 100)}%`}</dd></div>
            <div><dt className="label">Eye for talent</dt><dd className="num font-semibold">{s.talentRate == null ? '—' : `${Math.round(s.talentRate * 100)}% hit`}</dd></div>
            <div><dt className="label">Draft grade</dt><dd className={`font-semibold ${s.draftGrade ? GRADE_CLS[s.draftGrade] : ''}`}>{s.draftGrade ?? '—'}{s.draftDelta != null && <span className="text-xs text-mute num font-normal"> ({s.draftDelta > 0 ? '+' : ''}{s.draftDelta})</span>}</dd></div>
            <div><dt className="label">Consistency</dt><dd className="font-semibold">{s.consistency ?? '—'}</dd></div>
          </dl>
          <div>
            <p className="label mb-1">Tier mix</p>
            <div className="flex flex-wrap gap-1.5">{TIERS.map((t) => <span key={t.key} className={`px-2 py-0.5 rounded text-[11px] font-semibold ${s.tiers[t.key] ? 'bg-white/10' : 'bg-white/[.03] text-mute'}`}>{t.label} {s.tiers[t.key]}</span>)}</div>
          </div>
          <div>
            <p className="label mb-1">Points by genre</p>
            <ul className="grid gap-1">{s.genres.map((g) => (
              <li key={g.category} className="flex items-center gap-2 text-xs"><span className="w-32 clamp1">{g.category}</span>
                <span className="flex-1 h-1.5 rounded bg-white/10 overflow-hidden"><span className={`block h-full ${g.points < 0 ? 'bg-bad' : 'bg-gold'}`} style={{ width: `${(Math.abs(g.points) / maxGenre) * 100}%` }} /></span>
                <span className="num w-12 text-right">{f1(g.points)}</span></li>
            ))}</ul>
          </div>
          <div className="flex flex-wrap gap-4">{([['Best', s.best], ['Worst', s.worst]] as const).map(([k, b]) => b && (
            <div key={k} className="flex items-center gap-2.5 min-w-0"><Poster title={b.title} posterPath={b.posterPath} className="w-9" /><div className="min-w-0"><p className="label">{k}</p><p className="text-sm font-medium clamp1">{b.title}</p><p className="text-xs text-mute num">{f1(b.points)} pts</p></div></div>
          ))}</div>
        </>
      )}
    </div>
  );
}

export function StudioReport({ race, opts, meId }: { race: RaceView | null; opts: AwardOptions; meId: string | null }) {
  const report = useMemo(() => (race ? buildReport(race, opts) : null), [race, opts]);
  const [pick, setPick] = useState<string | null>(null);
  if (!report) return null;
  const teams = report.teams;
  const chosen = teams.find((t) => t.teamId === (pick ?? meId)) ?? teams[0];
  return (
    <section className="card awning-top pt-5 p-3 sm:p-4 sm:pt-5" aria-label="Studio report">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
        <h2 className="hd text-3xl">The studio report</h2>
        <p className="text-xs text-mute">{report.final ? 'Season complete' : 'Season so far'}</p>
      </div>
      <p className="text-sm text-mute mb-3">The numbers behind the awards: who reads projections well, who got lucky, and where each studio’s points came from. Draft grade compares your films with what the same draft rounds earned league-wide.</p>
      {report.superlatives.length > 0 && (
        <ul className="grid gap-2 sm:grid-cols-2 mb-4">
          {report.superlatives.map((s) => <li key={s.label} className="rounded-lg border border-line px-3 py-2"><p className="label">{s.label}</p><p className="font-semibold">{s.team}</p><p className="text-xs text-mute">{s.detail}</p></li>)}
        </ul>
      )}
      <div role="tablist" aria-label="Choose a studio" className="flex flex-wrap gap-1.5 mb-3">
        {teams.map((t) => <button key={t.teamId} type="button" role="tab" aria-selected={t.teamId === chosen?.teamId} onClick={() => setPick(t.teamId)} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${t.teamId === chosen?.teamId ? 'bg-gold text-[color:var(--on-gold)] border-gold' : 'border-line hover:border-mute'}`}>{t.teamName}</button>)}
      </div>
      {chosen && <Card s={chosen} meId={meId} />}
      {report.why.length > 0 && (
        <details className="mt-4"><summary className="cursor-pointer text-sm font-semibold">Why each award is leading</summary>
          <ul className="mt-2 grid gap-1 text-sm text-mute">{report.why.map((w) => <li key={w}>{w}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
