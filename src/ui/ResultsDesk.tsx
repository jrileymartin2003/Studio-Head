'use client';
import { useCallback, useEffect, useState } from 'react';
import type { DeskView, ImportResult } from '../server/dataDesk';
import { api, ApiError } from './api';
import { Btn } from './Atoms';

type Kind = 'projections' | 'boxoffice' | 'reviews';
const input = 'rounded-md border border-line bg-panel2 px-3 py-2 w-full text-xs font-mono min-h-28';

const TABS: Array<{ kind: Kind; name: string; help: string; example: string }> = [
  { kind: 'projections', name: 'Projections', help: 'Projected worldwide opening weekend in $ millions. Match films by tmdb_id or title. Frozen once the draft starts, so everyone drafts against the same numbers.', example: 'title,tmdb_id,projection_musd\nAvengers: Secret Wars,,700\n,9000012,45.5' },
  { kind: 'boxoffice', name: 'Weekend results', help: 'One row per film per weekend. weekend_start is the Friday. Grosses are worldwide dollars. Mark is_final as 1 once the numbers are actuals, not estimates.', example: 'tmdb_id,weekend_start,ww_weekend,ww_cumulative,dom_cumulative,is_final\n9000012,2027-01-15,120000000,120000000,,0' },
  { kind: 'reviews', name: 'Review scores', help: 'Critic score as a percent. Audience as a percent or a CinemaScore grade such as A-.', example: 'tmdb_id,critics_pct,audience\n9000012,88,A-' },
];

const csvCell = (s: string) => (/[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function ResultsDesk({ leagueId }: { leagueId: string }) {
  const [desk, setDesk] = useState<DeskView | null>(null);
  const [tab, setTab] = useState<Kind>('projections');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<ImportResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => { try { setDesk(await api<DeskView>('GET', `/api/leagues/${leagueId}/desk`)); } catch (e) { setErr(e instanceof ApiError ? e.message : String(e)); } }, [leagueId]);
  useEffect(() => { load(); }, [load]);

  const tabs = desk && !desk.canEnterResults ? TABS.filter((x) => x.kind === 'projections') : TABS;
  const t = TABS.find((x) => x.kind === tab)!;
  const frozen = tab === 'projections' && !!desk?.projectionsLocked;
  const template = desk ? `title,tmdb_id,release_date,projection_musd\n${desk.films.map((f) => [csvCell(f.title), f.tmdbId, f.releaseDate ?? '', f.projectionMusd ?? ''].join(',')).join('\n')}` : '';
  const copyTemplate = async () => { try { await navigator.clipboard.writeText(template); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { setText(template); } };

  const submit = async () => {
    setBusy(true); setErr(null); setRes(null);
    try { const r = await api<ImportResult & { desk: DeskView }>('POST', `/api/leagues/${leagueId}/desk`, { kind: tab, csv: text }); setRes({ saved: r.saved, problems: r.problems }); setDesk(r.desk); if (!r.problems.length) setText(''); }
    catch (e) { setErr(e instanceof ApiError ? e.message : String(e)); }
    setBusy(false);
  };

  if (!desk) return err ? <p role="alert" className="text-bad text-sm">{err}</p> : null;
  return (
    <section className="card p-3 sm:p-4 grid gap-3" aria-labelledby="rd">
      <div>
        <h3 id="rd" className="hd text-3xl">Results desk</h3>
        <p className="text-sm text-mute">Real numbers come from you: no free feed carries projections or weekend grosses. Paste a CSV from a source you are allowed to use. Imports are all-or-nothing, and every bad line is listed. {desk.counts.withProjection} of {desk.films.length} films have a projection; {desk.counts.boxOfficeRows} weekend rows and {desk.counts.reviewRows} review snapshots are on file. New results score at the next Monday run.</p>
      </div>
      <div role="tablist" aria-label="What to import" className="flex flex-wrap gap-1.5">
        {tabs.map((x) => <button key={x.kind} type="button" role="tab" aria-selected={tab === x.kind} onClick={() => { setTab(x.kind); setRes(null); setErr(null); setText(''); }} className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${tab === x.kind ? 'bg-gold text-[color:var(--on-gold)] border-gold' : 'border-line hover:border-mute'}`}>{x.name}</button>)}
      </div>
      <p className="text-xs text-mute">{t.help}</p>
      {!desk.canEnterResults && <p className="text-xs text-mute">Weekend results and review scores are entered by the site admin for every league, so you only set projections here.</p>}
      {tab === 'projections' && (
        <div className="flex flex-wrap items-center gap-2"><Btn small onClick={copyTemplate}>{copied ? 'Template copied' : 'Copy a template with every film'}</Btn><span className="text-xs text-mute">Fill in the projection_musd column and paste it back.</span></div>
      )}
      {frozen && <p role="status" className="rounded-lg border border-line bg-panel2 px-3 py-2 text-sm">{desk.lockedReason}</p>}
      <textarea aria-label={`${t.name} CSV`} className={input} placeholder={t.example} value={text} disabled={frozen || busy} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <div className="flex items-center gap-2"><Btn kind="gold" disabled={frozen || busy || !text.trim()} onClick={submit}>Import {t.name.toLowerCase()}</Btn>{res && res.problems.length === 0 && <span role="status" className="text-sm text-good">Saved {res.saved} row{res.saved === 1 ? '' : 's'}.</span>}</div>
      {err && <p role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad">{err}</p>}
      {res && res.problems.length > 0 && (
        <div role="alert" className="rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm text-bad"><p className="font-semibold">Nothing was saved. Fix these and try again:</p><ul className="list-disc pl-5 mt-1">{res.problems.slice(0, 12).map((p) => <li key={p}>{p}</li>)}</ul>{res.problems.length > 12 && <p>…and {res.problems.length - 12} more.</p>}</div>
      )}
    </section>
  );
}
