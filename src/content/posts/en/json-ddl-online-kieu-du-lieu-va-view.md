---
title: "Evolving a schema: JSON columns, online DDL, data types and views"
description: "Why pre-created spare columns c1..c6 are obsolete, adding columns and indexes without downtime on MySQL 8.4 and PostgreSQL 16, indexing JSON fields, choosing types for strings, numbers, money and time, and MERGE, TEMPTABLE and materialized views with their performance and security traps, all with real measurements."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · **2. JSON columns, online DDL, data types and views** · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)


A schema never stands still: new attributes every sprint, tables growing to hundreds of millions of rows, views appearing "to keep things tidy". This post helps you pick JSON or a real column, change a schema without downtime, choose data types and use views where they belong; numbers come from MySQL 8.4 and PostgreSQL 16 (Docker on Apple Silicon, so read them as ratios). Read first: [part 1](/en/posts/quy-trinh-data-modeling-va-table-template) (the `data` JSON column) and [the database basics post](/en/posts/database) (the three ALTER algorithms).

:::summary
- Spare columns `c1..c6` are an anti-pattern: adding a real column now costs a few ms.
- JSON fields can be indexed: a generated column (MySQL), an expression index or GIN (PostgreSQL).
- Filter, join, sort or constrain on it → real column; sparse, display-only → JSON.
- An "online" ALTER still takes a metadata lock; a long transaction stalls the table, so set a short `lock_timeout`.
- Money: `DECIMAL` or integers, never `FLOAT`/`DOUBLE`. MySQL: `TIMESTAMP` follows `time_zone`, stops at 2038.
- Trap #1: join a view with `GROUP BY` and it's computed in full (65 ms versus 0.05 ms).
- PostgreSQL views run with the owner's privileges; `security_invoker` checks the caller's.

**Picture it:** a view is a recipe, cooked again on every call; a materialized view is the dish cooked ahead in the fridge, fast but possibly cold.
:::

**At a glance:**

```mermaid
flowchart TD
  Q{Attribute used for?} -->|"filter, JOIN, sort, constraint"| COL[Real column]
  Q -->|"sparse, display only"| J[JSON]
  J --> IX["Index: generated column / GIN"]
  COL --> ADD["Add column: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["Short lock_timeout + retry"]
  M["Money: DECIMAL, never FLOAT"]
  V[View] --> VG["Joined GROUP BY: computes all"]
  V --> SI[security_invoker]
  V -.-> MV["Materialized view: fast, maybe stale"]
```

::::sheet
### Drop the spare columns c1..c6
JSON columns and spare columns were workarounds for **old MySQL** limits. Adding a real column is now almost free, so just add it through a migration.

| Operation (1 million rows) | Time |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (old way) | 3.56 s |
| PostgreSQL 11+ column with constant default | 0.8 ms |

### Real column or JSON
Attributes used to **filter, JOIN, sort or constrain** become real columns; **sparse, display-only** attributes stay in JSON. JSON fields can still be indexed when needed.

```sql
-- MySQL 8: generated column + regular index
ALTER TABLE app_user
  ADD COLUMN referral_code VARCHAR(20)
  GENERATED ALWAYS AS
    (data->>'$.referral_code') VIRTUAL,
  ADD INDEX idx_referral (referral_code);
-- PostgreSQL: expression index or GIN
CREATE INDEX ON app_user ((data->>'referral_code'));
```

### Online ALTER can still stall
An "online" ALTER still needs an exclusive **metadata lock** briefly at the start and end. A **long transaction** touching the table makes the ALTER wait, and every new query queues behind it.

```mermaid
flowchart TD
  T["10-minute report reading the table"] --> A["ALTER waits for metadata lock"]
  A --> Q["New queries queue behind the ALTER"]
  Q --> X["The whole table freezes"]
  A -.->|prevent| L["lock_timeout 3 s, retry"]
```

### Choosing data types
**Smaller** is usually better, **simple** is good, avoid NULL where you can, but don't invent fake values.

- Money: `DECIMAL` or integer minor units, never `FLOAT`
- MySQL: `TIMESTAMP` follows `time_zone`, ends in 2038
- `INT(1)` = `INT(11)`: just a display width
- Ids that may grow: `BIGINT` from day one

