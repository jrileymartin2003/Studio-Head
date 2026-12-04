// Pulls the most-voted movies from TMDB (cast, director, studio, gross, genre) into src/lib/games/filmData.json.
// Run once on your computer:  npm run films          (needs TMDB_READ_TOKEN in .env.local, or in the environment)
// More or fewer films:        npm run films -- 10000      (up to 12000; add --force to replace a saved list, --minutes 20 to cap the run)
// The Render build runs this too but skips it once a list of 500+ films is saved in the repo.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildFilmData } from '../src/server/filmData';

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const args = process.argv.slice(2);
const force = args.includes('--force');
const num = (flag: string, def: number) => { const i = args.indexOf(flag); return i >= 0 ? Number(args[i + 1]) || def : def; };
const want = Math.min(12000, Math.max(100, Number(args.find((a) => /^\d+$/.test(a))) || 1000));
const FILE = 'src/lib/games/filmData.json';

const existing = existsSync(FILE) ? (JSON.parse(readFileSync(FILE, 'utf8')) as unknown[]).length : 0;
if (existing >= 500 && !force) { console.log(`${existing} films are already saved, so nothing to do. Use --force to download again.`); process.exit(0); }
const token = process.env.TMDB_READ_TOKEN;
if (!token) { console.error('No TMDB_READ_TOKEN found, so the built-in list of films stays as it is.'); process.exit(0); }
const started = Date.now();
const films = await buildFilmData(token, { want, maxMinutes: num('--minutes', 30), log: (s) => console.log(s) });
if (films.length < 150) { console.error(`Only ${films.length} films came back, so the file was left alone.`); process.exit(0); }
// Compact rows to keep the file (and the page) small: [title, year, cast, studio, gross, director, genre]
writeFileSync(FILE, JSON.stringify(films.map((f) => [f.title, f.year, f.cast, f.studio, f.gross, f.director, f.genre, ...(f.genres || f.directors ? [f.genres ?? [], f.directors ?? []] : [])])) + '\n');
console.log(`Saved ${films.length} films in ${Math.round((Date.now() - started) / 1000)}s. Restart the app to use them.`);
