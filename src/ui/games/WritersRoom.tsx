'use client';
import { useEffect, useMemo, useState } from 'react';
import { dateKey, streak } from '../../lib/games/daily';
import { levelTag, logName, type Level } from '../../lib/games/level';
import { RULES, SLOTS, dailyDeck, filmTitle, grade, makeDeck, pairsInDeck, perfectCut, score, verdict, winPctFor, writersShare, type Card } from '../../lib/games/writers';
import { Btn } from '../Atoms';
import type { Route } from '../Shell';
import { Result } from './Result';
import { useGameLog } from './useGameLog';

// v2: the real-talent decks. Results from the first version's decks are kept apart, so a changed deck never locks a day.
const LOG = 'writers.v2';
const PICKS_KEY = 'studiohead.games.writers.picks.v2'; // { "<day>|<level>": [card ids] } so today's film can be shown again

export function WritersRoom({ level = 'medium' }: { go: (r: Route) => void; level?: Level }) {
  const today = dateKey();
  const [practice, setPractice] = useState<string | null>(null);
  return <Room key={practice ?? today} level={level} seed={practice} today={today} onPractice={() => setPractice(String(Date.now()))} onDaily={() => setPractice(null)} />;
}

function Room({ level, seed, today, onPractice, onDaily }: { level: Level; seed: string | null; today: string; onPractice: () => void; onDaily: () => void }) {
  const { log, ready, record } = useGameLog(logName(LOG, level));
  const daily = !seed;
  const deck = useMemo(() => (seed ? makeDeck(`writers:practice:${seed}`, level) : dailyDeck(today, level)), [seed, today, level]);
  const best = useMemo(() => perfectCut(deck), [deck]);
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [slot, setSlot] = useState(0);
  const [done, setDone] = useState(false);
  const [showBest, setShowBest] = useState(false);
  const saved = daily && ready ? log[today] : undefined;

  // Today's film was already greenlit in this browser: show it again, locked.
  useEffect(() => {
    if (!saved) return;
    try {
      const ids = (JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}') as Record<string, string[]>)[`${today}|${level}`];
      // Only restore a film whose every card is in today's deck; anything else is shown as a score without the film.
      if (ids?.length === SLOTS.length && deck.slots.every((s, i) => s.cards.some((c) => c.id === ids[i]))) setPicks(Object.fromEntries(SLOTS.map((s, i) => [s.key, ids[i]])));
    } catch { /* show the result without the film */ }
  }, [saved, today, level, deck]);

  const rules = RULES[level];
  const cards: Array<Card | null> = deck.slots.map((s) => s.cards.find((c) => c.id === picks[s.key]) ?? null);
  const raw = score(cards);
  const filled = cards.filter(Boolean).length;
  const over = raw.spent > deck.cap;
  // Cinephile: no running total, so an over-budget film can be greenlit, and it is shut down: no opening.
  const shutDown = over && rules.overCapIsZero;
  const sc = shutDown ? { ...raw, gross: 0, lines: [] } : raw;
  const ready8 = filled === SLOTS.length && (!over || rules.overCapIsZero);
  const locked = done || !!saved;
  const g = shutDown ? { pct: 0, name: 'Production shut down', perfect: false } : grade(sc.gross, best.gross);
  const won = g.pct >= winPctFor(level);
  const s = deck.slots[slot];

  const choose = (c: Card) => {
    if (locked) return;
    if (!rules.canChange && picks[s.key]) return; // Medium and Cinephile: a pick is final
    const first = !picks[s.key];
    setPicks((p) => ({ ...p, [s.key]: c.id }));
    if (first && slot < SLOTS.length - 1) setSlot(slot + 1);
  };
  const greenlight = () => {
    if (!ready8 || locked) return;
    setDone(true);
    if (daily) {
      record(today, { won, score: g.pct, par: 100, hints: 0 });
      try {
        const all = JSON.parse(localStorage.getItem(PICKS_KEY) ?? '{}') as Record<string, string[]>;
        all[`${today}|${level}`] = cards.map((c) => c!.id);
        localStorage.setItem(PICKS_KEY, JSON.stringify(all));
      } catch { /* not kept */ }
    }
  };
  const st = streak(log, today);
  const tag = levelTag(level);

  return (
    <div className="flex flex-col gap-5">
      {/* the brief */}
      <section className="flex flex-wrap items-end justify-between gap-4 border border-line p-4 sm:p-6" style={{ background: 'radial-gradient(40% 90% at 85% 10%, rgba(211,155,82,.2), transparent 70%), radial-gradient(50% 100% at 6% 100%, rgba(60,118,108,.2), transparent 70%)' }}>
        <div className="min-w-0 flex-1 basis-[280px]">
          <p className="label">{daily ? `Today’s deck · ${today}` : 'Practice deck'}{daily && ready ? ` · streak ${st.current} (best ${st.best})` : ''}</p>
          <p className="font-display italic text-xl sm:text-2xl text-mute mt-1">Eight slots. Three cards each. A ${deck.cap}M cap. Find the perfect cut in one take.</p>
          <p className="text-xs text-mute mt-1">{level === 'easy' ? 'Each card shows what it works with today. Change any pick until you greenlight.' : level === 'medium' ? 'Picks are final: once you circle a card, that slot is locked. Read the credits for the connections.' : 'Picks are final, there is no running total and fees come in awkward amounts. Keep your own tally: a film over the cap is shut down.'}</p>
          {rules.showTotal ? (
          <div className="mt-3 max-w-md">
            <div className="flex justify-between label"><span>Budget spent</span><span className={over ? '!text-bad' : '!text-gold'}>${raw.spent}M of ${deck.cap}M</span></div>
            <div className="h-2 mt-2 bg-line"><div className={`h-full transition-[width] duration-300 ${over ? 'bg-bad' : 'bg-gold'}`} style={{ width: `${Math.min(100, (raw.spent / deck.cap) * 100)}%` }} /></div>
            <p className={`text-xs mt-2 ${over ? 'text-bad' : 'text-mute'}`}>{over ? `Over the cap by $${Math.round((sc.spent - deck.cap) * 10) / 10}M. ${rules.canChange ? 'Swap a card to greenlight.' : 'Picks are final: this film cannot be greenlit.'}` : `$${Math.round((deck.cap - sc.spent) * 10) / 10}M left · ${filled} of ${SLOTS.length} slots filled`}</p>
          </div>
          ) : (
            <p className="mt-3 label">Cap ${deck.cap}M · {filled} of {SLOTS.length} slots filled · no running total</p>
          )}
        </div>
        <div className="border border-[#8a2c22] bg-[#8a2c22]/10 px-4 py-3 -rotate-1 shrink-0">
          <p className="label !text-[#d8705e]">Today’s target</p>
          <p className="font-display font-semibold text-5xl leading-none text-[#e8c477] mt-1 num">${best.gross}M</p>
          <p className="text-xs text-mute mt-1 max-w-[230px]">One combination of these cards opens this big under the cap.</p>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] items-start">
        {/* the deck, one slot at a time */}
        <section aria-labelledby="wr-slot" className="flex flex-col gap-4 min-w-0">
          <div role="tablist" aria-label="Slots" className="flex flex-wrap gap-1.5">
            {deck.slots.map((x, i) => (
              <button key={x.key} type="button" role="tab" aria-selected={i === slot} onClick={() => setSlot(i)}
                className={`px-2.5 py-2 font-cond text-[13px] font-semibold uppercase tracking-[.14em] border ${i === slot ? 'bg-gold text-bg border-gold' : picks[x.key] ? 'border-line text-ink' : 'border-line text-mute'}`}>
                {x.label}{picks[x.key] ? ' ✓' : ''}
              </button>
            ))}
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <h3 id="wr-slot" className="titlecard text-[30px] sm:text-[36px]">{s.label}</h3>
            <p className="label">{s.hint}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {s.cards.map((c, i) => {
              const on = picks[s.key] === c.id;
              const slotLocked = !rules.canChange && !!picks[s.key];
              const hints = rules.showPairs ? pairsInDeck(c, deck) : [];
              return (
                <button key={c.id} type="button" onClick={() => choose(c)} aria-pressed={on} disabled={locked || slotLocked}
                  className="relative text-left p-4 pt-3 min-h-[200px] flex flex-col gap-2 bg-[#efe8d4] text-[#1b1712] shadow-[0_6px_16px_rgba(0,0,0,.45)] transition-transform duration-200 enabled:hover:-translate-y-1 disabled:cursor-default"
                  style={{ transform: `rotate(${[-1.1, 0.6, -0.4][i]}deg)` }}>
                  <span aria-hidden="true" className="absolute inset-x-0 top-9 h-px bg-[#b8322a]/70" />
                  <span className="font-cond text-[13px] font-semibold uppercase tracking-[.14em] text-[#6b5a3c]">{s.label} · card {i + 1}</span>
                  <span className="font-display font-semibold text-[24px] leading-[1.05] mt-2">{c.label}</span>
                  {c.known && <span className="text-[12px] leading-snug text-[#3d342a] italic">{c.known}</span>}
                  {(!c.known || rules.showTags) && c.sub && <span className="text-[13px] leading-snug text-[#3d342a]">{c.sub}</span>}
                  {hints.length > 0 && <span className="text-[11px] leading-snug text-[#2f6b3c]">Works with: {hints.join(' · ')}</span>}
                  <span className="mt-auto flex justify-between gap-2 text-[11px] tracking-[.1em] text-[#3d342a]"><span className="num">{c.cost ? `$${c.cost}M` : 'FREE'}</span><span className="text-right">{rules.showTags ? c.tag : ''}</span></span>
                  {slotLocked && !on && <span aria-hidden="true" className="absolute inset-0 bg-[#0a0b09]/35" />}
                  {on && <span aria-hidden="true" className="absolute -inset-2 border-[3px] border-[#b8322a] pointer-events-none" style={{ borderRadius: '46% 54% 44% 56% / 52% 48% 56% 44%', transform: 'rotate(-2deg)' }} />}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-mute">Everyone gets the same deck today. Cards carry chemistry: some pairings lift each other, some clash. The breakdown after the reveal shows exactly why. Real actors and filmmakers, described by films they are known for; their fees, values and pairings are invented game numbers, not real salaries, opinions or predictions, and no one named is involved with or endorses this game. <a href="/contact" className="underline underline-offset-2 hover:text-ink">Ask to remove a name</a>.</p>
        </section>

        {/* the treatment, filled in as you pick */}
        <aside aria-label="Your film" className="relative bg-[#f3ecd9] text-[#1b1712] px-6 pl-10 py-6 shadow-[0_18px_40px_rgba(0,0,0,.55)] rotate-[.5deg]">
          <span aria-hidden="true" className="absolute inset-y-0 left-6 w-px bg-[#b8322a]/55" />
          <p className="text-center text-[12px] tracking-[.1em] text-[#6b5a3c]" style={{ fontFamily: 'Courier New, monospace' }}>TREATMENT · DRAFT 1</p>
          <h3 className="text-center font-bold text-[22px] tracking-[.06em] uppercase mt-2" style={{ fontFamily: 'Courier New, monospace' }}>{filmTitle(cards)}</h3>
          <p className="text-center text-[13px] text-[#6b5a3c] mb-4" style={{ fontFamily: 'Courier New, monospace' }}>{cards[7]?.sub ?? 'Pick a hook to name your film.'}</p>
          <dl className="grid grid-cols-[100px_minmax(0,1fr)] gap-x-2 gap-y-2 text-[13px]" style={{ fontFamily: 'Courier New, monospace' }}>
            {deck.slots.map((x, i) => (
              <div key={x.key} className="contents">
                <dt className="uppercase text-[11px] tracking-[.08em] text-[#6b5a3c] pt-0.5">{x.label}</dt>
                <dd className={cards[i] ? '' : 'text-[#a89c80]'}>{cards[i]?.label ?? '________________'}</dd>
              </div>
            ))}
          </dl>
          {!locked && (
            <button type="button" onClick={greenlight} disabled={!ready8} className="mt-5 w-full py-3.5 text-[13px] tracking-[.3em] uppercase text-[#f4eedc] bg-[#8a2c22] disabled:bg-[#6d6a62]">
              {ready8 ? 'Greenlight it' : over ? 'Over budget' : 'Fill every slot'}
            </button>
          )}
          {locked && <span aria-hidden="true" className="block w-fit ml-auto mt-4 marker text-[24px] text-[#b8322a] border-[3px] border-[#b8322a] px-2 -rotate-[8deg]">Greenlit</span>}
        </aside>
      </div>

      {/* the reveal */}
      {locked && (
        <>
          {filled === SLOTS.length ? (
            <section aria-live="polite" className="grid gap-6 lg:grid-cols-2 border border-line p-4 sm:p-6" style={{ background: 'radial-gradient(50% 120% at 20% 0%, rgba(211,155,82,.18), transparent 70%)' }}>
              <div className="min-w-0">
                <p className="label">Opening weekend · worldwide projection</p>
                <p className="font-display font-semibold text-[72px] sm:text-[88px] leading-none text-gold num hal mt-2">{shutDown ? 'Shut down' : `$${sc.gross}M`}</p>
                {shutDown && <p className="text-sm text-bad mt-2">The film came in at ${raw.spent}M, ${Math.round((raw.spent - deck.cap) * 10) / 10}M over the ${deck.cap}M cap. The studio pulled the plug before it opened.</p>}
                <div className="mt-4 max-w-lg">
                  <div className="flex flex-wrap justify-between items-baseline gap-2"><span className={`marker text-2xl ${g.perfect ? 'text-[#e8c477]' : g.pct >= 75 ? 'text-gold' : 'text-[#d8705e]'}`}>{g.name}</span><span className="label">{g.pct}% of the perfect cut · ${best.gross}M</span></div>
                  <div className="relative h-2.5 mt-2 bg-line"><div className={`h-full ${g.perfect ? 'bg-[#e8c477]' : g.pct >= 75 ? 'bg-gold' : 'bg-[#d8705e]'}`} style={{ width: `${g.pct}%` }} /><span aria-hidden="true" className="absolute -right-px -top-1.5 -bottom-1.5 w-0.5 bg-[#e8c477]" /></div>
                  <p className="text-sm mt-2 text-mute">{g.perfect ? 'You found it. Nobody can open bigger with today’s deck.' : shutDown ? 'Keep a running tally next time.' : `$${best.gross - sc.gross}M left on the table.`}</p>
                </div>
                <div className="flex flex-wrap gap-6 mt-4">
                  <p><span className="label block">Critics</span><span className="font-display font-semibold text-3xl num">{sc.critics}%</span></p>
                  <p><span className="label block">Verdict</span><span className="marker text-2xl text-gold">{verdict(sc)}</span></p>
                  <p><span className="label block">Return on ${sc.spent}M</span><span className="font-display font-semibold text-3xl num">{(sc.gross / Math.max(1, sc.spent)).toFixed(1)}×</span></p>
                </div>
              </div>
              <div className="min-w-0">
                <p className="label mb-2">Why it opened there</p>
                <ul className="border-t border-line">
                  {sc.lines.slice(0, 10).map((l) => (
                    <li key={l.why} className="flex justify-between gap-3 py-2 border-b border-line text-sm"><span>{l.why}</span><span className={`num whitespace-nowrap ${l.amt > 0 ? 'text-good' : 'text-bad'}`}>{l.amt > 0 ? '+' : '−'}${Math.abs(l.amt)}M</span></li>
                  ))}
                </ul>
                <button type="button" onClick={() => setShowBest((v) => !v)} className="mt-4 px-4 py-2.5 font-cond text-[13px] font-semibold uppercase tracking-[.14em] border border-[#e8c477] text-[#e8c477]">{showBest ? 'Hide the perfect cut' : 'Show the perfect cut'}</button>
                {showBest && (
                  <div className="mt-3 border border-[#e8c477] bg-[#e8c477]/5 p-4">
                    <p className="label !text-[#e8c477]">The perfect cut · ${best.gross}M · {best.critics}% critics · ${best.spent}M spent</p>
                    <p className="font-bold uppercase text-lg mt-1 mb-2" style={{ fontFamily: 'Courier New, monospace' }}>{filmTitle(best.cards)}</p>
                    <dl className="grid grid-cols-[96px_minmax(0,1fr)] gap-x-2 gap-y-1.5 text-sm">
                      {deck.slots.map((x, i) => (
                        <div key={x.key} className="contents">
                          <dt className="label pt-0.5">{x.label}</dt>
                          <dd className={picks[x.key] === best.cards[i].id ? 'text-good' : 'text-[#e8c477]'}>{best.cards[i].label}{picks[x.key] === best.cards[i].id ? '  ✓ you had it' : ''}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>
                )}
              </div>
            </section>
          ) : null}
          <Result won={saved ? saved.won : won} daily={daily} onPractice={onPractice} onDaily={onDaily}
            headline={saved && filled < SLOTS.length ? `${saved.score}% of the perfect cut` : shutDown ? `${filmTitle(cards)}: shut down` : `${filmTitle(cards)}: $${sc.gross}M`}
            sub={(saved ? saved.won : won) ? `A win: ${winPctFor(level)}% of the perfect cut or better.` : `Reach ${winPctFor(level)}% of the perfect cut to win the day.`}
            stats={[['Your opening', filled === SLOTS.length ? `$${sc.gross}M` : '—'], ['Perfect cut', `$${best.gross}M`], ['Score', `${saved && filled < SLOTS.length ? saved.score : g.pct}%`], ['Critics', filled === SLOTS.length ? `${sc.critics}%` : '—']]}
            shareText={filled === SLOTS.length ? (shutDown ? `Studio Head · Writers Room${tag} · ${today}\n${filmTitle(cards)}: shut down, over the $${deck.cap}M cap 🛑` : writersShare(today, tag, cards as Card[], sc, best.gross)) : `Studio Head · Writers Room${tag} · ${today}\n${saved?.score ?? 0}% of the perfect cut`} />
        </>
      )}
      {!locked && !daily && <div><Btn small onClick={onDaily}>Back to today</Btn></div>}
    </div>
  );
}
