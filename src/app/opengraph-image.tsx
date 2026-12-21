import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ImageResponse } from 'next/og';

export const alt = 'Studio Head: a fantasy league for people who stay through the credits';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const font = (pkg: string, file: string) => readFile(join(process.cwd(), 'node_modules/@fontsource', pkg, 'files', file));

/** The share card: the home cover's title frame, as a still. */
export default async function Image() {
  const [display, mono] = await Promise.all([
    font('cormorant-garamond', 'cormorant-garamond-latin-600-normal.woff'),
    font('ibm-plex-mono', 'ibm-plex-mono-latin-500-normal.woff'),
  ]);
  const sprockets = (top: boolean) => (
    <div style={{ position: 'absolute', left: 0, right: 0, [top ? 'top' : 'bottom']: 0, height: 44, background: '#050505', display: 'flex', alignItems: 'center', gap: 26, paddingLeft: 18 }}>
      {Array.from({ length: 28 }, (_, i) => <div key={i} style={{ width: 18, height: 14, background: '#26271f' }} />)}
    </div>
  );
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', position: 'relative', color: '#e6e1d1',
        backgroundColor: '#10110e', backgroundImage: 'radial-gradient(circle at 74% 28%, rgba(211,155,82,.32), transparent 42%), radial-gradient(circle at 18% 100%, rgba(60,118,108,.45), transparent 50%), radial-gradient(circle at 96% 96%, rgba(138,44,34,.3), transparent 30%)' }}>
        {sprockets(true)}
        <div style={{ fontFamily: 'Plex', fontSize: 22, letterSpacing: 7, color: '#a39e8c', textTransform: 'uppercase' }}>A fantasy league for people who stay through the credits</div>
        <div style={{ display: 'flex', fontFamily: 'Cormorant', fontSize: 132, letterSpacing: 12, marginTop: 18, lineHeight: 1 }}>
          <span>STUDIO</span><span style={{ color: '#d39b52', marginLeft: 36 }}>HEAD</span>
        </div>
        <div style={{ fontFamily: 'Plex', fontSize: 24, color: '#cdc5a6', marginTop: 34 }}>Draft the films. Bid every week. Win the season.</div>
        {sprockets(false)}
      </div>
    ),
    { ...size, fonts: [{ name: 'Cormorant', data: display, weight: 600 }, { name: 'Plex', data: mono, weight: 500 }] },
  );
}