### Views: a recipe, not a dish
A **view** stores only the query. It's fast when the database can merge it into your query, and surprisingly slow when it must **compute the whole view** first.

- Joining a view with `GROUP BY`: 65 ms vs 0.05 ms written directly
- PostgreSQL: views run with the owner's rights by default
- Check the caller's rights: `security_invoker`
- Materialized view: fast but possibly stale

### Remember
- Spare columns `c1..c6` are an anti-pattern.
- Filter, JOIN, constrain: real column; sparse: JSON.
- Migrations set a short `lock_timeout` and retry.
- Never store money as `FLOAT`/`DOUBLE`.
### Interview points
- Why not store money as FLOAT? → Binary can't represent 0.1 exactly.
- Why does an online ALTER still stall? → Waits on a metadata lock behind a long transaction.
- Does a view store data? → No, only the query.
### Common mistakes
- Joining a view with `GROUP BY` and wondering why it's slow.
- Thinking MySQL's `DATETIME` follows the time zone; it's `TIMESTAMP`.
- Granting access through a view, forgetting it runs with the owner's rights.
::::


## 1. Extending a schema: JSON columns, spare columns and online DDL

**Key idea:** JSON and spare columns were workarounds for old MySQL limits that are gone; just `ALTER` in real columns through migrations.

| Old MySQL problem | The old answer | Today |
| --- | --- | --- |
| Adding a column locked the table | a `data JSON` column | `INSTANT` (MySQL 8), metadata change (PG 11+) |
| No indexes on JSON expressions | spare columns `c1 VARCHAR(200)`, `c2`, …, `c6 INT` | generated column, expression index, GIN |
| Before MySQL 5.6, adding an index locked the table | `pt-online-schema-change` | Online DDL `INPLACE, LOCK=NONE` (from 5.6) |

1 million rows: `INSTANT` 3.6 ms, `COPY` 3.56 s (rewrites the table).

::::deep[ALTER timings on MySQL 8.4 and PostgreSQL 16 (1 million rows)]
| Operation (MySQL 8.4, 1 million rows) | Time |
| --- | --- |
| `ADD COLUMN nickname VARCHAR(50) NULL, ALGORITHM=INSTANT` | 3.6 ms |
| `ADD COLUMN loyalty_tier TINYINT NOT NULL DEFAULT 0, ALGORITHM=INSTANT` | 2.6 ms |
| `ADD INDEX (name), ALGORITHM=INPLACE, LOCK=NONE` | 0.72 s, writes not blocked |
| `MODIFY name VARCHAR(200)` from `VARCHAR(100)`, `INPLACE` | 1.2 ms (INSTANT rejected) |
| `ADD COLUMN c1 VARCHAR(10), ALGORITHM=COPY` (the old way) | 3.56 s, rewrites the whole table |

| Operation (PostgreSQL 16, 1 million rows) | Time |
| --- | --- |
| `ADD COLUMN loyalty_tier smallint NOT NULL DEFAULT 0` | 0.8 ms (metadata only, since PG 11) |
| `ADD COLUMN signup_token uuid NOT NULL DEFAULT gen_random_uuid()` | 1.0 s (a volatile default forces a full rewrite) |

`pt-online-schema-change` works in four steps: create a new table, copy the data gradually, keep it in sync with triggers, then rename.
::::

Indexing a JSON field: a **generated column** (computed from an expression), an **expression index** (indexes the expression directly), **GIN** (an inverted index for "does this JSON contain that key/value").

