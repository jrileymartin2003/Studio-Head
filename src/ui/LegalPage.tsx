import { SiteFooter } from './SiteFooter';

export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || '';
export const UPDATED = 'December 21, 2026';

/** A plain reading page for the fine print: the credit title, one column of text, the site footer. */
export function LegalPage({ title, children, dated = true }: { title: string; children: React.ReactNode; dated?: boolean }) {
  return (
    <div className="min-h-screen overflow-x-clip">
      <header className="border-b border-line">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 h-16 flex items-center justify-between">
          <a href="/" aria-label="Studio Head home" className="font-display font-semibold uppercase tracking-[.42em] text-[18px] hover:text-gold transition-colors">Studio <span className="text-gold">Head</span></a>
          <a href="/" className="font-cond text-[15px] font-semibold uppercase tracking-[.16em] hover:text-gold">Back to the site</a>
        </div>
      </header>
      <main className="max-w-[1360px] mx-auto px-4 sm:px-8 pt-10 sm:pt-16 pb-16 flex flex-col gap-14">
        <section>
          <h1 className="titlecard text-[clamp(40px,6vw,84px)]">{title}</h1>
          {dated && <p className="aside mt-3">Last updated {UPDATED}</p>}
        </section>
        <article className="legal max-w-[68ch] flex flex-col gap-4 text-[16px] leading-[1.7]">{children}</article>
        <SiteFooter />
      </main>
    </div>
  );
}

export function Contact() {
  return CONTACT_EMAIL
    ? <a href={`mailto:${CONTACT_EMAIL}`} className="text-gold underline">{CONTACT_EMAIL}</a>
    : <a href="/contact" className="text-gold underline">our contact page</a>;
}
