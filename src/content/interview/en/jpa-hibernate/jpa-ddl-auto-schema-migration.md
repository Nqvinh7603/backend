---
title: "Why avoid ddl-auto=update in production, and how should you manage the schema?"
level: junior
access: pro
order: 130
subtopic: setup-mapping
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
---

## Short answer

**`ddl-auto=update`** runs `ALTER` from the entities on its own, but it never drops or renames columns, migrates no data, keeps no history and can't be reviewed. Production uses **`validate`** or `none`; the schema goes through **versioned migrations** with **Flyway** or **Liquibase**.

```mermaid
flowchart TD
  W["write a versioned<br/>migration file"] --> R["review in the PR"]
  R --> P["pipeline runs Flyway"]
  P --> S["schema at new version"]
  S --> V["app starts<br/>ddl-auto=validate"]
```

**3 points to say:**

1. Production: **`ddl-auto=validate`** or `none`; `update` lets the schema **drift and differ across environments**.
2. The schema goes through **Flyway/Liquibase**, reviewed like code; never edit an applied file, **roll forward** with a new migration.
3. Changing a column on a big table: **expand/contract** over several deploys; avoid table names that are **SQL keywords**.

## 1. Where does `update` go wrong?

- **Renaming a field** creates a new column; the old one stays and the data seems lost.
- **Unknown DDL**: one table-locking `ALTER` on a 100-million-row table can cause downtime.
- **Several instances** starting together may run DDL concurrently.
- **`create`/`create-drop`** switched on in production by mistake wipes the data.

## 2. How does Flyway work?

A file `V3__add_order_status.sql` runs **exactly once** and is recorded in the `flyway_schema_history` table. Hibernate stays on `validate` to catch mapping drift at startup.

```properties
spring.jpa.hibernate.ddl-auto=validate
spring.flyway.enabled=true      # runs src/main/resources/db/migration/V*.sql
```

To rename a column on a big table without downtime, use expand/contract across several deploys; details in [Schema changes with zero-downtime deploys](/en/interview/devops/db-migration-during-rolling-deploy/).

## 3. What should table names avoid?

SQL keywords like `user`, `order`, `group`: generated statements hit syntax errors depending on the database. Use `orders`, `app_user`. Quoting with `@Table(name = "\"user\"")` works but must be done everywhere.

## Follow-up questions

- **Rolling back a migration?** Usually "roll forward" with a new migration; never edit a file that already ran.
- **DDL on a large MySQL table?** Online DDL (`ALGORITHM=INPLACE/INSTANT`) or gh-ost/pt-osc.
- **Does adding a column with a default lock PostgreSQL for long?** Since version 11, a non-volatile default is instant, with no table rewrite.
- **Trap:** "`update` is safe because it only adds, never drops." Precisely because it only adds, the schema drifts and differs between environments.