```sql
-- MySQL 8: virtual generated column + ordinary index
ALTER TABLE app_user
  ADD COLUMN referral_code VARCHAR(20)
      GENERATED ALWAYS AS (data->>'$.referral_code') VIRTUAL,
  ADD INDEX idx_referral (referral_code);
-- A query written against the original expression still uses the index:
EXPLAIN SELECT user_id FROM app_user WHERE data->>'$.referral_code' = 'R4242';
-- type: ref, key: idx_referral, rows: 1  (before: type ALL, rows 992,791)

-- MySQL 8.0.17+: multi-valued index for arrays inside JSON
ALTER TABLE app_user ADD INDEX idx_tags ((CAST(data->'$.tags' AS CHAR(20) ARRAY)));
SELECT COUNT(*) FROM app_user WHERE 't13' MEMBER OF (data->'$.tags');  -- key: idx_tags

-- PostgreSQL: expression index for one key, GIN for containment queries
CREATE INDEX app_user_referral_idx ON app_user ((data->>'referral_code'));   -- 21 MB
CREATE INDEX app_user_data_gin ON app_user USING gin (data jsonb_path_ops);  -- 37 MB
SELECT count(*) FROM app_user WHERE data @> '{"tags":["t13"]}';              -- 23 ms, 20,000 rows
```

:::pitfall[Pre-created spare columns c1..c6 are an anti-pattern on modern databases]{level=mid}
MySQL 8.0.29+ adds a column at any position with `ALGORITHM=INSTANT`, PostgreSQL 11+ in 0.8 ms. Spare columns leave meaningless names, guessed types, and nobody dares drop them; add a real column through a migration (Flyway, Liquibase).
:::

:::tradeoff[Put a new attribute into the JSON column or make it a real column]{level=senior}
| Choose | When |
| --- | --- |
| Real column | Filtering, joining, sorting, constraints (`NOT NULL`, `CHECK`, FK), present on most rows |
| JSON | Sparse, varies by record type (sales-channel metadata, per-tenant settings), display only |
| In between | Occasional filter: generated column/expression index; a primary filter gets promoted to a real column |
:::

::::deep[Why real columns, and online DDL tools]
- Real column: the database knows its type, keeps accurate planner statistics and stores it compactly.
- Overuse looks like `data->>'...'` all over `WHERE` and every row a different shape: you need JSON Schema in the application or `CHECK (jsonb_typeof(...))`.
- The common "leverage JSON if possible" is better as "leverage JSON for the sparse, rarely queried part".
- **Online DDL** (changing the schema while reads and writes continue) handles adding indexes; PostgreSQL uses `CREATE INDEX CONCURRENTLY`.
- `pt-online-schema-change` (trigger-based) and `gh-ost` (reads the binlog, no triggers) remain useful when an operation only runs as `COPY` or you need to throttle it.
- The three ALTER algorithms and expand/contract are in [the database basics post](/en/posts/database).
::::

:::pitfall[An "online" ALTER can still freeze a whole table because of the metadata lock]{level=senior}
Even `INSTANT` or `INPLACE, LOCK=NONE` needs an exclusive **metadata lock** (a lock on the table definition) briefly at the start and end. A long transaction (a 10-minute report, a session that forgot to commit) makes the ALTER wait and new queries queue behind it; PostgreSQL does the same with `ACCESS EXCLUSIVE`.

Prevention: set `lock_wait_timeout` (MySQL) or `lock_timeout` (PostgreSQL) to about 3 seconds and retry; check for long transactions first.
:::

## 2. Choosing data types

**Key idea:** smaller is usually better, simple is good, avoid NULL when you can; but mind `TIMESTAMP` time zones and never invent fake values.

| Family | Pick | Note |
| --- | --- | --- |
| Strings | `VARCHAR` for short strings; `TEXT` for logs, comments | by length and query pattern |
| Integers | the smallest type that fits; `BIGINT` from day one for ids that may grow | `INT(1)` = `INT(11)`, only a display width |
| Money | `DECIMAL(p, s)` or integers in the smallest unit | never `FLOAT`/`DOUBLE` |
| Time | store UTC, with fractional seconds | MySQL's `TIMESTAMP` stops at 2038 |
| NULL | `NOT NULL` + default for columns that always have a value | unknown stays `NULL` |

::::deep[Strings and integers in detail on MySQL and PostgreSQL]
**Strings in MySQL.** `VARCHAR` uses only the bytes it needs plus 1–2 length bytes. InnoDB may move `TEXT`/`BLOB` values to separate overflow pages; they can't be indexed over their full length (prefix indexes only) and can't use an index for sorting.

