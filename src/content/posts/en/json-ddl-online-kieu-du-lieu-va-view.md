---
title: "Evolving a schema: JSON columns, online DDL, data types and views"
description: "Why spare columns c1..c6 are obsolete, adding columns and indexes without downtime on MySQL 8.4/9.7 and PostgreSQL 18, indexing JSON fields (and why PostgreSQL 18's VIRTUAL generated columns can't be indexed), choosing string, number, money and time types, MERGE, TEMPTABLE and materialized views with their performance and security traps, real measurements, and how to review migrations an AI wrote."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [json-column, online-ddl, data-types, database-view, materialized-view]
---

> **Data modeling** series: [1. The data modeling process](/en/posts/quy-trinh-data-modeling-va-table-template) · **2. JSON columns, online DDL, data types and views** · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
```mermaid
flowchart TD
  Q{What is the attribute for?} -->|"filter, JOIN, sort, constrain"| COL[Real column]
  Q -->|"sparse, display only"| J[JSON]
  J --> IX["Index: generated column / GIN"]
  COL --> ADD["Add column: INSTANT / metadata"]
  ADD -.->|"metadata lock"| ML["Short lock_timeout + retry"]
  V[View] --> VG["Joined GROUP BY: computed in full"]
```

- Spare columns `c1..c6` are an anti-pattern: adding a real column now takes a few ms on MySQL 8+ and PostgreSQL 11+.
- Filter, JOIN, sort, constrain → real column; sparse, display-only attributes → JSON, indexable when needed.
- An "online" ALTER still needs a metadata lock; one long transaction freezes the whole table. Set a short `lock_timeout` and retry.
- Money: `DECIMAL` or integers, never `FLOAT`/`DOUBLE`. MySQL: `TIMESTAMP` follows `time_zone` and ends in 2038.
- Joining a view with `GROUP BY` computes the whole view; PostgreSQL views run with the owner's rights unless `security_invoker` is on.

**Read on if:** you're about to write a migration for a large table, are weighing a JSON column, or are reviewing an AI-generated migration.
:::

::::sheet
### Drop the spare columns c1..c6
JSON columns and spare columns were workarounds for **old MySQL** limits. Adding a real column is now almost free, so just add it through a migration.

| Operation (1 million rows) | Time |
| --- | --- |
| MySQL 8 `ADD COLUMN`, `INSTANT` | ~3 ms |
| MySQL `ADD COLUMN`, `COPY` (old way) | 3.56 s |
| PostgreSQL 11+ column with constant default | 1–3 ms |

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

## 1. The real problem

A migration adding a nullable column to `orders` took 3 ms in staging. In production it waited behind a 10-minute report; every new `SELECT` queued behind it and the API returned 503 for 10 minutes. The `ALTER` wasn't wrong; it was missing one `lock_timeout` line.

## 2. Why schema changes hurt

**Key idea:** data outlives code; every decision about columns, types and views is a promise to millions of rows already written and to every application version running at the same time.

```mermaid
flowchart LR
  S["Old schema, 100 million rows"] --> E["Expand: add the new column"]
  E --> B["Backfill in batches"]
  B --> R["Switch reads to the new column"]
  R --> C["Contract: drop the old column"]
```

Not specific to MySQL or PostgreSQL: SQL Server, Oracle, even MongoDB (changing document shape) need step-by-step schema changes while old and new application versions run side by side.

| Pain | Root cause | Way out |
| --- | --- | --- |
| Nobody dares add columns, so `c1..c6` exist | old MySQL locked the table on `ALTER` | `INSTANT`, PostgreSQL 11+ metadata-only changes |
| A 3 ms `ALTER` freezes the table | the metadata lock queues behind a long transaction | short `lock_timeout`, retry |
| Money off by 0.01 | `FLOAT` stores base 2 | `DECIMAL` or integers |
| A view makes a query 1,000 times slower | a `GROUP BY` view computed in full | query directly or use `LATERAL` |
| Data leaking through a view | the view runs with the owner's rights | `security_invoker` |

## 3. Mental model

**Key idea:** ask how the attribute will be used (filtered, constrained, or only displayed) and what a change will lock, for how long; then choose how to store it and how to change it.

