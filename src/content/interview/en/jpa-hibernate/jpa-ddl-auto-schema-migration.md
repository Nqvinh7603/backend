---
title: "Why avoid ddl-auto=update in production, and how should you manage the schema?"
level: junior
access: pro
order: 130
subtopic: setup-mapping
tags: [schema, migration, flyway]
posts: [orm-va-jpa, jpa-anh-xa-e-learning-va-json]
related: [jpa-vs-hibernate-vs-jdbc-mybatis]
---

## Short answer

**`ddl-auto=update`** lets Hibernate diff entities against the schema and run `ALTER`: it never drops or renames columns, never migrates data, keeps no history and can't be reviewed. In production use **`validate`** or `none`; the schema goes through a **versioned migration tool** like **Flyway** or **Liquibase**, run in the pipeline and reviewed like code.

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

## 3. Renaming a column on a big table without downtime?

The **expand/contract** pattern:

1. Add the new column.
2. Code writes both columns.
3. Backfill in batches.
4. Switch reads to the new column.
5. Stop writing the old column.
6. Drop the old column in a later deploy.

Each step works with both old and new code, so rolling deploys stay safe.

## 4. What should table names avoid?

SQL keywords like `user`, `order`, `group`: generated statements hit syntax errors depending on the database. Use `orders`, `app_user`. Quoting with `@Table(name = "\"user\"")` works but must be done everywhere.

## Summary

- Production: `ddl-auto=validate` or `none`.
- Schema goes through Flyway/Liquibase, reviewed like code.
- Big column changes: expand/contract across several deploys.
- Avoid names that clash with SQL keywords.

## Follow-up questions

- **Rolling back a migration?** Usually "roll forward" with a new migration; never edit a file that already ran.
- **DDL on a large MySQL table?** Online DDL (`ALGORITHM=INPLACE/INSTANT`) or gh-ost/pt-osc.
- **Does adding a column with a default lock PostgreSQL for long?** Since version 11, a non-volatile default is instant, with no table rewrite.
- **Trap:** "`update` is safe because it only adds, never drops." Precisely because it only adds, the schema drifts and differs between environments.
