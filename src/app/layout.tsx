import type { Metadata } from 'next';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './globals.css';

export const metadata: Metadata = { title: 'Studio Head', description: 'Draft upcoming movies and compete in a soccer-style season.' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head><meta name="theme-color" content="#f4f4f1" /></head>
      <body>{children}</body>
    </html>
  );
}
