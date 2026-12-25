---
title: "A stored procedure with parameters and a trigger that writes an audit row: when do they belong in a Java app?"
level: mid
access: pro
order: 170
subtopic: sql-basics
tier: extended
tags: [sql, stored-procedure, trigger, audit, jdbc]
posts: [quy-trinh-data-modeling-va-table-template]
related: [audit-columns-soft-delete-triggers, database-constraints-vs-app-validation, sql-view-vs-materialized-view]
quiz:
  question: "The team wants an audit row for every product price change, even when a DBA edits it by hand in SQL. Where does the audit write go?"
  options:
    - "In the Java service, right after `productRepository.save()`"
    - "In a stored procedure the Java app remembers to call after each edit"
    - "In an `AFTER UPDATE` trigger on the `product` table"
    - "In a nightly job that diffs the table against yesterday's copy"
  answer: 2
  why: "Only a trigger runs for every UPDATE, whether it comes from the app, a script or a DBA. Java code and procedures run only when someone calls them; a nightly job misses the changes in between."
  wrong:
    - "A DBA's manual SQL does not go through the Java service, so that price change gets no audit row."
    - "A procedure runs only when someone calls it. A hand-typed UPDATE, or one forgotten call, loses the audit."
    - "The job only sees the end-of-day difference: two changes in a day lose the middle one, with no record of who or when."
---

## Short answer

A **stored procedure** is database-side code called by name with parameters; a **trigger** fires by itself when a table is written. Keep **business rules in Java**; use these only when something **must hold for every client**.

| | Fits | Avoid |
|---|---|---|
| Procedure | bulk processing, fewer round trips | business rules that change often |
| Trigger | audit rows, `updated_at` | calling outside systems, chained logic |

**3 points to say:**

1. Business rules in Java, easy to test.
2. A trigger catches manual edits too.
3. Database code lives in migrations.

## 1. How do you write and call them?

Like a vending machine: press a button with an amount (the parameter), and the machine does the work inside its box.

```sql
CREATE TABLE price_audit (product_id bigint, old_price numeric, new_price numeric,
                          changed_at timestamptz DEFAULT now());

CREATE FUNCTION log_price() RETURNS trigger AS $$
BEGIN
  IF NEW.price IS DISTINCT FROM OLD.price THEN   -- <> misses NULL
    INSERT INTO price_audit(product_id, old_price, new_price) VALUES (OLD.id, OLD.price, NEW.price);
  END IF;
  RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_price AFTER UPDATE ON product FOR EACH ROW EXECUTE FUNCTION log_price();
```

Call a procedure from Java with a `CallableStatement` and `{call archive_orders(?)}`, or Spring's `SimpleJdbcCall`. On PostgreSQL the driver turns `{call}` into a `SELECT` by default, which fails for a procedure: use `CALL archive_orders(?)` or set `escapeSyntaxCallMode=callIfNoReturn`.

## 2. Why not push all logic into the database?

- **Hard to test and debug**: Java unit tests can't run it, and stack traces stop at PL/pgSQL.
- **Hidden**: someone reading the service can't see that an `UPDATE` also writes another table.
- **Hard to scale**: database CPU is costlier and harder to add than app instances.
- **Vendor lock-in**: PL/pgSQL and T-SQL differ.

## Follow-up questions

- **Which transaction does a trigger run in?** The same one as the `UPDATE`: roll back and the audit row is gone too.
- **How do you version database code?** Put `CREATE OR REPLACE` in Flyway migrations and review it like Java.
- **Trap:** "Procedures are always faster because they're precompiled." SQL sent over JDBC gets cached plans too; the real gain is fewer round trips over many rows.
