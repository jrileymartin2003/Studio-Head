import type { Metadata } from 'next';
import { Contact, LegalPage } from '../../ui/LegalPage';

export const metadata: Metadata = { title: 'Privacy · Studio Head', description: 'What Studio Head stores, where, and how to delete it.' };

export default function Privacy() {
  return (
    <LegalPage title="Privacy">
      <p>Studio Head collects as little as it can. We do not sell your data, show ads, or use tracking or advertising cookies.</p>

      <h2>What is stored on our server</h2>
      <p>If you sign in, our sign-in provider (Supabase) stores your email address, and, if you use Google sign-in, the basic profile Google shares (name and email). Your leagues are stored there too: studio names, usernames, draft picks, bids, cuts, scores and awards. Other studios in your league can see your studio name, username, picks, bids and scores.</p>

      <h2>What stays in your browser</h2>
      <p>Your profile and photo, diary, watchlist, Top 10, streaming services, game results and last league are saved in this browser’s local storage, not on our server. Clearing your browser data removes them. When you share a profile link, the profile itself, including your photo, is packed into the link, so anyone with the link can see it.</p>

      <h2>Cookies and storage</h2>
      <p>We use only what the site needs to work: a sign-in session and the local storage described above. Nothing is used for advertising or analytics.</p>

      <h2>Other services</h2>
      <p>Film details, posters and where-to-watch data are loaded from TMDB (and JustWatch through TMDB). Your browser contacts them directly to fetch images, which shares your IP address with them under their own privacy policies.</p>

      <h2>Children</h2>
      <p>Studio Head is not meant for children under 13, and we do not knowingly collect their information. If you believe a child under 13 has an account, contact us and we will delete it.</p>

      <h2>Keeping and deleting your data</h2>
      <p>League data is kept while your account exists. To get a copy of your data or have your account and leagues deleted, contact us at <Contact /> from the email you signed in with. Depending on where you live (for example California or Texas), you may have rights to access, correct or delete your information; we honor those requests for everyone.</p>

      <h2>Changes</h2>
      <p>If this policy changes, the date at the top will change with it.</p>
    </LegalPage>
  );
}
