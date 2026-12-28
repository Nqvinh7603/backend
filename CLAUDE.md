# SteelReed: rules for agents

These rules come from real bugs that reached CI or prod. Follow every one. If a rule blocks you, say so in the PR instead of working around it.

## Before you push

- Run what CI runs for the parts you touched: `npx tsc --noEmit -p apps/web`, `npx eslint <changed paths>`, `npm run check:arch` (apps/web); targeted `./mvnw test -Dtest=...` plus `ModularityTest` for the API. A red PR is not "done".
- PRs merge only through the required check `ci-ok`. Enable `gh pr merge <N> --auto --merge`; if GitHub says the PR is already clean, merge it directly once CI is green. Never merge red.
- Every `pull_request` job runs on GitHub-hosted runners. Never add a self-hosted runner to a PR job (the repo is public; self-hosted runners hold the prod deploy key).
- Hosted minutes are limited while the repo is private (each job is billed as whole minutes). Add steps to an existing job rather than a new one, keep small jobs on `ubuntu-slim`, and don't push half-done work to an open PR. Main skips a test only when the same git tree already passed in a PR (`.github/scripts/tested-tree.mjs`); don't loosen that check.
- In deploy steps, never give a workflow `env:` variable the same name as a compose variable from `~/sob/.env` (e.g. `WEB_RELEASE`): an empty process env value overrides the env file and breaks `docker compose`.
- Self-hosted build runners share one Docker daemon: CI cleanup steps must prune by age (`--filter until=…`), never `docker rmi` by name, or one job deletes another job's just-built image before its push ("found but does not provide any platform").
- Changed a Mermaid block in `src/content`? Run `cd apps/web && node scripts/build-diagrams.mjs` and commit `public/diagrams` in the same PR. `web-check` fails when a diagram is missing; the prod build runner cannot install a browser (no sudo), so a missing diagram blocked every deploy from #409 to #411.
- Never commit `node_modules` (or a symlink to it), `.env*`, generated screenshots or scratch configs.

## Database migrations (Flyway, strictly in order)

- Pick the next version after the highest on `origin/main` AND every open PR (`gh pr list` + their diffs). Two PRs with the same number, or a lower number merged after a higher one, breaks the API deploy.
- If main moves past your number before you merge, rename your migration to the next free one and re-run the tests.
- `CREATE EXTENSION` and other privileged statements: check they work for the app's DB owner (as `pg_trgm`/`unaccent` did).

## UI (apps/web)

- Use the project's components in `apps/web/src/components/ui` (Button, Select, DropdownMenu, Dialog, Tabs, Input…). Never ship a native `<select>`, unstyled checkbox/radio, number spinner or date input on a member-facing page.
- Style: light page, white rounded cards, logo blue for actions, Inter, hairline borders, weights 400–700, sentence case (see "Hướng thị giác" in `apps/web/DESIGN.md`). No solid navy panels, no square corners on boxes, tags or buttons. No glows, gradient text, sparkles, emoji as icons, uppercase tracked labels or exclamation marks. Read the `unslop` skill (`.claude/skills/unslop`) before any visual work.
- Check every UI change at 390, 1243 (dpr 1.8), 1440 and 1920 wide, light and dark, and with reduced motion. No horizontal scroll; long text and code wrap inside their container (`min-w-0`, `wrap-anywhere`).
- No layout shift: anything that appears after `/api/me` or a fetch must have its space reserved or not push content (CLS < 0.05). No `Date.now()`/`Math.random()` in render (prerender breaks).
- Never wrap something above the fold in `<Suspense fallback={null}>`: React sends any boundary over 500 bytes at the end of a big page, so it appears after the first paint and pushes everything down (the site banner, CLS 0.087 on `/` and `/pro/` until 24/12). Await cached data (`"use cache"`) directly, or give the fallback the same height.
- Motion: one easing, 120/200/320 ms, transform/opacity only, paused when the tab is hidden, off under `prefers-reduced-motion`.
- Nothing on a page moves forever: loops, canvases and `infinite` animations end within about 35 seconds unless someone touches them (an endless canvas kept Safari at 60% of a core and the owner reported lag twice). `src/app/idle-motion.test.ts` lists the few allowed ones.
- One thing looks the same everywhere: a post, topic or notebook keeps its logo and tint from the card you click to the page it opens.
- Fixed/floating UI (Otto, bug button, toasts) must stay inside the viewport and off checkout, exams and admin.

## Content (src/content)

- Read [docs/writing-voice.md](docs/writing-voice.md) before writing anything a reader sees. It wins over the older templates (readers called the templated posts AI slop, 28/12/2026).
- Short and plain. Every question: key card, "3 ý phải nói", quiz if the topic has quizzes, follow-ups. vi and en with the same slug.
- Free questions are capped (see `access-counts.test.ts`); new ones are `pro` unless the owner says otherwise. Free posts get 2 new slots each week (owner, 14/12/2026): use them for posts meant to be shared on Threads / Facebook.
- Links inside content are absolute `https://steelreed.com/...` (the legacy Astro site's link checker fails on relative links to pages it doesn't build).
- Never invent personal stories in marketing copy or posts.

## Tests

- Tests must not depend on today's date, the hour they run (a reminder test failed every evening after 19:40), list order or live prices: find items by code/slug, not by index (a `plans[0]` assertion broke when a new plan was added).
- Stub the Claude client in tests; never call the real API in CI.
- Integration tests share one DB/Redis per JVM: scope data and keys to the test (unique ids/keywords), never assert on global counts or relative rankings across shared tables. Redis tests call `awaitRedis` (cached contexts reconnect when reused).

## Prod and secrets

- Never print secrets or whole env files. Move them server-to-server with pipes; check presence with `grep -c`, never `cat`.
- Never run CI or builds on the straffico servers. Don't touch `vinh-vps` without the owner's OK.
- Redis lives on vinh-steelreed and is reached through the `redis-tunnel` compose service (profile `redis`, `COMPOSE_PROFILES=redis` in prod `.env`). If duels or realtime break, check that container first.
- After a merge that changes something users see, open steelreed.com and check it on prod.

## Claude API features

- Grading uses Claude Opus 5.5; Otto chat uses Claude Haiku 5.5. Every call is logged with its cost and counted against the daily/monthly caps; refusals and errors don't use the member's quota.
- Paid content never reaches the model for a member who can't read it.
