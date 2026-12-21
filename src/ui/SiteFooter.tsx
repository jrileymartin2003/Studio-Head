/** One footer for every page: where to go next, the legal pages, and the plain-language notices. */
export const NOT_AFFILIATED =
  'Studio Head is an independent fan project. It is not affiliated with, sponsored or endorsed by any film studio, distributor, or the makers of any film it mentions. Film titles, posters, studio names and trademarks belong to their owners and are used only to identify the films.';
export const PLAY_MONEY =
  'Free to play. No entry fees, no prizes of value. Budgets shown in $M are play money: they cannot be bought, sold or cashed out.';

const LINKS: [string, string][] = [
  ['The league', '/#hub'], ['Cinema club', '/#diary'], ['Daily Matinee', '/#matinee'],
];
const LEGAL: [string, string][] = [
  ['Terms of Use', '/terms'], ['Privacy', '/privacy'], ['Credits & data', '/credits'], ['Contact & takedown', '/contact'],
];

export function SiteFooter({ className = '' }: { className?: string }) {
  const year = new Date().getFullYear();
  return (
    <footer className={`border-t border-line pt-8 pb-4 grid gap-8 md:grid-cols-[1.2fr_1fr_1fr] text-sm ${className}`} aria-label="Site">
      <div className="flex flex-col gap-3 max-w-[52ch]">
        <a href="/" className="font-display font-semibold uppercase tracking-[.42em] text-[16px] hover:text-gold transition-colors">Studio <span className="text-gold">Head</span></a>
        <p className="text-[13px] text-mute leading-relaxed">{PLAY_MONEY}</p>
        <p className="text-[13px] text-mute leading-relaxed">{NOT_AFFILIATED}</p>
      </div>
      <nav aria-label="Sections" className="flex flex-col gap-2">
        <p className="label mb-1">Play</p>
        {LINKS.map(([l, h]) => <a key={h} href={h} className="w-fit hover:text-gold underline-offset-4 hover:underline">{l}</a>)}
      </nav>
      <nav aria-label="Legal" className="flex flex-col gap-2">
        <p className="label mb-1">The fine print</p>
        {LEGAL.map(([l, h]) => <a key={h} href={h} className="w-fit hover:text-gold underline-offset-4 hover:underline">{l}</a>)}
      </nav>
      <p className="md:col-span-3 text-[12px] text-mute border-t border-line pt-4">
        © {year} Studio Head. All rights reserved. This product uses the TMDB API but is not endorsed or certified by TMDB.
      </p>
    </footer>
  );
}
