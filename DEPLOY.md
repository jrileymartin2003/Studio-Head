# Put Studio Head online (Render, free)

You get a link like https://studio-head.onrender.com that anyone can open.

1. **GitHub.** Create a new *private* repository (github.com/new). In this folder run:
   ```
   git init
   git add .
   git commit -m "Studio Head"
   git branch -M main
   git remote add origin https://github.com/<you>/studio-head.git
   git push -u origin main
   ```
   `.env.local` is in `.gitignore`, so your TMDB token is not uploaded.
2. **Render.** Sign up at render.com with GitHub. New > Blueprint > pick the repo. It reads `render.yaml`.
3. When it asks for `TMDB_READ_TOKEN`, paste your token (the value from `.env.local`). `ANTHROPIC_API_KEY` is optional.
4. Click Apply. The first build takes a few minutes. The link is shown on the service page.

## What to expect
- Free services sleep after ~15 minutes without visitors; the first visit afterwards takes about a minute to wake up.
- The Daily Matinee games, Cinema club, profiles and Top 10 run in each visitor's own browser, so every tester has their own diary, streaks and profile.
- The fantasy league demo is shared: it lives in the server's memory, so every visitor is in the same league as the same demo user, and it resets whenever the service restarts or sleeps. Fine for a look, not for real play. Real leagues, sign-in and custom studio names are built; switching them on takes accounts only you can create. Follow `GO-LIVE.md`.
- The demo controls (reset, simulate week, restart draft) are open to anyone with the link. Share it only with people you trust.
- Everyone's TMDB lookups use your token. TMDB's free tier is for non-commercial use.
- Custom domain: Render > Settings > Custom Domains.

## Vercel instead?
It works for the games, club and profiles, but the in-memory fantasy demo is unreliable on serverless, so Render is the better fit for now. Set `TMDB_READ_TOKEN` in Vercel's project settings if you try it.
