// Pulls the most-voted movies from TMDB (cast, director, studio, gross, genre) into src/lib/games/filmData.json.
// Run once on your computer:  npm run films          (needs TMDB_READ_TOKEN in .env.local, or in the environment)
// More or fewer films:        npm run films -- 1500
// The Render build runs this too, so the hosted site picks up the bigger list on every deploy.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildFilmData } from '../src/server/filmData';

if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const token = process.env.TMDB_READ_TOKEN;
if (!token) { console.error('No TMDB_READ_TOKEN found, so the built-in list of films stays as it is.'); process.exit(0); }
const want = Math.min(2000, Math.max(100, Number(process.argv[2]) || 1000));
const started = Date.now();
const films = await buildFilmData(token, want, fetch, (s) => console.log(s));
if (films.length < 150) { console.error(`Only ${films.length} films came back, so the file was left alone.`); process.exit(0); }
writeFileSync('src/lib/games/filmData.json', JSON.stringify(films) + '\n');
console.log(`Saved ${films.length} films in ${Math.round((Date.now() - started) / 1000)}s. Restart the app to use them.`);
