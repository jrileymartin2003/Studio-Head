'use client';
import { useEffect, useRef, useState } from 'react';

const REPO_ISSUES = 'https://github.com/jrileymartin2003/Studio-Head/issues/new';
const EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL;

export const FAQS: [string, string][] = [
  ['What is Studio Head?', 'A fantasy league for movie fans. You and 1 to 9 friends draft upcoming films and score points when they open. There is also a Cinema club (diary, watchlist, Top 10, discovery) and the Daily Matinee games.'],
  ['How does the draft work?', 'It is a short snake draft: each studio takes 4 tentpoles (the Head of Production can set 3 to 5), and a pick timer keeps things moving. Tentpoles score double. You can use Auto-pick if you are stuck.'],
  ['What is the weekly pickup?', 'After the draft, every week you bid blind on up to three films opening soon that nobody owns, from a season budget of play money. Bids lock Thursday at 6:00 PM Eastern; the highest bid wins the film for good. Every bid is shown afterwards. Win nothing, and you get a free add until Friday evening.'],
  ['How are points scored?', 'Every film you own scores on its first four weekends from box office, critics and audiences. Your points pile up all season. Each weekend every studio is also ranked against the whole league, and the better your place, the bigger the ranking bonus. Most total points wins. The Rules & scoring tab shows every number.'],
  ['Can we change the scoring or league size?', 'Yes. The Head of Production can open League settings to change the number of players (2 to 10), the box office points, the critic and audience tables and the award bonuses.'],
  ['What if a film’s release date changes?', 'It stays yours and scores when it opens. If it leaves the season, its bid comes back. You can also cut up to two films a season before they open.'],
  ['How do the Daily Matinee games work?', 'Everyone gets the same puzzles on the same date, on Easy, Medium or Cinephile. Each level keeps its own streak.'],
  ['How do I watch a film on my watchlist?', 'In Watchlist, pick the streaming services you have. Films on those services get a Watch button that opens the film’s watch page. Streaming services do not let other sites sign in to your account, so nothing is linked beyond your choices.'],
  ['Is this gambling? Does it cost anything?', 'No. Studio Head is free, with no entry fees and no prizes of value. The $M budgets and bids are play money that cannot be bought, sold or cashed out.'],
  ['Where is my data stored?', 'Your diary, watchlist, services and game results stay in this browser. League data lives on the server. The Privacy page has the details and how to delete your account.'],
  ['Where does the film information come from?', 'Release dates and credits come from Wikipedia and TMDB. Where-to-watch data comes from JustWatch through TMDB.'],
];

/** A film-clapper button in the corner. Hover (or tap) for common questions and ways to reach us. */
export function Faq() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hover = (on: boolean) => { if (timer.current) clearTimeout(timer.current); if (on) setOpen(true); else timer.current = setTimeout(() => setOpen(false), 220); };
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDoc); window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDoc); window.removeEventListener('keydown', onKey); };
  }, [open]);
  const mail = EMAIL ? `mailto:${EMAIL}?subject=${encodeURIComponent('Studio Head question')}` : null;
  return (
    <div ref={ref} className="fixed z-40 right-[max(16px,env(safe-area-inset-right))] bottom-[calc(104px+env(safe-area-inset-bottom))] lg:bottom-6"
      onPointerEnter={(e) => e.pointerType === 'mouse' && hover(true)} onPointerLeave={(e) => e.pointerType === 'mouse' && hover(false)}>
      {open && (
        <div role="dialog" aria-label="Frequently asked questions" className="absolute bottom-full right-0 pb-3 w-[min(360px,calc(100vw-32px))] animate-rise">
          <div className="island-card drop p-5 max-h-[min(70vh,560px)] overflow-y-auto">
                        <h2 className="hd text-3xl mt-1">Questions &amp; answers</h2>
            <div className="mt-3 flex flex-col divide-y divide-line border-y border-line">
              {FAQS.map(([q, a]) => (
                <details key={q} className="group py-2.5">
                  <summary className="cursor-pointer list-none flex items-start justify-between gap-3 text-sm font-semibold marker:hidden [&::-webkit-details-marker]:hidden">
                    <span>{q}</span><span className="text-gold transition-transform group-open:rotate-45" aria-hidden="true">+</span>
                  </summary>
                  <p className="mt-1.5 text-sm text-mute leading-relaxed">{a}</p>
                </details>
              ))}
            </div>
            <p className="label mt-4 mb-2">Still stuck? Get in touch</p>
            <div className="flex flex-wrap gap-2">
              {mail && <a href={mail} className="pill bg-gold text-[color:var(--on-gold)] font-medium text-sm px-4 py-1.5">Email us</a>}
              <a href={`${REPO_ISSUES}?title=${encodeURIComponent('Question: ')}`} target="_blank" rel="noopener noreferrer" className={`pill font-medium text-sm px-4 py-1.5 ${mail ? 'border border-line hover:border-mute' : 'bg-gold text-[color:var(--on-gold)]'}`}>Ask a question ↗</a>
              <a href={`${REPO_ISSUES}?title=${encodeURIComponent('Bug: ')}`} target="_blank" rel="noopener noreferrer" className="pill border border-line font-medium text-sm px-4 py-1.5 hover:border-mute">Report a problem ↗</a>
              <a href="/contact" className="pill border border-line font-medium text-sm px-4 py-1.5 hover:border-mute">Contact &amp; privacy</a>
            </div>
          </div>
        </div>
      )}
      <button type="button" aria-haspopup="dialog" aria-expanded={open} aria-label="Help and frequently asked questions" onClick={() => setOpen((o) => !o)}
        className="grid place-items-center size-11 lg:size-14 rounded-full bg-ink text-bg shadow-[0_12px_24px_-12px_rgba(14,14,13,.6)] hover:bg-gold transition-colors">
        <svg viewBox="0 0 40 40" className="size-7 lg:size-8" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 16h30v17a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V16z" /><path d="M5 16l-1.5-7 28-4 1.5 7M11 11l4 5M19 10l4 6M27 8.5l4 6" />
          <path d="M17 24.5a3.2 3.2 0 1 1 4.6 2.9c-1 .6-1.6 1.2-1.6 2.3" /><circle cx="20" cy="32.4" r=".6" fill="currentColor" />
        </svg>
      </button>
    </div>
  );
}