| Choice | Use when | Don't use when |
| --- | --- | --- |
| Real column | filtered, joined, sorted, needs `NOT NULL`, `CHECK`, FK, present on most rows | the attribute differs by record type |
| JSON | sparse, varies by record type, display only | the field shows up in every `WHERE` |
| Generated column / expression index | occasional filtering on a JSON field | the field became a main filter (promote it to a real column) |
| View | simplifying queries, backward compatibility after a rename | hiding a `GROUP BY` and then joining to it |
| Materialized view | reports that tolerate lag | balances, stock levels |
| Expand/contract | renaming or retyping a column on a large table | small tables with a maintenance window |

## 4. In MySQL and PostgreSQL

**Key idea:** adding columns and indexes is now almost instant; what you still own is the short lock at the start and end, the right data type, and the plan behind a view.

```sql
-- Every migration: wait at most 3 seconds for a lock, then fail so the tool retries
SET lock_timeout = '3s';                     -- PostgreSQL
-- SET SESSION lock_wait_timeout = 3;        -- MySQL

ALTER TABLE orders ADD COLUMN note text;     -- metadata only
CREATE INDEX CONCURRENTLY orders_note_idx ON orders (note);   -- doesn't block writes

-- PostgreSQL 18: add NOT NULL without a long lock, validate later
ALTER TABLE orders ADD CONSTRAINT note_nn NOT NULL note NOT VALID;
ALTER TABLE orders VALIDATE CONSTRAINT note_nn;
```

From Java, Flyway or Liquibase run these statements; `CREATE INDEX CONCURRENTLY` can't run inside a transaction, so it needs its own migration. Go (golang-migrate) and Node.js (Prisma, Knex) hit exactly the same locks, because this is the database's job.

::::deep[ALTER timings on MySQL 8.4 and PostgreSQL 18 (1 million rows)]
JSON columns and spare columns were born from old MySQL limits that no longer exist:

| Old MySQL problem | Old workaround | Today |
| --- | --- | --- |
| Adding a column locks the table | a `data JSON` column | `INSTANT` (MySQL 8), metadata change (PG 11+) |
| Can't index a JSON expression | spare columns `c1 VARCHAR(200)`, `c2`, …, `c6 INT` | generated columns, expression indexes, GIN |
| Before MySQL 5.6, adding an index locks the table | `pt-online-schema-change` | Online DDL `INPLACE, LOCK=NONE` (since 5.6) |

| Operation (MySQL 8.4, 1 million rows) | Time |
| --- | --- |
| `ADD COLUMN nickname VARCHAR(50) NULL, ALGORITHM=INSTANT` | 3.6 ms |
| `ADD COLUMN loyalty_tier TINYINT NOT NULL DEFAULT 0, ALGORITHM=INSTANT` | 2.6 ms |
| `ADD INDEX (name), ALGORITHM=INPLACE, LOCK=NONE` | 0.72 s, writes not blocked |
| `MODIFY name VARCHAR(200)` from `VARCHAR(100)`, `INPLACE` | 1.2 ms (INSTANT refused) |
| `ADD COLUMN c1 VARCHAR(10), ALGORITHM=COPY` (old way) | 3.56 s, copies the whole table |

MySQL 9.7 LTS (April 2026) still accepts `ALGORITHM=INSTANT` for the same `ADD COLUMN` statements; the timings above weren't re-measured on 9.7.

| Operation (PostgreSQL, 1 million rows) | PostgreSQL 18.7 | PostgreSQL 16 |
| --- | --- | --- |
| `ADD COLUMN loyalty_tier smallint NOT NULL DEFAULT 0` | 2.4 ms | 0.8 ms (metadata only, since PG 11) |
| `ADD COLUMN signup_token uuid NOT NULL DEFAULT gen_random_uuid()` | 1.1 s | 1.0 s (a "volatile" default rewrites the whole table) |
| `ADD COLUMN ... DEFAULT uuidv7()` (new in PG 18) | 1.0 s, also rewrites the table | |
| `ADD CONSTRAINT ... NOT NULL col NOT VALID` then `VALIDATE CONSTRAINT` | 4.9 ms then 0.47 s | not available (PG 18 added `NOT VALID` for `NOT NULL`) |

`VALIDATE CONSTRAINT` scans the table but holds only a `SHARE UPDATE EXCLUSIVE` lock, so reads and writes continue; the old `SET NOT NULL` holds `ACCESS EXCLUSIVE` for the whole scan.

