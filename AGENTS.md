# SteelReed: rules for every coding agent (Cursor, Codex, Claude…)

Read and follow `CLAUDE.md` at the repo root: every rule there came from a real bug and applies to you too.

Working next to another agent on this repo:

- Never work on `main`. One branch per task, named `cursor/<short-topic>` (Claude uses other prefixes). Start it with `git fetch && git checkout -b cursor/<topic> origin/main`.
- Before committing, run `git diff --stat origin/main` and check it lists only the files you meant to change.
- Open a PR; merge only when the required check `ci-ok` is green. Never push to `main`, never force-push someone else's branch.
- Flyway: take the next migration number after `origin/main` AND every open PR (`gh pr list`), because another agent may be adding one at the same time.
- Stay out of production: no SSH to servers, no prod database, no `.env` files, no sending email, no posting to Threads/Discord. Those are handled outside this repo.
