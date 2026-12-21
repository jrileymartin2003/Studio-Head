'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeAwards, type Award, type AwardOptions } from '../lib/awards';
import type { RaceView } from '../server/seasonBoard';
import { gsap, reduced } from './motion/gsap';

export interface Member { teamId: string; displayName: string | null; username: string | null }

const JOKE = new Set(['razzie', 'loser']);

function trophyText(a: Award, final: boolean, owner: string): string {
  const w = a.nominees[0];
  return `${a.name}${final ? '' : ' (so far)'}: ${w.label}${a.kind === 'film' ? ` (${w.ownerName})` : ''}${owner ? `, ${owner}` : ''}. ${w.detail}. Studio Head`;
}

/**
 * The trophy: a gold vintage film camera (two reels, a lens) on a fluted, stepped Art Deco column. The engraved plate is
 * HTML below it so it stays crisp. An original design. Joke awards get a tarnished bronze one.
 */
function Statuette({ id, joke }: { id: string; joke: boolean }) {
  const g = `st-${id}`;
  const [a, b, c] = joke ? ['#4a3420', '#7d5a38', '#b38a5c'] : ['#7a5214', '#d39b52', '#fbe7a6'];
  const hole = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} />;
  return (
    <svg viewBox="0 0 120 164" className="w-full h-full" aria-hidden="true">
      <defs>
        <linearGradient id={`${g}-m`} x1="0" x2="1">
          <stop offset="0" stopColor={a} /><stop offset=".38" stopColor={c} /><stop offset=".55" stopColor={b} /><stop offset="1" stopColor={a} />
        </linearGradient>
        <radialGradient id={`${g}-glow`} cx=".5" cy=".42" r=".6"><stop offset="0" stopColor={joke ? '#9a7046' : '#f5d58a'} stopOpacity={joke ? '.35' : '.55'} /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
      </defs>
      <ellipse cx="60" cy="74" rx="58" ry="76" fill={`url(#${g}-glow)`} />
      <g fill={`url(#${g}-m)`}>
        <circle cx="44" cy="25" r="13" /><circle cx="71" cy="21" r="15" />
        <rect x="32" y="38" width="48" height="28" rx="3" />
        <path d="M80 44 L95 38 L95 66 L80 60 Z" /><rect x="95" y="44" width="6" height="16" rx="1.5" />
        <rect x="49" y="66" width="14" height="7" /><rect x="40" y="73" width="32" height="6" />
        <path d="M43 79 L69 79 L66 138 L46 138 Z" />
        <rect x="40" y="138" width="32" height="7" /><rect x="34" y="145" width="44" height="7" /><rect x="28" y="152" width="56" height="12" />
      </g>
      <g fill="#1a1408" opacity=".85">
        {hole(44, 25, 3)}{hole(44, 17.5, 2.6)}{hole(50.5, 28.7, 2.6)}{hole(37.5, 28.7, 2.6)}
        {hole(71, 21, 3.4)}{hole(71, 12.2, 3)}{hole(78.6, 25.4, 3)}{hole(63.4, 25.4, 3)}{hole(40, 52, 5)}
      </g>
      <g stroke="#1a1408" strokeOpacity=".4" strokeWidth="1" fill="none">
        <path d="M50 82 L51 136 M56 82 L56 136 M62 82 L61 136" />
        <path d="M44 92 L56 100 L68 92 M45 104 L56 112 L67 104" />
        <circle cx="40" cy="52" r="7.5" />
      </g>
      <path d="M34 41 L78 41 M47 84 L48.5 134" stroke="#fff" strokeOpacity={joke ? '.15' : '.35'} strokeWidth="1.2" fill="none" />
    </svg>
  );
}

