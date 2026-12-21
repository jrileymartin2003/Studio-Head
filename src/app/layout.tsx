import type { Metadata } from 'next';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-500-italic.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import '@fontsource/permanent-marker/latin-400.css';
import './globals.css';

export const metadata: Metadata = { title: 'Studio Head', description: 'Draft upcoming movies and compete in a soccer-style season.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta name="theme-color" content="#0b0c0a" /></head>
      <body>{children}</body>
    </html>
  );
}
