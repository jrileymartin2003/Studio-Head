'use client';
import { useState } from 'react';
import { Btn } from '../Atoms';

/** "That's a wrap" card shared by the games: headline, a few stats, share text copy and play-again actions. */
export function Result({ won, headline, sub, stats, shareText, onPractice, onDaily, daily, children }: {
  won: boolean; headline: string; sub: string; stats: Array<[string, string]>; shareText: string;
  onPractice: () => void; onDaily?: () => void; daily: boolean; children?: React.ReactNode;
}) {
  const [msg, setMsg] = useState('');
  const copy = async () => {
    try { await navigator.clipboard.writeText(shareText); setMsg('Copied. Paste it anywhere.'); } catch { setMsg('Copy was blocked by the browser.'); }
    setTimeout(() => setMsg(''), 2500);
  };
  return (
    <section className="card marquee pt-7 pb-5 px-4 sm:px-6 flex flex-col gap-4" role="status" aria-label="Result">
      <div>
        <p className={`label ${won ? '!text-gold' : '!text-bad'}`}>{won ? "That's a wrap" : 'Cut!'}</p>
        <h3 className="font-display font-bold text-3xl leading-tight mt-1">{headline}</h3>
        <p className="text-mute mt-1">{sub}</p>
      </div>
      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {stats.map(([k, v]) => <div key={k} className="rounded-md border border-line bg-panel2 px-3 py-2"><dt className="label">{k}</dt><dd className="font-display font-semibold text-lg leading-snug">{v}</dd></div>)}
      </dl>
      {children}
      <pre className="whitespace-pre-wrap rounded-md border border-line bg-panel2 px-3 py-2 text-sm font-sans">{shareText}</pre>
      <div className="flex flex-wrap items-center gap-2"><Btn kind="gold" onClick={copy}>Copy result</Btn><Btn onClick={onPractice}>Play a practice round</Btn>{!daily && onDaily && <Btn onClick={onDaily}>Back to today</Btn>}
        {msg && <span role="status" className="text-xs text-mute">{msg}</span>}</div>
      {daily && <p className="text-xs text-mute">A new one opens tomorrow. Practice rounds do not count toward your streak.</p>}
    </section>
  );
}
