import type { Metadata } from 'next';
import { Contact, LegalPage } from '../../ui/LegalPage';

export const metadata: Metadata = { title: 'Terms of Use · Studio Head', description: 'The rules for using Studio Head.' };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <p>These terms cover your use of Studio Head (the site, its fantasy leagues, the Cinema club and the Daily Matinee games). By creating an account or playing, you agree to them. If you do not agree, please do not use the site.</p>

      <h2>1. Who can play</h2>
      <p>You must be at least 13 years old. If you are under 18, you confirm that a parent or guardian has agreed to these terms for you.</p>

      <h2>2. Free to play, no real money</h2>
      <p>Studio Head is free. There are no entry fees and no prizes of real value. Every budget, bid and fee shown in dollars or $M is play money inside the game: it cannot be bought, sold, transferred or exchanged for anything of value. Studio Head is a game of entertainment and is not gambling or a paid fantasy contest. If paid features or prizes are ever offered, they will come with separate terms.</p>

      <h2>3. Your account and your league</h2>
      <p>Keep your sign-in details to yourself; you are responsible for what happens under your account. The Head of Production who creates a league sets its rules and can remove studios from it. Leagues are for fun among friends, and results have no meaning outside the game.</p>

      <h2>4. Usernames, studio names, photos and other things you add</h2>
      <p>You keep ownership of what you add, and you give us permission to show it in the site so the game works. Please do not use a name or photo that impersonates someone else, is hateful, harassing, sexual or illegal, or that you do not have the right to use. We may change or remove names and content that break these rules, and suspend accounts that keep doing so. To report something, see the <a href="/contact">contact page</a>.</p>

      <h2>5. Films, people and data</h2>
      <p>Film titles, posters, studio names and trademarks belong to their owners. Studio Head is not affiliated with or endorsed by any studio, distributor or film. Real actors and directors appear by name only to identify their work; fees, chemistry and box-office projections in the games are made-up game numbers, not statements of fact about anyone. Release dates and figures come from public sources and can be wrong or change. See <a href="/credits">Credits &amp; data</a>.</p>

      <h2>6. Acceptable use</h2>
      <p>Do not try to break, overload or scrape the site, get into other people’s accounts or leagues, or use bots to play for you (the practice league’s own bots excepted).</p>

      <h2>7. The site is provided as is</h2>
      <p>We work to keep Studio Head running and accurate, but it is provided “as is” and “as available”, without warranties of any kind. To the fullest extent the law allows, Studio Head and the people who run it are not liable for any indirect or consequential loss, or for lost data, scores or leagues, arising from your use of the site.</p>

      <h2>8. Ending things</h2>
      <p>You can stop using Studio Head and ask us to delete your account at any time (see <a href="/privacy">Privacy</a>). We may suspend or close accounts that break these terms.</p>

      <h2>9. Changes and the law that applies</h2>
      <p>We may update these terms; the date at the top shows the latest version, and continuing to play means you accept it. These terms are governed by the laws of the State of Texas, USA.</p>

      <h2>10. Questions</h2>
      <p>Reach us at <Contact />.</p>
    </LegalPage>
  );
}