`pt-online-schema-change` works in four steps: create a new table, copy data gradually, sync changes with triggers, then rename. `gh-ost` reads the binlog instead of using triggers. Both are still useful when an operation only runs as `COPY` or you need to throttle. PostgreSQL adds indexes without blocking writes via `CREATE INDEX CONCURRENTLY`. The three ALTER algorithms and expand/contract are in [database basics](/en/posts/database).

:::pitfall[Pre-created spare columns c1..c6 are an anti-pattern on modern databases]{level=mid}
MySQL 8.0.29+ adds columns at any position with `ALGORITHM=INSTANT`, PostgreSQL 11+ in a few ms. Spare columns leave meaningless names and guessed types that nobody dares drop; add real columns through migrations (Flyway, Liquibase).
:::

:::pitfall[An "online" ALTER can still freeze the whole table because of the metadata lock]{level=senior}
Both `INSTANT` and `INPLACE, LOCK=NONE` need an exclusive **metadata lock** (the lock on the table definition) briefly at the start and end. A long transaction (a 10-minute report, a session that forgot to commit) makes the ALTER wait, and new queries queue behind it; PostgreSQL behaves the same with `ACCESS EXCLUSIVE`.

Prevention: set `lock_wait_timeout` (MySQL) or `lock_timeout` (PostgreSQL) to about 3 seconds and retry; check for long transactions first.
:::
::::

::::deep[Indexing JSON fields on MySQL and PostgreSQL 18]
Ways to index a JSON field: a **generated column** (a column computed from an expression), an **expression index** (indexing the expression directly), **GIN** (an inverted index answering "does this JSON contain this key/value").

