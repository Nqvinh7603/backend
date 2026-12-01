---
title: "How do you change a schema with zero-downtime deploys, where do migrations run, and how do you roll back?"
level: senior
access: pro
order: 650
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
---

## Short answer

Use **expand/contract** across several releases so the schema is always **compatible with both old and new code**, because during a rolling deploy both run against one DB. Migrations run **once, before new code takes traffic**; a bad one is fixed by **rolling forward** with a new migration.

```mermaid
flowchart TD
  E["Expand: add new column<br/>write both"] --> B["Backfill in batches"]
  B --> R["Switch reads to new"]
  R --> S["Stop writing old column"]
  S --> C["Contract: drop old column"]
```

**3 points to say:**

1. **Expand → backfill → switch reads → stop old writes → contract**, each step **one release** you can roll back.
2. Migrations run in a **separate Job/pipeline step**, exactly once, before traffic; online means `CREATE INDEX CONCURRENTLY`, `lock_timeout`.
3. Rolling back the deploy **does not roll back the DB**: redeploy the old image, and fix a bad migration with a **new migration**.

## 1. Renaming column `name` → `full_name`?

1. **Expand**: add `full_name` (nullable); code **writes both**, still reads `name`.
2. **Backfill in batches** (e.g. 5,000 rows at a time) to avoid long table locks and replication lag.
3. Code **reads `full_name`**, still writes both.
4. **Stop writing** `name`.
5. **Contract**: drop `name` in a later release, once no version uses it.

Each step is **its own release** and can be rolled back.

## 2. Where do migrations run?

| Approach | Pros | Cons |
|---|---|---|
| Flyway at app startup | Simple | N replicas compete (Flyway locks the history table but startup slows); long migrations fail the startup probe |
| Init container | Runs before the app | Still runs per pod |
| Separate Job/pipeline step | Exactly once, observable | Needs ordering coordination |

## 3. What makes an online migration safe?

- PostgreSQL: **`CREATE INDEX CONCURRENTLY`**; adding a column with a default doesn't rewrite the table (since PG 11); set **`lock_timeout`** so waiting for a lock doesn't block everything.
- MySQL 8: `ALGORITHM=INSTANT/INPLACE`, or **gh-ost/pt-osc** for big tables.

## 4. How do you roll back?

- Flyway Community has **no undo**; undoing already-written data is almost always riskier than **a forward fix**.
- Logic bugs: **switch off the feature flag first**, roll back code after.

## Follow-up questions

- **Changing a column type or splitting a table?** Same pattern: new structure alongside, dual writes, backfill, switch reads, clean up.
- **Can you edit a migration that already ran?** No (Flyway's checksum will fail); always add a new file.
- **Trap:** "Rolling back the deploy rolls back the DB." Data written under the new schema doesn't revert itself.

::::deep[Measure lock time before production]
Have CI run migrations against **a production-sized data copy** (an anonymised snapshot) and measure duration and the locks taken. An `ALTER TABLE` taking 50 ms on a 1,000-row test table can lock for 10 minutes on a 200-million-row table. Linters like squawk catch dangerous patterns upfront (adding `NOT NULL` without a default, non-concurrent indexes).
::::