function Envelope({ a, final, meId, members, wasOpened, onOpen }: { a: Award; final: boolean; meId: string | null; members: Member[]; wasOpened: boolean; onOpen: () => void }) {
  const w = a.nominees[0];
  const joke = JOKE.has(a.id);
  const member = members.find((m) => m.teamId === w.ownerId);
  const owner = member?.username ? `@${member.username}` : member?.displayName ?? '';
  const [open, setOpen] = useState(wasOpened);
  const [settled, setSettled] = useState(wasOpened); // final look by class, for reduced motion; otherwise GSAP owns the reveal
  const [copied, setCopied] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  const reveal = (delay = 0) => {
    if (open) return;
    setOpen(true);
    onOpen();
    const el = root.current;
    if (!el || reduced()) { setSettled(true); return; }
    const q = gsap.utils.selector(el);
    requestAnimationFrame(() => {
      const tl = gsap.timeline({ delay });
      tl.to(q('.env-seal'), { scale: 1.25, rotate: -18, duration: 0.18, ease: 'power2.in' })
        .to(q('.env-seal'), { scale: 0.2, opacity: 0, y: 30, rotate: 40, duration: 0.3, ease: 'power2.in' })
        .to(q('.env-flap'), { rotateX: 180, duration: 0.55, ease: 'power3.inOut' }, '-=0.1')
        .set(q('.env-flap'), { zIndex: 0 })
        .fromTo(q('.env-card'), { y: 176 }, { y: -10, duration: 0.9, ease: 'expo.out' }, '-=0.05')
        .to(q('.env-card'), { y: 0, duration: 0.35, ease: 'power2.out' })
        .fromTo(q('.env-shine'), { xPercent: -140 }, { xPercent: 140, duration: 1.1, ease: 'power2.inOut' }, '-=0.25')
        .fromTo(q('.env-winner'), { opacity: 0, y: 10, filter: 'blur(4px)' }, { opacity: 1, y: 0, filter: 'blur(0px)', duration: 0.6, ease: 'expo.out' }, '<0.1')
        .fromTo(q('.env-statue'), { y: 40, opacity: 0, scale: 0.85 }, { y: 0, opacity: 1, scale: 1, duration: 0.9, ease: 'back.out(1.6)' }, '-=0.3')
        .fromTo(q('.env-plate > *'), { opacity: 0, y: 4 }, { opacity: 1, y: 0, stagger: 0.12, duration: 0.4 }, '-=0.35')
        .fromTo(q('.env-spark'), { opacity: 0, scale: 0 }, { opacity: 1, scale: 1, stagger: { each: 0.05, from: 'random' }, duration: 0.25, yoyo: true, repeat: 1 }, '-=0.9');
    });
  };
  // "Open every envelope" bumps `auto`: each still-sealed envelope opens in turn.

  const copy = async () => {
    try { await navigator.clipboard.writeText(trophyText(a, final, owner)); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { /* clipboard refused: the text is on screen */ }
  };
  const tone = joke ? 'text-[#c79a63]' : 'text-gold';

  return (
    <div ref={root} className="relative w-full max-w-[470px] flex flex-col items-center gap-3">
      {/* the stage: the envelope (with its card) beside the statuette */}
      <div className="relative w-full grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_136px] items-end justify-items-center sm:justify-items-stretch gap-3">
        <div className="relative w-full h-[300px] overflow-hidden [perspective:900px]">
          {/* back of the envelope */}
          <div className="absolute inset-x-0 bottom-0 h-[130px] z-[1] bg-[#bba979] border border-[#8a744a]" />
          {/* the card: tucked inside while sealed, rises clear of the envelope when opened */}
          <div className={`env-card absolute inset-x-4 top-[14px] h-[168px] z-[2] overflow-hidden border ${joke ? 'border-[#9a7046]/60' : 'border-gold/70'} bg-[#f1e7cf] text-[#1b1610] px-4 py-3 flex flex-col justify-center text-center shadow-[0_8px_30px_rgba(0,0,0,.5)] ${settled ? '' : 'translate-y-[176px]'}`}>
            <span className="env-shine pointer-events-none absolute inset-y-0 -left-1/2 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-[#fff6d6] to-transparent opacity-80" />
            <span aria-hidden="true" className="absolute inset-1.5 border border-[#b99a5e]/50 pointer-events-none" />
            <p className="relative font-cond text-[13px] font-semibold uppercase tracking-[.14em] text-[#6b5a3c] clamp1">{a.name}</p>
            <p className="relative font-cond text-[13px] font-semibold uppercase tracking-[.14em] text-[#6b5a3c] mt-1.5">{final ? 'And the winner is' : 'Leading so far'}</p>
            <p className={`env-winner relative font-display font-semibold leading-[1.05] mt-1 text-[clamp(20px,5vw,28px)] line-clamp-2 ${settled ? '' : 'opacity-0'}`} style={{ backgroundImage: joke ? 'linear-gradient(100deg,#5a3f24,#9a7046 45%,#5a3f24)' : 'linear-gradient(100deg,#7a5214,#c58a2e 35%,#e8b85a 50%,#c58a2e 65%,#7a5214)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{w.label}</p>
            <p className="relative text-[12px] mt-1.5 text-[#4a3f2c] clamp1">{a.kind === 'film' ? `${w.ownerName}${owner ? ` · ${owner}` : ''}` : owner || w.detail}</p>
          </div>
          {/* front pocket of the envelope, a V cut into its top */}
          <div className="absolute inset-x-0 bottom-0 h-[130px] z-[3] pointer-events-none">
            <div className="absolute inset-0 bg-[#d8c7a0]" style={{ clipPath: 'polygon(0 0, 50% 42%, 100% 0, 100% 100%, 0 100%)', backgroundImage: 'linear-gradient(160deg, rgba(255,255,255,.2), transparent 45%), linear-gradient(20deg, rgba(0,0,0,.16), transparent 55%)' }} />
            <p className="absolute bottom-3 inset-x-0 text-center font-cond text-[13px] font-semibold uppercase tracking-[.14em] text-[#5a4a2c]">{a.kind === 'film' ? 'Film award' : 'Studio award'}</p>
          </div>
          {/* the flap, hinged on the envelope's top edge: points down while sealed, flips up behind the card */}
          <div className={`env-flap absolute inset-x-0 top-[170px] h-[70px] origin-top ${settled ? 'z-0 [transform:rotateX(180deg)]' : 'z-[4]'}`}>
            <div className="absolute inset-0 bg-[#cdb98c]" style={{ clipPath: 'polygon(0 0, 100% 0, 50% 100%)', backgroundImage: 'linear-gradient(180deg, rgba(0,0,0,.14), transparent 70%)' }} />
          </div>
          {/* wax seal on the flap's tip */}
          <div className={`env-seal absolute left-1/2 top-[196px] z-[5] -ml-6 size-12 rounded-full grid place-items-center text-[#f1d9b0] font-display font-semibold text-[15px] tracking-wider ${settled ? 'opacity-0' : ''} ${open ? 'pointer-events-none' : ''}`} style={{ background: 'radial-gradient(circle at 35% 30%, #b2463a, #8a2c22 55%, #5c1a14)', boxShadow: 'inset 0 0 0 3px rgba(0,0,0,.18), 0 2px 6px rgba(0,0,0,.5)' }} aria-hidden="true">SH</div>
          {/* sparks */}
          {open && Array.from({ length: 10 }).map((_, k) => (
            <span key={k} aria-hidden="true" className="env-spark absolute z-[6] size-1.5 rounded-full opacity-0" style={{ left: `${6 + ((k * 37) % 88)}%`, top: `${4 + ((k * 53) % 56)}%`, background: joke ? '#c79a63' : '#f7dc93', boxShadow: `0 0 8px ${joke ? '#9a7046' : '#f3cf7c'}` }} />
          ))}
        </div>
        {/* the trophy on its black base, with the engraved plate */}
        <div className={`env-statue w-[150px] sm:w-auto flex-col items-center pb-1 ${open ? 'flex' : 'hidden sm:flex'} ${settled ? '' : 'opacity-0'}`} aria-hidden={!open}>
          <div className="w-[78%] h-[168px] sm:h-[180px]"><Statuette id={a.id} joke={joke} /></div>
          <div className="w-full bg-[#121210] border border-[#3a3428] px-1.5 py-1.5 shadow-[0_6px_18px_rgba(0,0,0,.6)]">
            <div className="env-plate border px-1 py-1 text-center leading-tight" style={{ borderColor: joke ? '#9a7046' : '#e8c477', background: joke ? 'linear-gradient(180deg,#7a5734,#4a331d)' : 'linear-gradient(180deg,#e2b862,#a87628)' }}>
              <p className="text-[8px] uppercase tracking-[.14em] text-[#1d140a] font-semibold">{a.name}</p>
              <p className="text-[10.5px] text-[#1d140a] font-display font-semibold mt-0.5 leading-[1.1]">{w.ownerName}</p>
              {owner && <p className="text-[9px] text-[#2b1e0e] mt-0.5 break-all">{owner}</p>}
            </div>
          </div>
        </div>
      </div>

      <div className="w-full text-center">
        <p className="label">{a.name}{final ? '' : ' · so far'}</p>
        {!open ? (
          <>
            <p className="text-xs text-mute mt-1">{a.blurb}</p>
            <button type="button" onClick={() => reveal()} className="mt-2 border border-gold/60 px-4 py-1.5 font-cond text-[13px] font-semibold uppercase tracking-[.14em] text-gold hover:bg-gold/10" aria-label={`Open the ${a.name} envelope`}>Open the envelope</button>
          </>
        ) : (
          <>
            <p className={`text-sm mt-1 ${tone}`}>{w.ownerId === meId ? 'That’s you.' : `${w.ownerName}${owner ? ` · ${owner}` : ''}`}{a.bonus > 0 ? ` · +${a.bonus} bonus points` : ''}</p>
            {a.nominees.length > 1 && <p className="text-xs text-mute mt-1">Also nominated: {a.nominees.slice(1, 3).map((n) => `${n.label} (${n.detail})`).join(' · ')}</p>}
            <button type="button" onClick={copy} className="mt-2 border border-line px-3 py-1 font-cond text-[13px] font-semibold uppercase tracking-[.14em] hover:border-mute">{copied ? 'Copied' : 'Copy trophy card'}</button>
          </>
        )}
      </div>
      <p className="sr-only" aria-live="polite">{open ? `${a.name}: ${w.label}${a.kind === 'film' ? `, ${w.ownerName}` : ''}${owner ? `, ${owner}` : ''}.` : ''}</p>
    </div>
  );
}

/** The ceremony as a show: one envelope at a time centre stage, the running order beside it filling in as winners are read. */
export function Ceremony({ race, opts, meId, members = [] }: { race: RaceView | null; opts: AwardOptions; meId: string | null; members?: Member[] }) {
  const awards = useMemo(() => (race ? computeAwards(race, opts) : []), [race, opts]);
  const [at, setAt] = useState(0);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [skipped, setSkipped] = useState(0); // remounts the envelope on stage after a skip, so it shows opened
  const final = race?.season?.status === 'complete';
  const cur = awards[Math.min(at, awards.length - 1)];
  const ownerOf = (a: Award) => {
    const m = members.find((x) => x.teamId === a.nominees[0].ownerId);
    return m?.username ? `@${m.username}` : '';
  };
  return (
    <section aria-label="Awards ceremony" className="relative">
      <span aria-hidden="true" className="absolute -inset-x-16 -top-10 h-[520px] pointer-events-none" style={{ background: 'radial-gradient(35% 55% at 38% 40%, rgba(211,155,82,.14), transparent 70%)' }} />
      <div className="relative flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h2 className="titlecard text-[clamp(36px,4.2vw,56px)]">The awards ceremony</h2>
        <p className="aside">{final ? 'Final results.' : 'A preview: winners so far, not final.'}</p>
      </div>
      <p className="relative aside text-[15px] mt-1 max-w-[70ch]">Break each seal in turn. Every winner gets a gold camera trophy engraved with the award, the studio and its owner’s username.{awards.some((a) => a.bonus > 0) ? ' Genre Crowns, Eye for Talent and Sleeper of the Year pay bonus points once the season is complete.' : ''}</p>
      {awards.length === 0 ? <p className="relative py-6 text-mute">No envelopes yet. Awards open after the first weekend is scored.</p> : (
        <div className="relative mt-8 grid gap-10 lg:grid-cols-[minmax(0,1fr)_300px] items-start">
          <div className="flex flex-col items-center">
            <p className="label mb-3">Envelope {at + 1} of {awards.length}</p>
            <Envelope key={`${cur.id}-${skipped}`} a={cur} final={!!final} meId={meId} members={members} wasOpened={opened.has(cur.id)} onOpen={() => setOpened((s) => new Set(s).add(cur.id))} />
            <div className="flex gap-3 mt-5">
              <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)} className="rounded-full border border-line px-4 py-2 text-sm hover:border-mute disabled:opacity-30">Previous</button>
              <button type="button" disabled={at >= awards.length - 1} onClick={() => setAt(at + 1)} className={`rounded-full px-5 py-2 text-sm font-semibold disabled:opacity-30 ${opened.has(cur.id) ? 'bg-gold text-bg' : 'border border-line hover:border-mute'}`}>Next envelope</button>
            </div>
          </div>
          <nav aria-label="Running order">
            <p className="font-display font-semibold text-[22px] mb-2">The running order</p>
            <ol className="border-t border-line">
              {awards.map((a, i) => {
                const seen = opened.has(a.id);
                return (
                  <li key={a.id} className="border-b border-line">
                    <button type="button" onClick={() => setAt(i)} aria-current={i === at ? 'step' : undefined} className={`w-full text-left py-2.5 flex items-baseline gap-3 ${i === at ? 'text-gold' : ''}`}>
                      <span className="num text-xs text-mute w-5 shrink-0">{i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-semibold clamp1">{a.name}</span>
                        <span className={`block text-xs clamp1 ${seen ? 'text-ink' : 'text-mute italic'}`}>{seen ? `${a.nominees[0].label}${a.kind === 'film' ? ` · ${a.nominees[0].ownerName}` : ''}${ownerOf(a) ? ` · ${ownerOf(a)}` : ''}` : 'Sealed'}</span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
            {opened.size < awards.length && (
              <button type="button" onClick={() => { setOpened(new Set(awards.map((a) => a.id))); setSkipped((n) => n + 1); }} className="mt-3 text-sm text-mute underline underline-offset-4 hover:text-ink">Skip the show: reveal every winner</button>
            )}
          </nav>
        </div>
      )}
    </section>
  );
}