```sql
-- MySQL 8: virtual generated column + regular index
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

:::pitfall[PostgreSQL 18 generated columns default to VIRTUAL, which can't be indexed]{level=senior}
From PostgreSQL 18, `GENERATED ALWAYS AS (...)` without `STORED` is a **virtual** column: computed on read, added as a metadata-only change (0.9 ms on 1 million rows). But `CREATE INDEX` on it fails with `indexes on virtual generated columns are not supported`.

If you need an index, write `STORED` (rewrites the table: 0.63 s on 1 million rows) or use an expression index as above. With the same syntax MySQL *can* index a `VIRTUAL` column, so migrations copied between the two databases break right here.
:::

- Real columns: the database knows the type, keeps accurate statistics for the planner, stores them compactly.
- You've gone too far when `data->>'...'` fills every `WHERE` and each row has a different shape: you then need a JSON Schema in the application or `CHECK (jsonb_typeof(...))`.
- The common advice "use JSON where possible" should read "use JSON for the sparse, rarely queried part".
- PostgreSQL 18 casts a `jsonb` `null` to a scalar type as `NULL` (previously an error) and processes long JSON strings faster with SIMD.
::::

::::deep[Choosing data types: strings, numbers, money, time, NULL]
Smaller is usually better, simple is good, avoid NULL where you can; but watch `TIMESTAMP` time zones and don't invent fake values.

| Group | Choose | Note |
| --- | --- | --- |
| Strings | `VARCHAR` for short strings; `TEXT` for logs, comments | by length and how you query it |
| Integers | the smallest type that fits; `BIGINT` from the start for ids that may grow | `INT(1)` = `INT(11)`, only a display width |
| Money | `DECIMAL(p, s)` or integer minor units | never `FLOAT`/`DOUBLE` |
| Time | store UTC with fractional seconds | MySQL `TIMESTAMP` ends in 2038 |
| NULL | `NOT NULL` + a default for columns that always have a value | unknown means `NULL` |

**Strings in MySQL.** `VARCHAR` uses only the bytes needed plus 1–2 length bytes. InnoDB may move `TEXT`/`BLOB` to separate pages; they can't be indexed over their full length (prefix indexes only) and can't use an index for sorting.

**Strings in PostgreSQL** are different: `varchar(n)` and `text` are stored the same way. Values longer than about 2 KB are compressed and moved to a **TOAST** table (a side table for large values) automatically; `varchar(n)` only adds a length check.

**Integers.** Changing a primary key's type later means migrating the table and every referencing table, so pick `BIGINT` early. MySQL 8.4 warns `Integer display width is deprecated` on table creation and drops the width from the definition, and `INT(1)` still stores 123456789. UUID keys: PostgreSQL 18 ships `uuidv7()` (time-ordered, so less B-tree fragmentation than `uuidv4()`/`gen_random_uuid()`).

**Money.** `FLOAT`/`DOUBLE` (IEEE 754) store base 2, so 0.1 isn't exact (JDK 21):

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

:::pitfall[In MySQL it's TIMESTAMP that depends on time_zone, not DATETIME]{level=mid}
`TIMESTAMP` converts from the session `time_zone` to UTC on write and back on read; `DATETIME` stores the value as is. Write `'2026-11-18 09:00:00'` with `time_zone = '+07:00'` and read with `'+00:00'`: `TIMESTAMP` returns `02:00`, `DATETIME` still `09:00`.

`TIMESTAMP` ends in 2038 (`'2038-01-19 03:14:08'` UTC fails with error 1292, still true on MySQL 9.7.4): don't use it for contracts, instalments or warranties.
:::

- Strings: the criteria are length and how you query, not update frequency as often claimed.
- Many comparison tables get MySQL's `TIMESTAMP` vs `DATETIME` time-zone behaviour backwards, saying `DATETIME` "depends on the time zone".
- Storage since MySQL 5.6.4: `DATETIME` 5 bytes, `TIMESTAMP` 4 bytes, plus 0–3 bytes for fractional seconds.
- Store fractional seconds (`TIMESTAMP(3)`), also store the time zone when a moment is tied to a place (an appointment, a departure time), and run the JVM, OS and database in UTC.
- `timestamptz`, `Instant` and DST: [dates and times in the backend](/en/posts/datetime-timezone-cho-backend), [storing dates in the database and JSON](/en/posts/luu-ngay-gio-trong-database-va-json).
- High Performance MySQL advises avoiding nullable columns because they complicate indexes, statistics and comparisons.
- **NULL.** Don't invent fake values (`'1970-01-01'`, `-1`, empty strings): counts and averages go silently wrong. `paid_at` of an unpaid order should be `NULL`.
::::

::::deep[Views: MERGE, TEMPTABLE, materialized views and privileges]
A view stores only the query; it's fast when merged into yours and slow when it must be computed in full first. MySQL runs views with two algorithms:

| Algorithm | How it runs | When |
| --- | --- | --- |
| **MERGE** | Merges your query with the view and runs directly on the base table, using indexes | Default when possible |
| **TEMPTABLE** | Computes the view into a temp table, then runs your query | Required with `GROUP BY`, `DISTINCT`, aggregates, `LIMIT`, `UNION` |

Forcing `ALGORITHM=MERGE` only earns warning 1354. A simple view example: `CREATE VIEW simple_bookings AS SELECT book_ref, date(book_date), total_amount FROM bookings`.

MySQL 8.4, a `click` table with 500,000 rows, view `v_click_count` (`GROUP BY user_id`):

| Query | Result |
| --- | --- |
| Simple view `SELECT * FROM v_click_simple WHERE user_id = 42` | MERGE: `ref` on `idx_user`, 25 rows |
| `SELECT * FROM v_click_count WHERE user_id = 42` | A derived table, but the condition is pushed inside: `ref` on `idx_user`, 25 rows |
| JOIN `app_user` (3 users) with `v_click_count` | **Materializes the whole view**: scans 500,000 rows, builds 20,000 groups, 65 ms |
| The same query written directly on `click` | Index lookups for 3 users, 0.05 ms |

A **derived table** is the intermediate result of a subquery in `FROM`. PostgreSQL behaves the same: filtering the view directly takes 0.1 ms; joining 3 authors to a post-count view over 2 million posts aggregates every author, 197–229 ms on PostgreSQL 18.7 (242 ms on PG 16).

:::til[Since MySQL 8.0.22, filters are pushed into views with GROUP BY]{level=senior}
Since MySQL 8.0.22 the optimizer has **derived condition pushdown**. With view `v_click_count` (`GROUP BY user_id`) over 500,000 rows, `SELECT * FROM v_click_count WHERE user_id = 42` still runs `ref` on `idx_user` and reads only 25 rows, because a condition on the grouping column is applied before aggregation. Old books say TEMPTABLE "loses indexes"; that's no longer entirely true.

Conditions on aggregated columns (`cnt > 30`) or coming from a JOIN aren't pushed down. Toggle it with `optimizer_switch='derived_condition_pushdown=on'`.
:::

:::pitfall[A view with GROUP BY that gets joined is computed in full before filtering]{level=senior}
Conditions arriving through a JOIN aren't pushed in, so the database computes the whole view and then joins: MySQL 8.4 takes 65 ms (20,000 groups) vs 0.05 ms written directly; PostgreSQL 18.7 with 2 million posts ~200 ms vs 0.05 ms. Always check `EXPLAIN`, especially for views on views.
:::

A **materialized view** stores its result and must be refreshed. MySQL doesn't have them; PostgreSQL does:

```sql
CREATE MATERIALIZED VIEW mv_post_count AS
SELECT author_id, count(*) AS cnt FROM post GROUP BY author_id;

REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;
-- ERROR: cannot refresh materialized view "public.mv_post_count" concurrently
-- HINT: Create a unique index with no WHERE clause ...
CREATE UNIQUE INDEX ON mv_post_count (author_id);
REFRESH MATERIALIZED VIEW CONCURRENTLY mv_post_count;  -- 0.6–0.8 s on PG 18.7 (417 ms on PG 16), readers not blocked
```

A plain `REFRESH` blocks readers; `CONCURRENTLY` doesn't. Data lags until the next refresh: fine for reports, not for balances. `CONCURRENTLY` is slower because it diffs row by row.

| Use of a view | Note |
| --- | --- |
| Simplifying complex queries | Good for analysts; application code keeps queries in a repository |
| A security layer (HR sees profiles, accounting sees balances) | PostgreSQL runs views with the **owner's** rights by default |
| Backward compatibility | Rename table `user` to `account`, create a `user` view for old code |

- Simple views (one table, no aggregation) are **updatable**; better not to use that, and if you do, add `WITH CHECK OPTION`.
- **Owner's rights:** role `hr` with no rights on table `author` can still read 100,000 rows through a view.
- **`WITH (security_invoker = true)`** (PG 15+): the view checks the caller's rights, so `hr` gets `permission denied`.
- **`security_barrier`**: stops user-written functions from peeking at filtered-out rows.
- **`WITH CHECK OPTION`:** view `v_sg_author` filters `country = 'SG'`; changing an author to `VN` through the view is rejected with `new row violates check option`.
- Choosing a view's privilege mode is a deliberate security decision.
::::

::::deep[Removing spare columns from an old table: expand/contract in six steps]
An old `customer` table has `c1 VARCHAR(200)` holding referral codes and `c5 INT` holding loyalty tiers; turn them into named columns with no downtime. An outline, not fully run on real data. **Expand/contract**: add the new thing alongside, migrate gradually, then drop the old. Why you need dual writes while old and new versions run together in a rolling update is in [Deployment strategies](/en/posts/chien-luoc-deploy-rolling-blue-green-canary).

1. **Expand**: `ALTER TABLE customer ADD COLUMN referral_code VARCHAR(20) NULL, ADD COLUMN loyalty_tier TINYINT NULL, ALGORITHM=INSTANT`.
2. **Dual write**: the new application version writes both `c1` and `referral_code`, still reading `c1`.
3. **Backfill in batches**: `UPDATE customer SET referral_code = c1, loyalty_tier = c5 WHERE id BETWEEN ? AND ? AND referral_code IS NULL`, a few thousand rows per batch, pausing between batches so replicas keep up.
4. **Verify**: the count of mismatched rows is zero; add `NOT NULL` and indexes if needed (PostgreSQL 18: `NOT NULL ... NOT VALID`, then `VALIDATE`).
5. **Switch reads** to the new columns; after one release cycle, stop writing `c1`, `c5`.
6. **Contract**: `DROP COLUMN c1, DROP COLUMN c5` (MySQL 8.0.29+ can do it `INSTANT`).
::::

## 5. Working with AI

**Key idea:** an AI writes syntactically correct migrations fast; it rarely knows how many rows your table has, who holds a long transaction, or which columns the old app still reads.

**Give the AI:** drafting Flyway migrations as expand/contract, generating batched backfill scripts, converting `FLOAT` to `DECIMAL` in entities, listing views with a `GROUP BY` that get joined.

**Check in AI-written code:**

- [ ] Every migration sets `lock_timeout` (PostgreSQL) or `lock_wait_timeout` (MySQL) to about 3 seconds.
- [ ] No `ADD COLUMN` with a volatile default (`gen_random_uuid()`, `uuidv7()`, `now()` on old MySQL) on a large table.
- [ ] PostgreSQL indexes use `CONCURRENTLY` and run outside a transaction.
- [ ] Generated columns that need an index on PostgreSQL 18 say `STORED`, or are replaced by an expression index.
- [ ] No `FLOAT`/`DOUBLE` for money; no MySQL `TIMESTAMP` for dates past 2038.
- [ ] Renames and type changes go through expand/contract, not a single `ALTER ... RENAME`.
- [ ] Every new view comes with the `EXPLAIN` of a real JOIN onto it; permission views have `security_invoker`.

**Sample prompt:**

```text
Write Flyway migrations for PostgreSQL 18: add a referral_code (text) column to an 80-million-row customer table,
backfill it from data->>'referral_code', then make it NOT NULL and index it.
1. Split into expand/contract migrations; say what each one locks and for how long.
2. Every file starts with SET lock_timeout = '3s'; indexes use CREATE INDEX CONCURRENTLY outside a transaction.
3. Backfill in batches of 5,000 rows, resumable and safe to re-run.
4. NOT NULL uses NOT VALID, then VALIDATE CONSTRAINT.
List the risks before writing any file.
```

## 6. Exercises for the AI era

**Key idea:** practise spotting locks, table rewrites and view plans in migrations, not typing `ALTER`.

### Exercise 1: Review a migration the AI wrote

The AI generates a PostgreSQL 18 migration, described as "online, no downtime, runs in a few ms", for a 50-million-row `app_user` table:

```sql
ALTER TABLE app_user ADD COLUMN public_id uuid NOT NULL DEFAULT uuidv7();
ALTER TABLE app_user ADD COLUMN referral_code text GENERATED ALWAYS AS (data->>'referral_code');
CREATE INDEX app_user_referral_idx ON app_user (referral_code);
```

Find the three bugs, say how to prove each one, then fix them.

::::deep[Solution to Exercise 1]
1. `DEFAULT uuidv7()` is volatile: PostgreSQL rewrites the whole table under `ACCESS EXCLUSIVE` (1 million rows already took 1 second; 50 million means minutes of a frozen table). Fix: add the column nullable without a default, set `DEFAULT uuidv7()` for new rows, backfill in batches, then `NOT NULL ... NOT VALID` and `VALIDATE`.
2. The generated column doesn't say `STORED`, so it's virtual on PostgreSQL 18; the following `CREATE INDEX` fails with `indexes on virtual generated columns are not supported`. Fix: drop the generated column and use `CREATE INDEX CONCURRENTLY app_user_referral_idx ON app_user ((data->>'referral_code'))`, or write `STORED` and accept the rewrite.
3. `CREATE INDEX` without `CONCURRENTLY` blocks writes while it builds, and the whole file lacks `SET lock_timeout`. Fix: `CONCURRENTLY` outside a transaction, `lock_timeout = '3s'` at the top of every migration.

Proof: run each statement on a 1-million-row copy with `\timing`, and in another session run `SELECT ... FROM pg_locks` to see the locks held.
::::

### Exercise 2: Choose between a counting view and LATERAL

An admin screen shows 3 authors with their post counts. The AI offers two approaches: (a) JOIN `author` to the view `v_post_count` (`SELECT author_id, count(*) FROM post GROUP BY author_id`); (b) a `CROSS JOIN LATERAL` counting each author separately. With 2 million posts, pick one and justify it with the plan; say when you'd pick a materialized view or a counter column instead of both.

::::deep[Solution to Exercise 2: LATERAL instead of joining the view]
```sql
-- (a) the view is aggregated almost entirely before the join
SELECT a.author_id, v.cnt
FROM author a JOIN v_post_count v USING (author_id)
WHERE a.author_id BETWEEN 90000 AND 90002;
-- PG 16: GroupAggregate (actual rows=90002) <- Index Only Scan on post (actual rows=1800041), 241.796 ms
-- PG 18.7: HashAggregate (actual rows=100000), 197–229 ms

