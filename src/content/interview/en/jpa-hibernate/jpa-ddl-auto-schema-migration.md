---
title: "Why avoid ddl-auto=update in production, and how should you manage the schema?"
level: junior
access: pro
order: 20
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis]
---

## Short answer

`ddl-auto=update` lets Hibernate diff entities against the schema and run `ALTER`s: it never drops or renames columns, never migrates data, keeps no history and can't be reviewed. In production use `validate` or `none`, and evolve the schema through versioned migrations (Flyway or Liquibase) that run in the pipeline and get reviewed like code.

## Deep dive

Problems with `update`:

- Renaming a field creates a new column; the old one stays and the data is effectively "lost".
- You don't know which DDL will hit a 100-million-row table; a locking `ALTER` can cause downtime.
- Several instances starting at once may run DDL concurrently.
- `create-drop` or `create` accidentally enabled in prod wipes your data.

With Flyway, `V3__add_order_status.sql` runs exactly once and is recorded in `flyway_schema_history`. Hibernate stays on `validate` to catch mapping drift at startup.

Renaming a column on a big table with no downtime follows expand/contract: (1) add the new column; (2) code writes both; (3) backfill in batches; (4) switch reads to the new column; (5) stop writing the old one; (6) drop it in a later release. Each step is compatible with both old and new code, so rolling deploys stay safe.

Avoid table/column names that are SQL keywords such as `user`, `order`, `group`: generated SQL fails with database-specific syntax errors. Use `orders`, `app_user`, or quote with `@Table(name = "\"user\"")` (discouraged, since you must quote everywhere).

## Tips & follow-ups

- Follow-up: how do you roll back a migration? Usually "roll forward" with a new migration; never edit an applied file.
- Senior angle: on large MySQL tables use online DDL (`ALGORITHM=INPLACE/INSTANT`) or gh-ost/pt-osc; on PostgreSQL 11+ adding a column with a default is instant.
- **Common misconception:** `update` is safe because it "only adds". Precisely because it only adds, the schema drifts and diverges across environments.
