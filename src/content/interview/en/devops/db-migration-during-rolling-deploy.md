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

Change the schema with expand/contract over several releases, so old and new code can both run on it. Migrations run once, before the new code; fix a mistake with a new migration.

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

## 1. Renaming a column with expand/contract

Old pods throw `column "name" does not exist` the moment `RENAME COLUMN` finishes, because they still `SELECT name`. To get to `full_name`, go step by step:

1. Expand: add a nullable `full_name` column, then deploy code that writes both columns and still reads `name`.
2. Once every pod writes both, copy the old data in batches of a few thousand rows so locks stay short.
3. Switch the code to read `full_name`, still writing both. Rolling back here loses no data.
4. Drop `NOT NULL` on `name`, then deploy code that stops writing it.
5. Contract: drop `name` in a later release.

## 2. Running migrations in their own Job

If the app runs Flyway at startup, the first pod holds the lock and the others wait. When a migration outlasts the startup probe, Kubernetes restarts the pod halfway through. Move it into a Job or a pipeline step, and start the rollout only when it is done.

## 3. `CREATE INDEX` and `ALTER TABLE` without long write locks

On PostgreSQL a plain `CREATE INDEX` blocks writes until it finishes, so use `CREATE INDEX CONCURRENTLY`. It can't run inside a transaction; with Flyway, also set `flyway.postgresql.transactional.lock=false`. If it is interrupted the index is left `INVALID`: drop it and create it again.

Give `ALTER TABLE` statements a `lock_timeout`. Without one, a statement waiting on a long transaction makes every later query queue too. On MySQL try `ALGORITHM=INSTANT` first, and use gh-ost for big tables where it isn't supported.

## Follow-up questions

- **Can you edit a migration that already ran?** No, Flyway's checksum check fails; always add a new file.
- **A logic bug after deploy?** Turn off the feature flag first, roll back code second.
- **Trap:** Rolling back the deploy only brings the old code back. A dropped column stays dropped, and old code that needs it fails.