-- (b) count per author with LATERAL
SELECT a.author_id, c.cnt
FROM author a
CROSS JOIN LATERAL (
  SELECT count(*) AS cnt FROM post p WHERE p.author_id = a.author_id
) c
WHERE a.author_id BETWEEN 90000 AND 90002;
-- Nested Loop -> Aggregate (loops=3) -> Index Only Scan on post (rows=20, loops=3)
-- PG 16: 1.049 ms; PG 18.7: 0.052 ms
```

Pick (b). The `author_id BETWEEN ...` condition is on `author`, so the planner can't push it into the view's `GROUP BY` and must aggregate every author. `LATERAL` (or a correlated subquery in `SELECT`) turns it into 3 lookups on the `post (author_id)` index.

On MySQL 8.4 the equivalent is writing the query directly on `click` with `GROUP BY` after the JOIN (0.05 ms vs 65 ms). If you need counts for many authors at once, a denormalized counter column from [part 1](/en/posts/quy-trinh-data-modeling-va-table-template) or a materialized view fits better.
::::

### Exercise 3: Read an incident during a deploy

At 14:02 a deploy runs the migration `ALTER TABLE orders ADD COLUMN note text`. From 14:02 to 14:12 the order API's p99 goes from 40 ms to 30 seconds, the connection pool is exhausted, database CPU is only 5%. `pg_stat_activity` shows an `ALTER TABLE` session with `wait_event = relation`, more than 400 `SELECT` sessions also waiting, and a report session `idle in transaction` since 13:55. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** the ALTER isn't slow. It needs `ACCESS EXCLUSIVE` and waits for the report session, which holds a read lock on `orders` (its transaction has been open since 13:55). Every new `SELECT` queues **behind** the ALTER in the lock queue, so the whole table freezes; CPU is low because everyone is waiting.
- **Next 15 minutes:** cancel the ALTER (`pg_cancel_backend`) so the queue drains immediately; then end the `idle in transaction` session (`pg_terminate_backend`) after telling whoever ran the report.
- **Root fix:** every migration gets `SET lock_timeout = '3s'` and the deploy tool retries; set `idle_in_transaction_session_timeout` for the reporting role; run reports on a replica. On MySQL the equivalents are `lock_wait_timeout` and `Waiting for table metadata lock` in `SHOW PROCESSLIST`.
::::

## Remember

- [ ] Explain why spare columns `c1..c6` once made sense and are now an anti-pattern.
- [ ] Choose JSON or a real column, and index JSON fields on both databases (mind PostgreSQL 18's VIRTUAL columns).
- [ ] Know why an "online" ALTER can still freeze a table and how `lock_timeout` prevents it.
- [ ] Pick the right types for money and time; avoid the `TIMESTAMP`/`DATETIME` mix-up.
- [ ] Know when a view can use an index and when it's computed in full; know the privilege trap and `security_invoker`.
- [ ] Review AI-written migrations with the section 5 checklist: locks, table rewrites, `CONCURRENTLY`.

## References

- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html): virtual generated columns by default, `uuidv7()`, `NOT NULL ... NOT VALID`, `jsonb` null casts.
- [PostgreSQL 18: Generated columns](https://www.postgresql.org/docs/18/ddl-generated-columns.html)
- [PostgreSQL 18: ALTER TABLE](https://www.postgresql.org/docs/18/sql-altertable.html)
- [MySQL 9.7: Online DDL operations](https://dev.mysql.com/doc/refman/9.7/en/innodb-online-ddl-operations.html)
- [MySQL Releases: LTS and Innovation](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html): 8.4 and 9.7 are the two LTS series.

## Useful phrases for interviews

- "Spare columns made sense when adding a column locked the table; with instant DDL I'd just add a properly named column through a migration."
- "Sparse attributes go into the JSON column; anything we filter on becomes a real, typed column."
- "I index the JSON path with a generated column in MySQL, or an expression or GIN index in Postgres, since virtual generated columns there can't be indexed."
- "Even online DDL needs a brief metadata lock, so I set a short lock timeout and retry instead of letting traffic queue up."
- "Money goes into DECIMAL or integer minor units, never floating point."
- "In MySQL it's TIMESTAMP, not DATETIME, that's converted with the session time zone, and TIMESTAMP stops at 2038."
- "A view with GROUP BY that gets joined is materialized in full, so I always check the plan of queries on views."
- "In Postgres a view runs with the owner's privileges unless it's created with security_invoker."
