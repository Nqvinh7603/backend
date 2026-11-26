---
title: "How do you change a schema with zero-downtime deploys, where do migrations run, and how do you roll back?"
level: senior
access: pro
order: 190
tags: [deployment, database, migration, flyway]
posts: [chien-luoc-deploy-rolling-blue-green-canary, ci-cd-pipeline-cho-backend, twelve-factor-app]
related: [blue-green-vs-canary-deployment, zero-downtime-rolling-update-graceful-shutdown]
---

## Short answer

Use expand/contract across several releases so the schema always works with both old and new code, since during a rolling update both run against the same DB. Migrations run once, before new code takes traffic, ideally as a dedicated Job/pipeline step rather than every replica migrating at startup. Rollback means redeploying the old image; the DB stays as is because it is backward compatible, and a bad migration is fixed with a new migration (roll forward).

## Deep dive

### Renaming column `name` → `full_name`

1. **Expand:** add `full_name` (nullable). Code writes both columns, still reads `name`.
2. **Backfill** in batches (say 5,000 rows at a time) to avoid long locks and replication lag.
3. Code reads `full_name`, still writes both.
4. Stop writing `name`.
5. **Contract:** drop `name` in a later release, once no running version uses it.

Each step is its own release that can be rolled back.

### Where to run migrations

| Option | Pros | Cons |
|---|---|---|
| Flyway at app startup | Simple | N replicas race (Flyway locks the history table but startup slows), long migrations fail the startup probe |
| Init container | Runs before the app | Still per pod |
| Dedicated Job/pipeline step | Runs exactly once, observable | Needs ordering |

Migrations must be online-safe: PostgreSQL `CREATE INDEX CONCURRENTLY`, adding a column with a default (PG 11+ does not rewrite the table), a `lock_timeout` so waiting for a lock does not stall everything; MySQL 8 `ALGORITHM=INSTANT/INPLACE`, or gh-ost/pt-osc for large tables.

### Rollback

Flyway Community has no undo, and undoing written data is almost always riskier than a forward fix. For logic bugs, switch off the feature flag first and roll back code afterwards.

## Tips & follow-ups

- Follow-up: "Changing a column type or splitting a table?" — same pattern: new structure in parallel, dual writes, backfill, switch reads, clean up.
- Strong signal: have CI test migrations against a production-sized data copy to measure lock times.
- Never edit a migration that already ran in production (Flyway's checksum will fail); always add a new file.
- **Common misconception:** rolling back the deploy also rolls back the DB; data written under the new schema does not revert itself.
