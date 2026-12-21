import type { Metadata } from 'next';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource-variable/schibsted-grotesk/wght.css';
import '@fontsource-variable/schibsted-grotesk/wght-italic.css';
import '@fontsource/barlow-condensed/latin-500.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/permanent-marker/latin-400.css';
import './globals.css';

const DESCRIPTION = 'A fantasy league for moviegoers. Draft the year’s big releases, bid on a new film every week, and outrank your friends on box office and reviews all season.';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || 'https://studio-head.onrender.com'),
  title: 'Studio Head',
  description: DESCRIPTION,
  openGraph: { type: 'website', siteName: 'Studio Head', title: 'Studio Head', description: DESCRIPTION, url: '/' },
  twitter: { card: 'summary_large_image', title: 'Studio Head', description: DESCRIPTION },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta name="theme-color" content="#0b0c0a" /></head>
      <body>{children}</body>
    </html>
  );
}
