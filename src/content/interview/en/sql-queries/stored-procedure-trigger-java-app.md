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

A stored procedure is code inside the database, called by name with parameters. A trigger runs by itself when a table is written. Keep business rules in Java and use these two only when a rule must hold for every client.

| | Fits | Avoid |
|---|---|---|
| Procedure | bulk processing, fewer round trips | business rules that change often |
| Trigger | audit rows, `updated_at` | calling outside systems, chained logic |

**3 points to say:**

1. Business rules in Java, easy to test.
2. A trigger catches manual edits too.
3. Database code lives in migrations.

## 1. A trigger audits even a hand-typed UPDATE

A DBA opens `psql` and types `UPDATE product SET price = 90000 WHERE id = 7`. That statement never touches the Java service, so audit code written there doesn't run. A trigger attached to the `product` table does:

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

## 2. Calling a stored procedure from Java on PostgreSQL

JDBC has `CallableStatement` with the `{call archive_orders(?)}` syntax, and Spring wraps it as `SimpleJdbcCall`. By default the PostgreSQL driver rewrites `{call ...}` as a `SELECT`, which fails for a procedure. Write `CALL archive_orders(?)` directly, or set `escapeSyntaxCallMode=callIfNoReturn` in the JDBC URL.

## 3. Business rules belong in Java

Plain Java unit tests can't run code that lives in the database, and a Java debugger can't step into PL/pgSQL. Someone reading the service also has no hint that an `UPDATE` writes a second table.

As load grows, adding app instances is easier than adding database CPU. Switching vendors means a rewrite, because PL/pgSQL and T-SQL have different syntax.

## Follow-up questions

- **Which transaction does a trigger run in?** The same one as the `UPDATE`: roll back and the audit row is gone too.
- **How do you version database code?** Put `CREATE OR REPLACE` in Flyway migrations and review it like Java.
- **Trap:** Turning a single SQL statement into a procedure for speed usually gains nothing, since SQL sent over JDBC gets cached plans too. A procedure pays off when it saves many round trips.
