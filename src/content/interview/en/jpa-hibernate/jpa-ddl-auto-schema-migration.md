---
title: "Why avoid ddl-auto=update in production, and how should you manage the schema?"
level: junior
access: free
order: 130
subtopic: setup-mapping
tier: extended
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis, db-migration-during-rolling-deploy]
quiz:
  question: "A developer renames entity field `fullName` to `displayName`, and production uses `ddl-auto=update`. What happens after deploy?"
  options:
    - "Hibernate renames the column and keeps the data"
    - "Hibernate drops the old column and creates an empty new one"
    - "The app fails to start because the schema differs from the entity"
    - "An empty `display_name` column is added; the old one stays, no data moves"
  answer: 3
  why: "`update` only adds: no renames, no drops, no data migration. Failing on mismatch is what `validate` does; renaming a column has to go through a Flyway/Liquibase migration."
  wrong:
    - "Hibernate cannot tell that `displayName` is `fullName` renamed; it just sees a new field with no column."
    - "`update` never drops a column; `full_name` and its data stay where they are."
    - "Refusing to start on a mismatch is what `validate` does. `update` quietly adds the missing column."
---

## Short answer

`ddl-auto=update` never renames a column, never moves data and keeps no history. Production uses `validate`, and the schema changes through versioned migrations (Flyway, Liquibase).

```mermaid
flowchart TD
  W["write a migration file"] --> R["review in the PR"]
  R --> P["pipeline runs Flyway"]
  P --> V["app starts<br/>ddl-auto=validate"]
```

**3 points to say:**

1. Production uses `validate` or `none`.
2. Schema is code: versioned and reviewed.
3. A bad migration is fixed by a new one, never by editing the old file.

## 1. Renaming a field under `update` creates an empty column

A developer renames `fullName` to `displayName` and deploys. Hibernate sees a field with no column, so it adds an empty `display_name`. The `full_name` column still holds the data, but the app no longer reads it, so users see their names disappear.

The `ALTER` is also generated only when the app starts, so nobody gets to look at it first. If it locks a 100-million-row table, every request to that table waits. Leaving `create` or `create-drop` on by mistake is worse: Hibernate drops the tables and recreates them, and all data is gone.

## 2. Flyway runs each migration file once

You write `V3__add_order_status.sql` and a colleague reviews it in the PR. Flyway runs that file once per database and records it in `flyway_schema_history`. Hibernate then compares entities with tables, and a missing column or wrong type stops the app at startup.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true
```

Renaming a column on a big table takes several steps, see [Schema changes during a zero-downtime deploy](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## 3. Table names that are SQL keywords cause syntax errors

An `Order` entity maps to a table called `order` by default, which clashes with `ORDER BY`. `user` and `group` have the same problem. Name the tables `orders` and `app_user` so you don't have to quote them in every query.

## Follow-up questions

- **How do you roll a migration back?** Usually you roll forward: write a new migration that fixes it, and never edit one that already ran.
- **Does adding a column with a default lock PostgreSQL for long?** Since version 11 a constant default is close to instant, because the table isn't rewritten.
- **Trap:** `update` drops nothing, so it looks safe. Over time leftover columns pile up, and dev, staging and production drift apart with no file recording how.
