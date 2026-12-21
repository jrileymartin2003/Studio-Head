import type { Metadata } from 'next';
import { CONTACT_EMAIL, LegalPage } from '../../ui/LegalPage';

export const metadata: Metadata = { title: 'Contact & takedown · Studio Head', description: 'Questions, reports, data requests and copyright notices.' };

export default function ContactPage() {
  const mail = (subject: string) => `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}`;
  return (
    <LegalPage title="Contact &amp; takedown">
      {CONTACT_EMAIL
        ? <p>Write to <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>. Use the subject lines below so your message reaches the right place.</p>
        : <p>Our contact address is being set up. Until then, open the question button in the corner of any page.</p>}

      <h2>Questions and bugs</h2>
      <p>{CONTACT_EMAIL ? <a href={mail('Studio Head question')}>Ask a question</a> : 'Ask a question'} about leagues, scoring or the games.</p>

      <h2>Report a username, studio name or photo</h2>
      <p>Tell us the league, the name and what is wrong with it. {CONTACT_EMAIL && <a href={mail('Report content')}>Report content</a>}</p>

      <h2>Your data</h2>
      <p>To get a copy of your data or delete your account and leagues, write from the email you signed in with. {CONTACT_EMAIL && <a href={mail('Data request')}>Data request</a>}</p>

      <h2>Remove a name</h2>
      <p>If you are a person named in the games and would like your name removed, tell us and we will take it out. {CONTACT_EMAIL && <a href={mail('Name removal request')}>Name removal request</a>}</p>

      <h2>Copyright and trademark notices</h2>
      <p>If you believe something on Studio Head infringes your copyright or trademark, send a notice with: your contact details; the work you own; where it appears on the site (a link or page name); a statement that you believe in good faith the use is not authorised; a statement that the information is accurate and that you are the owner or authorised to act for the owner; and your physical or electronic signature. We will remove or disable the material promptly and let the person who added it know. {CONTACT_EMAIL && <a href={mail('Copyright notice')}>Send a notice</a>}</p>
    </LegalPage>
  );
}
