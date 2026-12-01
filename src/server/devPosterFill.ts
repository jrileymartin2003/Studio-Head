// The demo pool's posters normally come from devPosters.json (made by `npm run posters`). When that file is empty,
// as on a fresh deploy, look the missing ones up on TMDB at startup instead. Failures just leave a title without art.
export async function fillPosters(
  films: Array<{ t: string; d: string }>, posters: Record<string, string>,
  lookup: (title: string, year: string) => Promise<string | null>, opts: { concurrency?: number; deadlineMs?: number } = {},
): Promise<number> {
  const todo = films.filter((f) => !posters[f.t]);
  let next = 0, found = 0;
  const deadline = Date.now() + (opts.deadlineMs ?? 20_000);
  const worker = async () => {
    while (next < todo.length && Date.now() < deadline) {
      const f = todo[next++];
      try {
        const p = (await lookup(f.t, f.d.slice(0, 4))) ?? (await lookup(f.t, ''));
        if (p) { posters[f.t] = p; found++; }
      } catch { /* leave it without art */ }
    }
  };
  await Promise.race([Promise.all(Array.from({ length: opts.concurrency ?? 8 }, worker)), new Promise((r) => setTimeout(r, opts.deadlineMs ?? 20_000))]);
  return found;
}
