---
name: preship-check
description: Use before calling a change to Studio Head done, ready to merge or ready to deploy.
---

# Pre-ship check

1. `npm run typecheck`, then `npm test`, then `npm run build`. All must pass.
2. If anything visible changed: run `npm run dev` with no `SUPABASE_URL` (demo mode), and screenshot the changed screens with Playwright at 390px and 1440px wide. Check for sideways scrolling and tap targets under 44px. Stop the server you started.
3. Compare visible changes with `DESIGN.md` and `docs/voice.md`.
4. New migration or environment variable: add it to `GO-LIVE.md` and, for variables, `.env.example` and `render.yaml`.
5. Changed behavior: update the one file that describes it (see the table in `CLAUDE.md`).
6. Report what ran, what failed and what was skipped.
