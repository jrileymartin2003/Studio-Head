// Looks up a real poster for every film in the demo pool on TMDB and saves the result to src/server/devPosters.json.
// Run once on your computer:  npm run posters   (needs TMDB_READ_TOKEN in .env.local)
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { DEV_FILMS } from '../src/server/devFilms';

function loadEnvLocal() {
  if (!existsSync('.env.local')) return;
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}

async function search(token: string, title: string, year?: string): Promise<string | null> {
  const url = new URL('https://api.themoviedb.org/3/search/movie');
  url.searchParams.set('query', title);
  url.searchParams.set('include_adult', 'false');
  if (year) url.searchParams.set('primary_release_year', year);
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, accept: 'application/json' } });
  if (!res.ok) throw new Error(`TMDB ${res.status}: ${await res.text()}`);
  const data = (await res.json()) as { results: { title: string; poster_path: string | null }[] };
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
  const hit = data.results.find((r) => r.poster_path && norm(r.title) === norm(title)) ?? data.results.find((r) => r.poster_path);
  return hit?.poster_path ?? null;
}

async function main() {
  loadEnvLocal();
  const token = process.env.TMDB_READ_TOKEN;
  if (!token) {
    console.error('No TMDB_READ_TOKEN found. Create a file named .env.local in this folder containing:\nTMDB_READ_TOKEN=your_read_access_token_here');
    process.exit(1);
  }
  const out: Record<string, string> = {};
  let found = 0;
  for (const f of DEV_FILMS) {
    try {
      const p = (await search(token, f.t, f.d.slice(0, 4))) ?? (await search(token, f.t));
      if (p) { out[f.t] = p; found++; console.log('ok     ', f.t); } else console.log('no art ', f.t);
    } catch (e) {
      console.error('error  ', f.t, (e as Error).message);
      if (/401|403/.test((e as Error).message)) { console.error('The token was rejected. Check that you copied the "API Read Access Token" (the long one).'); process.exit(1); }
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  writeFileSync('src/server/devPosters.json', JSON.stringify(out, null, 2) + '\n');
  console.log(`\nSaved ${found} of ${DEV_FILMS.length} posters. Restart the app (Ctrl+C, then npm run dev) to see them.`);
}
main();