**Strings in PostgreSQL** are completely different: `varchar(n)` and `text` are stored the same way. Values longer than about 2 KB are compressed and moved to **TOAST** (a side table for large values) automatically; `varchar(n)` merely adds a length check.

**Integers.** Changing a primary key type later means migrating the table and every referencing table, so choose `BIGINT` early. MySQL 8.4 warns `Integer display width is deprecated` on `CREATE TABLE`, drops the width from the definition, and `INT(1)` happily stores 123456789.
::::

**Money.** `FLOAT`/`DOUBLE` (IEEE 754) store base-2 values, so 0.1 isn't exact (JDK 21):

```java
double d = 0;
BigDecimal b = BigDecimal.ZERO;
for (int i = 0; i < 10; i++) {
    d += 0.10;
    b = b.add(new BigDecimal("0.10"));
}
// d = 0.9999999999999999, d == 1.0 -> false
// b = 1.00, compared with 1.00 -> true
new BigDecimal(0.1);      // 0.1000000000000000055511151231257827021181583404541015625
BigDecimal.valueOf(0.1);  // 0.1
new BigDecimal("100.00").divide(new BigDecimal("3"), 2, RoundingMode.HALF_EVEN); // 33.33, times 3 = 99.99
```

Use `DECIMAL` or integers as in the [flight booking schema](/en/posts/dat-ve-may-bay-booking-ledger-lich-su), and decide where the remainder goes when splitting (100.00 split three ways means one person pays 33.34).

:::pitfall[In MySQL, TIMESTAMP is the type that depends on time_zone, not DATETIME]{level=mid}
`TIMESTAMP` is converted from the session `time_zone` to UTC on write and back on read; `DATETIME` stores the value as given. Write `'2026-11-18 09:00:00'` with `time_zone = '+07:00'`, read with `'+00:00'`: `TIMESTAMP` returns `02:00`, `DATETIME` still says `09:00`.

`TIMESTAMP` stops at 2038 (`'2038-01-19 03:14:08'` UTC fails with error 1292): don't use it for contracts, installments, warranties.
:::

