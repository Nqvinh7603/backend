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

**`ddl-auto=update`** alters tables to match entities, but never drops or renames columns, never moves data and keeps no history. Production uses **`validate`**, and the schema goes through **versioned migrations** (Flyway, Liquibase).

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

## 1. Where does `update` go wrong?

Like a builder who reshapes the house from new drawings without keeping a log: adding a room works, but renaming a room builds a new one and the furniture stays in the old.

- Renaming a field creates a new empty column; the old one stays and the data looks lost.
- You never see the `ALTER` beforehand: locking a 100-million-row table can take the app down.
- Turning on `create`/`create-drop` in production wipes the data.

## 2. How does Flyway work?

`V3__add_order_status.sql` runs **exactly once** and is recorded in `flyway_schema_history`. Hibernate `validate` fails at startup if entities and tables disagree.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true
```

Renaming a column on a big table without downtime: see [Schema changes during a zero-downtime deploy](https://steelreed.com/en/interview/devops/db-migration-during-rolling-deploy/).

## 3. What should table names avoid?

SQL keywords such as `user`, `order`, `group` cause syntax errors. Use `app_user`, `orders`.

## Follow-up questions

- **How do you roll a migration back?** Usually "roll forward": write a new migration that fixes it; never edit one that already ran.
- **Does adding a column with a default lock PostgreSQL for long?** Since version 11 a constant default is instant.
- **Trap:** "`update` is safe because it only adds." Precisely because it only adds, the schema drifts and differs between environments.
