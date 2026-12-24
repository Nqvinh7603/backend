---
title: "How do you change a schema with zero-downtime deploys, where do migrations run, and how do you roll back?"
level: senior
access: max
order: 1020
subtopic: delivery
tags: [deployment, database, migration, flyway]
posts: [chien-luoc-deploy-rolling-blue-green-canary, ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [blue-green-vs-canary-deployment, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "You need to rename column `name` to `full_name` during a rolling deploy (old and new code run together). What is safe?"
  options:
    - "One `RENAME COLUMN` migration shipped together with the new code"
    - "Each pod runs the migration on startup; whichever pod comes up first renames"
    - "Expand/contract: add the new column, write both, backfill, drop the old later"
    - "Just rename it; if it breaks, rolling back the deploy reverts the DB too"
  answer: 2
  why: "During a rolling deploy old code still reads `name`, so the schema must work for both versions; expand/contract splits the change over several releases. A one-shot rename breaks old code at once, and rolling back a deploy does not roll back the DB."
  wrong:
    - "During the rollout old pods still query `name`; they fail the moment the rename lands."
    - "Whoever runs it, it is still a one-shot rename that breaks old pods, plus several pods racing to migrate."
    - "Rolling back the deploy only swaps the code. The column keeps its new name, so the old code comes back broken."
---

## Short answer

Use **expand/contract** across releases so the schema **fits both old and new code**, since both run during a rolling deploy. Migrations run **once, before new code takes traffic**; fix mistakes with a **new migration**.

```mermaid
flowchart TD
  E["Expand: add new column<br/>write both"] --> B["Backfill in batches"]
  B --> R["Switch reads to new"]
  R --> S["Stop writing old column"]
  S --> C["Contract: drop old column"]
```



**3 points to say:**

1. Add new, copy, switch, drop old.
2. Each step is its own release.
3. Rolling back code doesn't roll back the DB.

## 1. How do you rename `name` → `full_name`?

Like moving house while still getting mail: register the new address, receive at both for a while, then give up the old house.

1. **Expand**: add `full_name`; code **writes both**, still reads `name`.
2. **Copy data in batches** (a few thousand rows at a time) to avoid long table locks.
3. Code **reads `full_name`**, still writes both.
4. **Stop writing** `name`.
5. **Contract**: drop `name` in a later release.

## 2. Where do migrations run?

In **a separate Job or pipeline step**, exactly once. Running them at app startup makes pods queue on Flyway's lock, and a long migration pushes pods past their startup probe, so they are restarted mid-migration.

## 3. What do online migrations need?

- PostgreSQL: `CREATE INDEX CONCURRENTLY`, set `lock_timeout` so waiting for a lock doesn't block everything. `CONCURRENTLY` cannot run inside a transaction, so that migration must run outside one (with Flyway, also set `flyway.postgresql.transactional.lock=false`); if it is interrupted the index is left `INVALID`: drop it and create it again.
- MySQL: `ALGORITHM=INSTANT`, or gh-ost for big tables.

## Follow-up questions

- **Can you edit a migration that already ran?** No, Flyway's checksum check fails; always add a new file.
- **A logic bug after deploy?** Turn off the feature flag first, roll back code second.
- **Trap:** "Rolling back the deploy rolls back the DB." Data written under the new schema doesn't revert by itself.
