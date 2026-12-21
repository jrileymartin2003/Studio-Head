import { LegalPage } from '../ui/LegalPage';

export default function NotFound() {
  return (
    <LegalPage title="This reel is missing" dated={false}>
      <p>The page you asked for isn’t in the can. It may have been cut, or the link may be wrong.</p>
      <p className="flex flex-wrap gap-x-6 gap-y-2 font-cond text-[16px] font-semibold uppercase tracking-[.14em]">
        <a href="/">Home</a><a href="/#hub">The league</a><a href="/#diary">Cinema club</a><a href="/#matinee">Daily Matinee</a>
      </p>
    </LegalPage>
  );
}