::::deep[Time and NULL in detail]
- Strings: the criterion is length and query pattern, not update frequency as is often said.
- Many comparisons of MySQL's `TIMESTAMP` and `DATETIME` get the time zone part backwards, claiming `DATETIME` "depends on the time zone".
- Storage since MySQL 5.6.4: `DATETIME` 5 bytes, `TIMESTAMP` 4 bytes, plus 0–3 bytes for fractional seconds.
- Store fractional seconds (`TIMESTAMP(3)`), also store the time zone when a moment is tied to a place (a doctor's appointment, a departure time), and run the JVM, OS and database in UTC.
- `timestamptz`, `Instant` and DST: [dates and times in the backend](/en/posts/datetime-timezone-cho-backend), [storing dates in the database and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).
- High Performance MySQL advises against nullable columns because they complicate indexes, statistics and comparisons.
::::

**NULL.** Don't invent fake values (`'1970-01-01'`, `-1`, an empty string): counts and averages silently go wrong. The `paid_at` of an unpaid order should be `NULL`.

## 3. Views: convenient, and easy to be fooled by

**Key idea:** a view stores only a query; fast when folded into your query, slow when it must be computed in full first.

MySQL runs a view with one of two algorithms:

| Algorithm | How it runs | When |
| --- | --- | --- |
| **MERGE** | Merges your query with the view, runs on the base tables, indexes usable | Default when possible |
| **TEMPTABLE** | Computes the view into a temp table, then runs your query | Required with `GROUP BY`, `DISTINCT`, aggregates, `LIMIT`, `UNION` |

Forcing `ALGORITHM=MERGE` only earns warning 1354. Since MySQL 8.0.22 a condition on the grouping column is pushed into the view, one through a JOIN is not.

::::deep[View experiments on MySQL 8.4 and PostgreSQL 16]
A simple view example: `CREATE VIEW simple_bookings AS SELECT book_ref, date(book_date), total_amount FROM bookings`.

MySQL 8.4, a 500,000-row `click` table, view `v_click_count` (`GROUP BY user_id`):

| Query | Result |
| --- | --- |
| Simple view: `SELECT * FROM v_click_simple WHERE user_id = 42` | MERGE: `ref` on `idx_user`, 25 rows |
| `SELECT * FROM v_click_count WHERE user_id = 42` | Derived table, but the condition is pushed inside: `ref` on `idx_user`, 25 rows |
| JOIN `app_user` (3 users) with `v_click_count` | **Materializes the whole view**: scans 500,000 rows, builds 20,000 groups, 65 ms |
| Same query written directly against `click` | Index lookups for 3 users, 0.05 ms |

A **derived table** is the intermediate result of a subquery in `FROM`. PostgreSQL 16 behaves the same: filtering the view directly takes 0.06 ms, joining it with a high range of `author_id` values aggregates 1.8 million rows in 242 ms.

Older material says TEMPTABLE "loses the indexes"; that's no longer entirely true since 8.0.22.

:::til[Since MySQL 8.0.22, filters are pushed down into views with GROUP BY]{level=senior}
Since MySQL 8.0.22 the optimizer does **derived condition pushdown**. With a view `v_click_count` (`GROUP BY user_id`) over 500,000 rows, `SELECT * FROM v_click_count WHERE user_id = 42` still runs a `ref` lookup on `idx_user` and reads only 25 rows, because the condition on the grouping column is applied before aggregation.

Conditions on the aggregated column (`cnt > 30`) or arriving through a JOIN are not pushed down. It's controlled by `optimizer_switch='derived_condition_pushdown=on'`.
:::
::::

:::pitfall[A view with GROUP BY that gets JOINed is computed in full before filtering]{level=senior}
A condition through a JOIN isn't pushed in, so the database computes the whole view and joins afterwards: MySQL 8.4 took 65 ms (all 20,000 groups) versus 0.05 ms written directly; PostgreSQL 16 with 2 million posts, 242 ms versus 0.06 ms. Always check `EXPLAIN`, especially views stacked on views.
:::

A **materialized view** stores the result and must be refreshed to update. MySQL has none; PostgreSQL does:

```sql
CREATE MATERIALIZED VIEW mv_post_count AS
SELECT author_id, count(*) AS cnt FROM post GROUP BY author_id;

REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;
-- ERROR: cannot refresh materialized view "public.mv_post_count" concurrently
-- HINT: Create a unique index with no WHERE clause ...
CREATE UNIQUE INDEX ON mv_post_count (author_id);
REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;  -- 417 ms, readers not blocked
```

A plain `REFRESH` locks out readers, `CONCURRENTLY` doesn't. Data is stale until the next refresh: fine for reports, not for balances.

Three uses: simplifying queries, a security layer, backward compatibility when renaming a table. Simple views (one table, no aggregation) are **updatable**; best avoided, and if used, add `WITH CHECK OPTION`.

::::deep[Uses and privileges of views on PostgreSQL 16]
| Use of a view | Note |
| --- | --- |
| Simplifying complex queries | Handy for analysts; application code keeps queries in the repository |
| Security layer (HR sees profiles, accounting sees balances) | PostgreSQL runs it with the **owner's** privileges by default |
| Backward compatibility | Rename table `user` to `account`, create view `user` for old code |

- **Owner's privileges:** a role `hr` with no privilege on the `author` table still read 100,000 rows through the view.
- **`WITH (security_invoker = true)`** (since PG 15): the view checks the caller's privileges, and `hr` gets `permission denied`.
- **`security_barrier`**: stops user-written functions from peeking at filtered-out rows.
- **`WITH CHECK OPTION`:** a view `v_sg_author` filtering `country = 'SG'` rejects moving an author to `VN` through the view with `new row violates check option`.
- `CONCURRENTLY` is slower because it diffs row by row; picking a view's privilege mode is a deliberate security decision.
::::

## Exercises

### Exercise 1: Remove spare columns from a legacy table

**Task:** a legacy `customer` table uses `c1 VARCHAR(200)` for a referral code and `c5 INT` for a loyalty tier. Turn them into properly named columns without downtime.

::::deep[Solution to Exercise 1: expand/contract in six steps]
An outline, not run end to end on real data. **Expand/contract**: add the new thing alongside the old, move over gradually, and only then remove the old. Why dual writes are needed while old and new versions run side by side in a rolling update is in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

1. **Expand**: `ALTER TABLE customer ADD COLUMN referral_code VARCHAR(20) NULL, ADD COLUMN loyalty_tier TINYINT NULL, ALGORITHM=INSTANT`.
2. **Dual write**: the new application version writes both `c1` and `referral_code`, still reading from `c1`.
3. **Backfill in batches**: `UPDATE customer SET referral_code = c1, loyalty_tier = c5 WHERE id BETWEEN ? AND ? AND referral_code IS NULL`, a few thousand rows per batch, pausing between batches so replicas keep up.
4. **Verify**: the count of mismatched rows is zero; add `NOT NULL` and indexes if needed.
5. **Switch reads** to the new columns; one release cycle later, stop writing `c1` and `c5`.
6. **Contract**: `DROP COLUMN c1, DROP COLUMN c5` (MySQL 8.0.29+ can do it with `INSTANT`).
::::

### Exercise 2: Fix a JOIN against a counting view

**Task:** an admin screen shows 3 authors with their post counts by joining `author` with the view `v_post_count` (`SELECT author_id, count(*) FROM post GROUP BY author_id`). On 2 million posts the query takes hundreds of milliseconds. Explain and fix it.

::::deep[Solution to Exercise 2: LATERAL instead of joining the view (PostgreSQL 16)]
```sql
-- Before: the view is aggregated almost entirely, then merge-joined
SELECT a.author_id, v.cnt
FROM author a JOIN v_post_count v USING (author_id)
WHERE a.author_id BETWEEN 90000 AND 90002;
-- GroupAggregate (actual rows=90002) <- Index Only Scan on post (actual rows=1800041)
-- Execution Time: 241.796 ms

-- After: count per author with LATERAL
SELECT a.author_id, c.cnt
FROM author a
CROSS JOIN LATERAL (
  SELECT count(*) AS cnt FROM post p WHERE p.author_id = a.author_id
) c
WHERE a.author_id BETWEEN 90000 AND 90002;
-- Nested Loop -> Aggregate (loops=3) -> Index Only Scan on post (rows=20, loops=3)
-- Execution Time: 1.049 ms
```

The `author_id BETWEEN ...` condition sits on `author`, so the planner can't push it into the view's `GROUP BY`. It picks a merge join and has to aggregate every author with an id below 90,002.

Writing it with `LATERAL` (or a correlated subquery in the `SELECT` list) turns it into 3 lookups in the `post (author_id, ...)` index. On MySQL 8.4 the equivalent fix is to query `click` directly and `GROUP BY` after the join (0.05 ms versus 65 ms in section 3). If the screen needs counts for many authors at once, the denormalized counter from [part 1](/en/posts/quy-trinh-data-modeling-va-table-template) or a materialized view fits better.
::::

## Remember

- [ ] Explain why spare columns `c1..c6` once made sense and are an anti-pattern now.
- [ ] Choose JSON or a real column, and index a JSON field on both databases.
- [ ] Know why an "online" ALTER can still stall a table and how `lock_timeout` prevents it.
- [ ] Pick the right types for money and time; avoid the `TIMESTAMP`/`DATETIME` misconception.
- [ ] Know when a view can use an index and when it's computed in full.
- [ ] Know the privilege trap of PostgreSQL views and `security_invoker`.

## Useful phrases for interviews

- "Spare columns made sense when adding a column locked the table; with instant DDL I'd just add a properly named column through a migration."
- "Sparse attributes go into the JSON column; anything we filter on becomes a real, typed column."
- "I index the JSON path with a generated column in MySQL, or an expression or GIN index in Postgres."
- "Even online DDL needs a brief metadata lock, so I set a short lock timeout and retry instead of letting traffic queue up."
- "Money goes into DECIMAL or integer minor units, never floating point."
- "In MySQL it's TIMESTAMP, not DATETIME, that's converted with the session time zone, and TIMESTAMP stops at 2038."
- "A view with GROUP BY that gets joined is materialized in full, so I always check the plan of queries on views."
- "In Postgres a view runs with the owner's privileges unless it's created with security_invoker."
