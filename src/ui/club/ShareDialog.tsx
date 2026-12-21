'use client';
import { useEffect, useRef, useState } from 'react';
import type { ClubMovie } from '../../lib/club';
import type { YearStats } from '../../lib/clubExtras';
import type { SharedProfile } from '../../lib/profile';
import { imageUrl } from '../../lib/tmdb';
import { Btn } from '../Atoms';

export type ShareCard = { kind: 'top10'; items: ClubMovie[] } | { kind: 'year'; stats: YearStats } | { kind: 'profile'; share: SharedProfile; photo: string | null };
const W = 1080, H = 1350;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DISPLAY = '"Bricolage Grotesque Variable", system-ui, sans-serif', UI = '"Geist Variable", system-ui, sans-serif', MONO = '"Geist Mono Variable", ui-monospace, monospace';

function loadPoster(path: string | null): Promise<HTMLImageElement | null> {
  const url = imageUrl(path, 'w185');
  if (!url) return Promise.resolve(null);
  return new Promise((res) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const t = setTimeout(() => res(null), 4000);
    img.onload = () => { clearTimeout(t); res(img); };
    img.onerror = () => { clearTimeout(t); res(null); };
    img.src = url;
  });
}
const fit = (c: CanvasRenderingContext2D, text: string, max: number) => { if (c.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
function hue(t: string) { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) % 360; return h; }

function frame(c: CanvasRenderingContext2D, heading: string, sub: string) {
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#f4f4f1'); g.addColorStop(1, '#f4f4f1');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  { const fl = c.createLinearGradient(0, 0, W, 0); fl.addColorStop(0, '#8a2c22'); fl.addColorStop(1, '#8a2c22'); c.fillStyle = fl; c.fillRect(0, 0, W, 8); }
  c.fillStyle = '#8a2c22'; c.font = `600 22px ${UI}`; c.textBaseline = 'alphabetic';
  c.fillText('STUDIO HEAD  ·  CINEMA CLUB', 64, 84);
  c.fillStyle = '#0e0e0d'; c.font = `800 76px ${DISPLAY}`; c.fillText(heading, 64, 170);
  c.fillStyle = '#5f5e58'; c.font = `400 28px ${UI}`; c.fillText(sub, 64, 212);
}

async function draw(canvas: HTMLCanvasElement, card: ShareCard) {
  try { await Promise.all([document.fonts.load(`800 40px "Bricolage Grotesque Variable"`), document.fonts.load(`500 20px "Geist Variable"`), document.fonts.load(`500 20px "Geist Mono Variable"`)]); } catch { /* fallback fonts */ }
  const c = canvas.getContext('2d')!;
  if (card.kind === 'profile') {
    const s = card.share;
    const pic = await new Promise<HTMLImageElement | null>((res) => { if (!card.photo) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = card.photo; });
    frame(c, 'Film profile', 'My taste, on one card');
    const cx = W - 64 - 90, cy = 150, r = 80;
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.closePath(); c.clip();
    if (pic) c.drawImage(pic, cx - r, cy - r, r * 2, r * 2);
    else { const h = hue(s.n); const g = c.createLinearGradient(cx - r, cy - r, cx + r, cy + r); g.addColorStop(0, `hsl(${h} 40% 30%)`); g.addColorStop(1, `hsl(${(h + 40) % 360} 44% 14%)`); c.fillStyle = g; c.fillRect(cx - r, cy - r, r * 2, r * 2); c.fillStyle = '#0e0e0d'; c.font = `800 64px ${DISPLAY}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((s.n.trim()[0] ?? '?').toUpperCase(), cx, cy + 4); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
    c.restore(); c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.strokeStyle = '#d4d3cc'; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#0e0e0d'; c.font = `800 64px ${DISPLAY}`; c.fillText(fit(c, s.n, 700), 64, 320);
    c.fillStyle = '#8a2c22'; c.font = `500 32px ${MONO}`; c.fillText('@' + s.u, 64, 366);
    c.fillStyle = '#5f5e58'; c.font = `400 28px ${UI}`;
    const words = s.b.split(/\s+/).filter(Boolean); let line = '', ly = 424, lines = 0;
    for (const w of words) { const t = line ? line + ' ' + w : w; if (c.measureText(t).width > W - 128 && line) { c.fillText(line, 64, ly); ly += 40; lines++; line = w; if (lines >= 3) break; } else line = t; }
    if (line && lines < 3) c.fillText(line, 64, ly);
    const stat = (x: number, v: string, l: string) => { c.fillStyle = '#8a2c22'; c.font = `500 64px ${MONO}`; c.fillText(fit(c, v, 300), x, 640); c.fillStyle = '#5f5e58'; c.font = `600 20px ${UI}`; c.fillText(l.toUpperCase(), x, 676); };
    stat(64, String(s.films), 'Films logged'); stat(400, s.avg === null ? '–' : s.avg.toFixed(1) + '★', 'Average rating'); stat(736, s.genres[0] ?? '–', 'Top genre');
    c.fillStyle = '#0e0e0d'; c.font = `800 34px ${DISPLAY}`; c.fillText('Top 10', 64, 756);
    s.top.slice(0, 10).forEach((m, i) => { const y = 780 + i * 52; c.fillStyle = i < 3 ? '#8a2c22' : '#5f5e58'; c.font = `800 30px ${DISPLAY}`; c.textAlign = 'right'; c.fillText(String(i + 1), 108, y + 32); c.textAlign = 'left'; c.fillStyle = '#0e0e0d'; c.font = `800 30px ${DISPLAY}`; c.fillText(fit(c, m.t, 760), 130, y + 32); c.fillStyle = '#5f5e58'; c.font = `500 22px ${MONO}`; c.textAlign = 'right'; c.fillText(m.y, W - 64, y + 30); c.textAlign = 'left'; });
  } else if (card.kind === 'top10') {
    const posters = await Promise.all(card.items.map((m) => loadPoster(m.posterPath)));
    frame(c, 'My Top 10', 'A living list, always changing');
    const top = 250, rowH = 104;
    card.items.forEach((m, i) => {
      const y = top + i * rowH;
      c.fillStyle = i < 3 ? '#8a2c22' : '#5f5e58'; c.font = `800 ${i < 3 ? 60 : 48}px ${DISPLAY}`; c.textAlign = 'center'; c.fillText(String(i + 1), 100, y + 66); c.textAlign = 'left';
      const px = 160, pw = 60, ph = 90;
      const p = posters[i];
      if (p) c.drawImage(p, px, y, pw, ph);
      else { const h = hue(m.title); const g = c.createLinearGradient(0, y, 0, y + ph); g.addColorStop(0, `hsl(${h} 38% 26%)`); g.addColorStop(1, `hsl(${(h + 40) % 360} 42% 11%)`); c.fillStyle = g; c.fillRect(px, y, pw, ph); }
      c.fillStyle = '#0e0e0d'; c.font = `800 38px ${DISPLAY}`; c.fillText(fit(c, m.title, 760), 250, y + 42);
      c.fillStyle = '#5f5e58'; c.font = `400 24px ${UI}`; c.fillText(fit(c, [m.year, m.director].filter(Boolean).join('  ·  '), 760), 250, y + 78);
    });
  } else {
    const s = card.stats;
    frame(c, `${s.year} in film`, 'My year at the movies');
    const stat = (x: number, v: string, l: string) => { c.fillStyle = '#8a2c22'; c.font = `500 84px ${MONO}`; c.fillText(v, x, 340); c.fillStyle = '#5f5e58'; c.font = `600 22px ${UI}`; c.fillText(l.toUpperCase(), x, 380); };
    stat(64, String(s.count), 'Films watched'); stat(420, s.rated ? s.avg.toFixed(1) + '★' : '–', 'Average rating'); stat(780, String(s.rewatches), 'Rewatches');
    c.fillStyle = '#0e0e0d'; c.font = `800 34px ${DISPLAY}`; c.fillText('Films per month', 64, 470);
    const max = Math.max(1, ...s.perMonth);
    s.perMonth.forEach((n, i) => { const bw = 62, gap = 20, x = 64 + i * (bw + gap), h = (n / max) * 170; c.fillStyle = '#d4d3cc'; c.fillRect(x, 700 - 170, bw, 170); c.fillStyle = i === s.busiestMonth ? '#8a2c22' : '#0e0e0d'; c.fillRect(x, 700 - h, bw, h); c.fillStyle = '#5f5e58'; c.font = `500 20px ${UI}`; c.textAlign = 'center'; c.fillText(MONTHS[i], x + bw / 2, 730); c.textAlign = 'left'; });
    c.fillStyle = '#0e0e0d'; c.font = `800 34px ${DISPLAY}`; c.fillText('Top genres', 64, 820);
    const gmax = Math.max(1, ...s.genres.map((g) => g.count));
    s.genres.slice(0, 4).forEach((g, i) => { const y = 850 + i * 48; c.fillStyle = '#0e0e0d'; c.font = `500 26px ${UI}`; c.fillText(g.name, 64, y + 32); c.fillStyle = '#d4d3cc'; c.fillRect(250, y + 8, 500, 28); c.fillStyle = '#8a2c22'; c.fillRect(250, y + 8, 500 * (g.count / gmax), 28); c.fillStyle = '#5f5e58'; c.font = `500 24px ${MONO}`; c.fillText(String(g.count), 770, y + 32); });
    c.fillStyle = '#0e0e0d'; c.font = `800 34px ${DISPLAY}`; c.fillText('Highest rated', 64, 1092);
    s.best.forEach((m, i) => { const y = 1118 + i * 54; c.fillStyle = '#8a2c22'; c.font = `500 28px ${MONO}`; c.fillText(m.rating + '★', 64, y + 30); c.fillStyle = '#0e0e0d'; c.font = `800 32px ${DISPLAY}`; c.fillText(fit(c, m.title, 800), 190, y + 30); });
  }
  c.fillStyle = '#5f5e58'; c.font = `400 20px ${UI}`; c.fillText('Film data: TMDB', 64, H - 32);
}

export function ShareDialog({ card, onClose }: { card: ShareCard; onClose: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [ready, setReady] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { if (ref.current) draw(ref.current, card).then(() => setReady(true)).catch(() => setErr('Could not draw the image.')); }, [card]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const save = () => {
    ref.current?.toBlob((b) => {
      if (!b) { setErr('Could not save the image.'); return; }
      const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = card.kind === 'top10' ? 'my-top-10.png' : card.kind === 'profile' ? `${card.share.u}-studio-head.png` : `${card.stats.year}-in-film.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  };
  return (
    <div className="fixed inset-0 z-50 bg-ink/50 flex items-end sm:items-center justify-center sm:p-4" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Share image" onClick={(e) => e.stopPropagation()} className="card w-full sm:max-w-md max-h-[94vh] overflow-y-auto p-4 rounded-b-none sm:rounded-b-lg animate-rise">
        <canvas ref={ref} width={W} height={H} className="w-full h-auto rounded-md border border-line" aria-label="Preview of your share image" />
        {err && <p role="alert" className="text-sm text-bad mt-2">{err}</p>}
        <div className="mt-3 flex gap-2"><Btn kind="gold" disabled={!ready} onClick={save}>Download image</Btn><Btn onClick={onClose}>Close</Btn></div>
      </div>
    </div>
  );
}
