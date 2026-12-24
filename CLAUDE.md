# Studio Head

Fantasy movie league web app. This file is a map: facts live in one place each, and notes point to them instead of copying them.

## Read only when the task needs it
| Task | Read |
|---|---|
| Any visible wording | `docs/voice.md` |
| What the product is, who it is for, what it promises | `docs/product.md` |
| Any visual change | `DESIGN.md` |
| Running, commands, code layout, API, data sources | `README.md` |
| Going live, accounts, environment settings | `GO-LIVE.md`, `DEPLOY.md`, `.env.example` |
| Game rules as players see them | `src/ui/Rules.tsx`, `src/ui/Faq.tsx` |
| Game rules as they run | `src/lib/` (pure logic), `src/server/actions.ts` |

`.impeccable/briefs/app.md` describes a retired design direction. `DESIGN.md` wins.

## How to work
- A task with a set way of doing it: follow the steps. A task with only an end result: agree what finished looks like, then choose the route.
- Three or more steps: write a short plan first, then build one piece at a time.
- To turn a rough idea into a full brief, use the `goal-prompt` skill.
- Before saying a change is done or ready to deploy, use the `preship-check` skill.
- When a correction will apply again, write it into the one file or skill that owns it.
