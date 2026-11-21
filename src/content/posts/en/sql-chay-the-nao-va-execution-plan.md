---
title: "How SQL runs and how to read a PostgreSQL execution plan"
description: "How a query moves through the parser, planner and executor; the logical order of clauses; EXPLAIN ANALYZE and BUFFERS; scan types; reading cost, rows and loops; finding slow queries with pg_stat_statements."
date: 2026-11-18
area: database
level: mid
kind: concept
series: backend-advanced
tags: [execution-plan, explain-analyze, query-planner, index-only-scan, bitmap-scan, pg-stat-statements]
---

> **Query optimization** series: **1. How SQL runs and reading execution plans** · [2. PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) · [3. Join algorithms and partitioning](/en/posts/join-algorithm-va-partition)

The same correct query can take 0.5 ms or 900 ms depending on **how the database decides to run it**, and that decision lives in the execution plan. By the end you'll be able to read a PostgreSQL plan, find its most expensive node and tell which production queries are worth optimizing. Background reading: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) (B+trees, clustered vs secondary, composite, covering, sargable predicates, MySQL's `EXPLAIN`); that post uses MySQL, this series uses **PostgreSQL 16**.

:::summary
- The planner picks the cheapest plan based on **row estimates** from statistics. Stale statistics, bad plan.
- Logical order: FROM → ON → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. The plan is the physical order.
- `EXPLAIN` only estimates; `EXPLAIN (ANALYZE, BUFFERS)` **really runs** the statement, `DELETE` included.
- Four scan types: Seq (most of the table), Index (few rows), Index Only (skips the table if vacuumed), Bitmap (a medium number of rows).
- Read a plan inside out. Trap #1: `actual time` and `rows` are for **one** loop; multiply by `loops`.
- Estimated `rows` more than 10× off the actual count is the most important signal.
- Pick queries to optimize by **total time** (`pg_stat_statements`), not by the slowest single run.

**Picture it:** the planner is a maps app: it picks a route from stored traffic data (statistics), and the execution plan is the route it chose. Old traffic data sends you into a jam.
:::

::::sheet
### Where a SQL statement goes
A statement passes the parser, the analyzer, then the **planner**: it picks the cheapest way to run it based on **statistics** (estimated row counts). The planner decides fast or slow.

```mermaid
flowchart TD
  C["Client, via a connection pool"] --> P["Parser: syntax"]
  P --> A["Analyzer: tables, columns, views"]
  A --> O["Planner: scores plans"]
  O --> E["Executor: runs the plan tree"]
  E --> B["Buffers: shared_buffers, disk"]
```

### Logical clause order
Logically `FROM` runs first and `SELECT` near the end; the plan is the **physical order**, which the planner may change as long as results match.

- FROM → ON → WHERE → GROUP BY → HAVING
- → SELECT → DISTINCT → ORDER BY → LIMIT
- A `SELECT` alias can't be used in `WHERE`
- Filter rows in `WHERE`, filter groups in `HAVING`

### EXPLAIN and scan types
`EXPLAIN` only estimates; **`EXPLAIN (ANALYZE, BUFFERS)`** really runs it, even a `DELETE`. A Seq Scan isn't bad when you need most of the table.

| Scan | Good when |
| --- | --- |
| Seq Scan | Most of the table, small tables |
| Index Scan | Few rows, index order needed |
| Index Only Scan | Covering index, table vacuumed |
| Bitmap Heap Scan | A medium number of rows |

### Reading a plan
Read it inside out. `actual time` and `rows` are for **one loop**: multiply by `loops` before comparing.

```text
Index Scan on tickets
  (actual time=0.031..0.032
   rows=1 loops=37)
-- real: 0.032 × 37 ≈ 1.2 ms
```

### Picking queries to tune
Rank by **total time** in `pg_stat_statements`: a 20 ms query run 5,000 times a minute beats a 2-second query run once a day.

| When estimates are off | Fix |
| --- | --- |
| Right after a big import | `ANALYZE` to stop the bleeding |
| Correlated columns | `CREATE STATISTICS` |
| The data is the cause | Fix the data or query |

### Remember
- Estimated `rows` off by over 10× is signal number one.
- Stale statistics, bad plans: `ANALYZE` at the end of load jobs.
- High `Heap Fetches` in an Index Only Scan: VACUUM is behind.
- Tune directly (query, index) first, indirectly later.
### Interview points
- EXPLAIN vs EXPLAIN ANALYZE? → Estimate vs a real run with measurements.
- Is a Seq Scan always bad? → No, cheapest when you need most rows.
- Turn off `enable_seqscan` to force indexes? → No, fix statistics or data.
### Common mistakes
- `EXPLAIN ANALYZE DELETE` really deletes: wrap it in `BEGIN` ... `ROLLBACK`.
- Forgetting `loops`: "0.01 ms" × 100,000 loops is 1 second.
- Trusting ORM SQL without its plan, like `lower(email)` skipping the index.
::::

::::lab
**Task:** Write the monthly statement `GET /accounts/{id}/statement?month=2026-10` (Phase 1, `wallet-service`), then read its `EXPLAIN ANALYZE`.

**Write yourself:** the SQL, the endpoint, notes on each plan · **Agent may help with:** the seed, the plan printer.

1. Write the query joining `ledger_entry` with `transfer`: filter on `account_id`, `created_at` in `[start of month, start of next month)` Vietnam time, `status = 'COMPLETED'`, `GROUP BY` day.
2. Call the endpoint for account 1: it must return 31 days.
3. `EXPLAIN (ANALYZE, BUFFERS)` account 42 (86 rows) and account 1 (9 740 rows): note scan type, join, estimated and actual rows.
4. On the same connection `SET random_page_cost = 1.1`, EXPLAIN account 1 again; time each variant (median).

### What you should see
```text
GET /accounts/1/statement?month=2026-10 -> [{"day":"2026-10-01","entries":283,"net":-14835.00},...
account 42:  Nested Loop  (cost=5.94..1043.29 rows=84 width=9) (actual time=0.100..1.832 rows=84 loops=1)
account 1:   Parallel Hash Join  (cost=9153.69..17233.37 rows=3834 width=9) (actual time=199.001..247.809 rows=2922 loops=3)
               ->  Parallel Seq Scan on transfer t  (cost=0.00..7278.72 rows=204218 width=8) (actual time=0.029..96.411 rows=163340 loops=3)
account 1, random_page_cost = 1.1:  Nested Loop  (cost=172.26..10859.21 rows=3834 width=9) (actual time=1.280..34.772 rows=2922 loops=3)
               ->  Index Scan using transfer_pkey on transfer t  (cost=0.42..1.15 rows=1 width=8) (actual time=0.005..0.005 rows=1 loops=9740)
statement account 1   range 178.14 ms | range + random_page_cost = 1.1  42.45 ms
```

### Break it
Filter with `(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN ...`: `Index Cond` keeps only `account_id = 1`, `Rows Removed by Filter: 30087`, the planner expects 204 rows instead of 3247, 42.45 ms becomes 104.39 ms. Also: turn autovacuum off, bulk insert 100 000 transfers for account 7, query before `ANALYZE`: it expects `rows=95`, gets 100127, Nested Loop (222.66 ms); after `ANALYZE` it is a Hash Join (154.78 ms).

### Questions the agent asks you
- Why does account 42 get a Nested Loop and account 1 a Hash Join?
- What does lowering `random_page_cost` tell the planner?
- If you must filter by day, how do you keep the index?
::::

## 1. Two ways to optimize a query

**Key idea:** direct optimization changes the query or the indexes; indirect optimization changes the data or the way it's accessed. Always try direct first.

The indirect route includes archiving old data, denormalizing, partitioning, caching, read replicas and defragmenting (`VACUUM`, `OPTIMIZE TABLE`).

:::tradeoff[Optimize directly first, indirectly second]{level=mid}
- **Direct** (rewrite the query, add an index): small scope, easy to measure, easy to roll back, usually a single migration. The cost: every index slows down writes and takes space.
- **Indirect** (archive, partition, cache, replicas): works when the sheer volume of data is the problem. The cost: it changes the architecture, adds moving parts to operate and usually brings a data-consistency problem with it.
- Rule: try the direct route first and measure with `EXPLAIN ANALYZE`. Only climb to the indirect route when the plan is already good and it's still slow because there's too much data or too much load.
:::

## 2. The path a query takes

**Key idea:** a query goes connection → parser → analyzer/rewriter → planner → executor → storage. The planner is where fast or slow gets decided.

```mermaid
flowchart LR
  C["Client / JDBC"] --> N["Connection<br/>protocol, auth"]
  N --> P["Parser<br/>text → parse tree"]
  P --> A["Analyzer + Rewriter<br/>check tables/columns, expand views"]
  A --> O["Planner<br/>generate and score plans"]
  O --> E["Executor<br/>run the plan tree"]
  E --> S["Access methods<br/>heap, B-tree, GIN"]
  S --> B["Buffer manager<br/>shared_buffers ↔ disk"]
  E -.-> T["Transaction / lock<br/>MVCC, WAL"]
```

1. **Connection**: PostgreSQL forks a **process** per connection, so opening one is expensive. That's why you always pool (HikariCP in Spring Boot, PgBouncer on the database side).
2. The **parser** checks syntax and produces a parse tree. The **analyzer/rewriter** looks up the catalog to make sure tables, columns and types exist, replaces views with their definitions and applies row-level security.
3. The **planner** enumerates ways to run the query (which scan, which join order, which algorithm), estimates the cost of each from **statistics** and picks the cheapest. You never see the rejected plans.
4. The **executor** runs the plan tree in a "pull" fashion: a parent node asks its children for rows.
5. **Access methods and the buffer manager** read 8 KB pages from `shared_buffers` (PostgreSQL's own cache), falling back to the OS/disk. Writes go through the WAL (a log written before the data itself); MVCC (keeping several versions of a row) and the lock manager keep things ACID.

The difference that matters when reading plans:

- PostgreSQL stores a table as an unordered **heap**, and every index points into the heap by row address (TID).
- InnoDB stores the table **inside the clustered index on the PK**, and secondary indexes hold the PK value.

::::deep[MySQL: server layer, storage engine and the removed query cache]
MySQL follows the same idea but separates the **server layer** (connector → parser → preprocessor → optimizer → executor) from the **storage engine** (InnoDB and others).

:::pitfall[MySQL 8.0 removed the query cache entirely]{level=mid}
Many older MySQL architecture diagrams show a "query cache" step before the parser: if the exact same SQL text had run before, the stored result came back.

- It was deprecated in 5.7.20 and **removed in MySQL 8.0**.
- Why: every write to a table invalidated that table's cached results, and its global mutex became a bottleneck on multi-core machines.
- Don't say in an interview that "MySQL caches query results for you". What MySQL still caches is **data pages** in the buffer pool.
- Result caching belongs in the application (Redis, Caffeine) with an explicit invalidation strategy.
:::
::::

## 3. The logical order of clauses

**Key idea:** logically, `FROM` runs first and `SELECT` almost last. This isn't the physical order: the planner may reorder things as long as the result is identical.

```mermaid
flowchart LR
  F["FROM / JOIN"] --> ON["ON"] --> W["WHERE"] --> G["GROUP BY"] --> H["HAVING"] --> S["SELECT"] --> D["DISTINCT"] --> O["ORDER BY"] --> L["LIMIT"]
```

- An alias defined in `SELECT` **can't be used in `WHERE`**, because `SELECT` hasn't run yet; it can be used in `ORDER BY`.
- `WHERE` filters rows before grouping, `HAVING` filters groups after grouping.
- `LIMIT` runs last, so `ORDER BY ... LIMIT 10` still needs the rows in order before it can cut.

The planner may push predicates down into the scan, reorder joins, or use an index to skip a sort. The execution plan is the physical order.

:::pitfall[Row filters placed in HAVING make the database group rows it will throw away]{level=junior}
`SELECT book_ref, count(*) FROM tickets GROUP BY book_ref HAVING book_ref LIKE 'A%'` returns the right answer. But logically all 3.1 million tickets get grouped before most groups are discarded.

PostgreSQL usually pushes a condition that contains no aggregate down by itself, but not every database does that for every query. Conditions on plain columns belong in `WHERE`; `HAVING` is for conditions on aggregates, such as `count(*) > 3`.
:::

## 4. How the planner chooses

**Key idea:** PostgreSQL has a cost-based optimizer: cost = unit cost × quantity. The quantities (how many rows each step returns) come from statistics, so wrong statistics mean a wrong plan.

Unit costs are abstract units:

| Setting | Default | Meaning |
| --- | --- | --- |
| `seq_page_cost` | 1 | read one page sequentially |
| `random_page_cost` | 4 | read one page randomly |
| `cpu_tuple_cost` | 0.01 | process one row (plus a few smaller CPU costs) |

Statistics are collected by `ANALYZE` (or autovacuum, the automatic cleanup process) into `pg_stats`:

- `n_distinct`: the number of distinct values.
- MCV: the most common values and their frequencies.
- Histogram: the distribution of the remaining values.
- `correlation`: how closely the physical row order follows the value order.

:::pitfall[Stale statistics make the planner pick bad plans]{level=mid}
After importing millions of rows or deleting in bulk, autovacuum may not have run `ANALYZE` yet. The planner believes the table has 1,000 rows when it actually has 5 million, and picks a nested loop (for each row on one side, one lookup on the other) that runs millions of iterations.

The symptom: estimated `rows=` off from the actual count by tens or hundreds of times. The fix:

- Run `ANALYZE table_name` at the end of every large load job.
- Raise the statistics target (`ALTER TABLE ... ALTER COLUMN ... SET STATISTICS 1000`) for skewed columns.
- Use `CREATE STATISTICS` when two columns are correlated (say `city` and `zip_code`), because by default the planner treats columns as independent and multiplies their selectivities.
:::

::::deep[Reading correlation in pg_stats, and lowering random_page_cost on SSDs]
```sql
SELECT attname, n_distinct, correlation FROM pg_stats
WHERE tablename = 'bookings0' AND attname = 'book_date';
-- n_distinct = -1 (every value distinct), correlation ≈ -0.007
```

A `correlation` near 0 means rows with neighbouring `book_date` values are scattered across the disk, so following the index jumps between pages constantly. That's why, in [part 2](/en/posts/explain-analyze-postgres-thuc-hanh), a query over a whole year of data picks a Seq Scan.

:::tradeoff[Lowering random_page_cost on SSDs]{level=senior}
- The default `random_page_cost = 4` assumes a random read costs four times a sequential one, which fits spinning disks. On SSD/NVMe, and when the hot data sits in RAM, many systems use **1.1–1.5**.
- Upside: the planner is willing to use an index scan for medium-sized ranges instead of a seq scan.
- Downside: set too low while data isn't cached, and the planner picks the index for large ranges; in part 2, forcing an index scan over 94% of the table was about **7.5 times slower** than the seq scan.
- Change it at database or role level and re-measure the main queries before and after. Don't change planner settings to "fix" a single query.
:::
::::

## 5. EXPLAIN and its options

**Key idea:** `EXPLAIN` only prints the expected plan; add `ANALYZE` and the statement really runs and reports real numbers; add `BUFFERS` and you see how many pages came from cache and how many from disk.

```sql
EXPLAIN SELECT ...;                                 -- estimates only, does not run the query
EXPLAIN (ANALYZE) SELECT ...;                       -- runs it, adds real time, rows and loops
EXPLAIN (ANALYZE, BUFFERS) SELECT ...;              -- adds pages read from cache (hit) and from OS/disk (read)
EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ...; -- named fields, feed it to a tool such as explain.dalibo.com
```

- `FORMAT YAML/JSON` is friendlier for beginners because every number has a field name (`Startup Cost`, `Plan Rows`, `Actual Loops`...).
- Since PostgreSQL 18, `EXPLAIN ANALYZE` includes `BUFFERS` by default.
- For plans over millions of rows, `TIMING OFF` cuts the clock overhead while keeping row counts.

Every plan in this post is real output from my own run in Docker on a simulated airline dataset: 2.1 million `bookings`, 3.1 million `tickets` (the setup script is in [part 2](/en/posts/explain-analyze-postgres-thuc-hanh)). Your timings will differ; the ratios between the options are what's worth remembering.

:::pitfall[EXPLAIN ANALYZE really executes the statement, UPDATE and DELETE included]{level=mid}
`EXPLAIN ANALYZE DELETE FROM bookings WHERE book_date < '2017-01-01'` **deletes real data**. To see the actual plan of a write without changing anything, wrap it in a transaction:

```sql
BEGIN;
EXPLAIN (ANALYZE, BUFFERS) DELETE FROM bookings WHERE book_date < '2017-01-01';
ROLLBACK;
```

Even with the rollback, the statement holds its locks while it runs, generates WAL and dead tuples (dead rows waiting for cleanup), and fires triggers. In production, do it on a copy of the data or off-peak.
:::

::::deep[Prepared statements and generic plans: a query that suddenly slows down with no change]
:::til[A prepared statement can switch to a generic plan after five executions]{level=senior}
- The PostgreSQL JDBC driver turns a `PreparedStatement` into a server-side prepared statement after `prepareThreshold` executions (default 5).
- On the server, after five custom plans (planned for the specific parameter values), PostgreSQL may switch to a **generic plan** shared by all values if its average cost doesn't look worse.
- With skewed data (one `status` covering 95% of the table), the generic plan can be a disaster for the common value.
- The symptom: a query that was fast at first suddenly gets slow although nobody changed anything.
- Check with `PREPARE` + `EXPLAIN EXECUTE`. Fix with `plan_cache_mode = force_custom_plan` for the affected role or session.
:::
::::

## 6. Scan types

**Key idea:** a scan is how rows are fetched from one table. For most of the table a Seq Scan is cheapest, for few rows an Index Scan, for a medium number a Bitmap scan; an Index Only Scan skips the table but depends on VACUUM.

| Scan type | What it does | Good when | Cost |
| --- | --- | --- | --- |
| Seq Scan / Parallel Seq Scan | reads every page in physical order and tests each row; big tables are split across workers | you need most of the table, or it's small | reads the whole table even for one row |
| Index Scan | walks down the B-tree, then for **each** matching entry jumps to the heap for the row | few rows, or index order is needed | one random read per row |
| Index Only Scan | answers from the index when it holds every column needed | covering index on a vacuumed table | still reads the heap for pages not all-visible |
| Bitmap Index Scan + Bitmap Heap Scan | marks heap pages that may hold matches in a bitmap, then reads them **in physical order**, each once | a medium number of rows, combining indexes (`BitmapAnd`/`BitmapOr`) | index order is lost, an `ORDER BY` needs a sort on top |

Measurements on the airline dataset:

- **Seq Scan** looking up one ticket with no index: almost 30,000 pages, 3.1 million rows thrown away, 98 ms.
- **Index Scan** for the same lookup: 4 pages (three B-tree levels plus one heap page), about 0.5 ms.
- **Bitmap Heap Scan** fetching the 5,404 bookings of one day: 4,458 heap pages, 17 ms.

A seq scan isn't bad per se: it reads sequentially and never bounces between an index and the table. In a plan, tell `Index Cond` (used to navigate the index) apart from `Filter` (checked after the row has been fetched).

An Index Only Scan has a hidden condition. PostgreSQL indexes carry no MVCC information, so the executor checks the **visibility map** (a map of pages whose rows are visible to every transaction, called all-visible). For pages that aren't all-visible it still reads the heap, counted as `Heap Fetches`.

:::pitfall[An Index Only Scan still reads the heap when the visibility map is out of date]{level=senior}
Seeing `Index Only Scan` doesn't mean the table wasn't touched; look at `Heap Fetches`.

- Experiment on `bookings0`: the very same plan read 1,820 pages right after 5,404 rows were updated, and only 58 pages after `VACUUM` (almost 10 times faster).
- `VACUUM` is what marks pages all-visible.
- For a write-heavy table that relies on a covering index, tune autovacuum for that table: a smaller `autovacuum_vacuum_scale_factor`; PostgreSQL 13+ adds `autovacuum_vacuum_insert_scale_factor` for insert-mostly tables.
:::

::::deep[Real output of the four scan types, Recheck Cond and lossy bitmaps]
**Seq Scan**: looking up one ticket in a table with no index. 1,033,333 rows discarded × 3 processes = 3.1 million rows.

```text
Gather  (cost=1000.00..46777.93 rows=1 width=46) (actual time=97.307..97.876 rows=0 loops=1)
  Workers Launched: 2
  Buffers: shared hit=2080 read=27552
  ->  Parallel Seq Scan on tickets0  (cost=0.00..45777.83 rows=1 width=46) (actual time=93.640..93.640 rows=0 loops=3)
        Filter: (ticket_no = '0005435703703'::bpchar)
        Rows Removed by Filter: 1033333
```

**Index Scan**: four pages instead of 30,000.

```text
Index Scan using tickets0_ticket_no_idx on tickets0  (cost=0.43..8.45 rows=1 width=46) (actual time=0.517..0.518 rows=1 loops=1)
  Index Cond: (ticket_no = '0005434508964'::bpchar)
  Buffers: shared hit=1 read=3
```

**Index Only Scan**: update the 5,404 rows of one day and run the same query before and after `VACUUM`.

```text
-- Right after the UPDATE
Index Only Scan using bookings0_date_ref_amount on bookings0 (actual time=0.016..2.334 rows=881 loops=1)
  Heap Fetches: 1762
  Buffers: shared hit=1820
-- After VACUUM bookings0
Index Only Scan using bookings0_date_ref_amount on bookings0 (actual time=0.015..0.242 rows=881 loops=1)
  Heap Fetches: 0
  Buffers: shared hit=58
```

**Bitmap Index Scan + Bitmap Heap Scan**: random I/O becomes nearly sequential.

```text
Bitmap Heap Scan on bookings0  (actual time=0.608..17.179 rows=5404 loops=1)
  Recheck Cond: ((book_date >= '2017-03-01') AND (book_date < '2017-03-02'))
  Heap Blocks: exact=4458
  ->  Bitmap Index Scan on bookings0_book_date_idx  (actual time=0.330..0.330 rows=5404 loops=1)
```

`Recheck Cond` is there because when the bitmap outgrows `work_mem` (the memory for each sort/hash operation) it becomes **lossy**, remembering pages rather than rows (`Heap Blocks: lossy=...`), so the condition must be re-checked.
::::

## 7. Reading an execution plan

**Key idea:** a plan is a tree; the most deeply indented node runs first and feeds rows to its parent. Read it inside out, and always multiply `actual time` by `loops` before deciding which node is the most expensive.

For each node, ask three questions: how does it get its data, how many rows were estimated, how many came back.

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT b.book_ref, t.ticket_no
FROM bookings b JOIN tickets t ON t.book_ref = b.book_ref
WHERE b.book_date >= '2017-03-01 10:00' AND b.book_date < '2017-03-01 10:10';
```

```text
Gather  (cost=1000.43..27693.57 rows=53 width=21) (actual time=1.280..54.726 rows=50 loops=1)
  Workers Launched: 2
  Buffers: shared hit=132 read=13394
  ->  Nested Loop  (cost=0.43..26688.27 rows=22 width=21) (actual time=5.045..48.992 rows=17 loops=3)
        ->  Parallel Seq Scan on bookings b  (cost=0.00..26501.00 rows=15 width=7) (actual time=4.967..48.562 rows=12 loops=3)
              Filter: ((book_date >= '2017-03-01 10:00') AND (book_date < '2017-03-01 10:10'))
              Rows Removed by Filter: 699988
              Buffers: shared hit=74 read=13302
        ->  Index Scan using tickets_book_ref_idx on tickets t  (cost=0.43..12.46 rows=2 width=21) (actual time=0.031..0.032 rows=1 loops=37)
              Index Cond: (book_ref = b.book_ref)
              Buffers: shared hit=58 read=92
Execution Time: 54.745 ms
```

1. `Parallel Seq Scan on bookings`: three processes (`loops=3`), each discarding ~700,000 rows to find ~12, accounting for nearly all of the 13,400 pages. `bookings` has no index on `book_date`.
2. `Index Scan on tickets` runs **37 times**, ~0.03 ms each, thanks to the index on `tickets.book_ref`.
3. `Nested Loop` combines both sides, and `Gather` collects the workers' output.

Conclusion: an index on `bookings(book_date)` is what would help; the `tickets` side is fine.

:::pitfall[actual time and rows in a plan are per loop, not totals]{level=mid}
A node showing `Index Scan ... (actual time=0.031..0.032 rows=1 loops=37)` doesn't cost 0.032 ms; it costs about 0.032 × 37 ≈ 1.2 ms and returns about 37 rows in total, not 1.

- Inside a nested loop with `loops=100000`, a harmless-looking "0.01 ms" is really one second.
- For parallel nodes, `loops` counts the leader and the workers.
- When hunting for the most expensive node, always multiply `actual time` by `loops` (explain.dalibo.com does the multiplication for you).
:::

A checklist for reading a plan:

1. Which node is most expensive once you multiply by `loops`?
2. How far is the estimated `rows` from the actual count? More than 10× at a low node usually explains why the nodes above picked the wrong algorithm.
3. Which condition sits in `Filter` when it should be in `Index Cond`?
4. Is there a Sort/Hash with `temp written`, or a large `Heap Fetches`?
5. Is the second run much faster (`read` turned into `hit`)? If so, the real question is whether the hot data fits in RAM.

::::deep[Reference table: what each field in a plan means]
| Field | Meaning |
| --- | --- |
| `cost=0.43..8.45` | Startup cost (before the first row; a Sort has a high one) .. total cost, **including child nodes** |
| estimated `rows=` / `width=` | Expected rows per execution / average row size in bytes |
| `actual time=a..b` | ms to the first row .. to the last row, **per loop** |
| actual `rows=`, `loops=` | Average rows per loop / how many times the node ran |
| `Rows Removed by Filter` | Rows read and then dropped: wasted reads, a candidate for an index |
| `shared hit` / `read` | Pages served from `shared_buffers` / pages read from the OS or disk |
| `temp read/written` | A Sort or Hash exceeded `work_mem` and spilled to disk |
::::

## 8. Finding the queries worth optimizing

**Key idea:** rank by **total time**, not by the slowest single run. A query that runs 5,000 times a minute at 20 ms deserves more attention than one that runs once a day at 2 seconds.

`pg_stat_statements` aggregates statistics per normalized statement (constants become `$1`):

```sql
-- postgresql.conf: shared_preload_libraries = 'pg_stat_statements' (restart required)
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;

SELECT left(query, 60) AS query, calls,
       round(total_exec_time::numeric, 1) AS total_ms,
       round(mean_exec_time::numeric, 2)  AS mean_ms,
       rows, shared_blks_read
FROM pg_stat_statements
ORDER BY total_exec_time DESC
LIMIT 10;
```

:::pitfall[Don't trust ORM-generated SQL until you've seen its plan]{level=mid}
Three Spring Data JPA examples:

- `findByEmailIgnoreCase` generates `lower(email) = lower(?)`, which can't use a plain index on `email`. Fix it with an expression index on `lower(email)` or the `citext` type.
- `@ManyToOne(fetch = EAGER)` drags in extra joins.
- `Page<T>` runs an extra `count(*)` for every page. `Slice<T>` drops the count query.

How to work: turn on SQL logging in dev (the `org.hibernate.SQL` logger), grab the real SQL with real parameters, run `EXPLAIN (ANALYZE, BUFFERS)` on production-sized data, and add a test that counts queries for the important flows.
:::

::::deep[Other sources for slow queries: logs, auto_explain, MySQL, Hibernate]
- `log_min_duration_statement = 500ms` logs slow statements with their parameters.
- The `auto_explain` extension logs the **plan** of slow statements. Valuable, because the plan during an incident may differ from the one you get when re-running later.
- MySQL has the slow query log and `sys.statements_with_runtimes_in_95th_percentile`.
- On the application side: APM/tracing, `hibernate.generate_statistics`, `hibernate.session.events.log.LOG_QUERIES_SLOWER_THAN_MS`, or datasource-proxy to count queries per request.
::::

## 9. Case study: an API that slowed down after a data import

**Key idea:** when a query suddenly slows down after a data load with no deploy, suspect stale statistics first. `ANALYZE` to stop the bleeding, then fix the data so the problem doesn't come back.

**Context** (an illustrative scenario based on a common kind of incident). The "customer booking history" API had a p95 of about 40 ms (95% of requests were faster than that). After importing 3 million bookings from a legacy system, p95 went to 2.5 seconds; there had been no deploy. Constraints: no downtime, fix it the same day.

**Investigation.**

- `pg_stat_statements` put `... WHERE t.passenger_id = $1 ORDER BY b.book_date DESC LIMIT 20` on top by total time, with the mean up from 3 ms to 1,800 ms.
- The plan captured by `auto_explain`: the `tickets` node estimated `rows=1` but returned `rows=48000`. The legacy system wrote `'0000 000000'` for every passenger without an ID document.
- Believing there was one row, the planner chose a nested loop followed by a sort; in reality that was 48,000 iterations.
- `pg_stat_user_tables.last_autoanalyze` for `tickets` predated the import.

**Options and decision.** Forcing a plan (disabling nested loops, hints) works instantly but affects every other query and hides a data problem. A new index might not even be chosen while the estimate is still wrong. The team:

1. Ran `ANALYZE tickets` right away (a few seconds, doesn't block writes) to stop the bleeding.
2. Shipped a migration turning the placeholder into `NULL`.
3. Added `ANALYZE` to the end of the import job.
4. Added an alert when the `mean_exec_time` of a top query triples compared with the previous week.

:::tradeoff[Fix statistics, force a plan, or fix the data when the planner misestimates]{level=senior}
- **`ANALYZE`**: cheap and safe, the first reflex when estimated `rows` is far from actual after a bulk load. It can't fix misestimates caused by correlated columns or extreme skew.
- **`CREATE STATISTICS` / a higher statistics target**: fixes estimates for correlated or skewed columns; `ANALYZE` gets a bit slower.
- **Forcing a plan** (`enable_nestloop = off`, `pg_hint_plan`, MySQL hints): a temporary painkiller that turns into tech debt once the data changes.
- **Fixing the data or the query** (drop placeholders, give "hot" values their own path): the most work, but the only way to make sure the problem doesn't come back.
:::

## Exercises

### Exercise 1: Read the nested loop plan

**Task:** using the plan in section 7, which node is the most expensive, what is the total time of `Index Scan on tickets`, and how would the plan most likely change after adding an index on `bookings(book_date)`?

::::deep[Solution to Exercise 1]
- The most expensive node is `Parallel Seq Scan on bookings` (~48.5 ms per process, 13,302 pages).
- `Index Scan on tickets` costs about 0.032 × 37 ≈ 1.2 ms.
- With an index on `book_date`, the `bookings` side becomes an Index Scan over a few pages for ~37 rows, `Gather` disappears because parallelism isn't needed, and the total drops below 1 ms.
- The `tickets` side stays an Index Scan inside the nested loop.
::::

### Exercise 2: Optimize one query in your own project

**Task (the course homework, paraphrased):** pick a real query from your project, optimize it, present the solution and explain why it's faster.

::::deep[Solution to Exercise 2: a template]
1. The SQL, its real parameters and how often it's called.
2. The plan before the change, marking the most expensive node and any misestimate.
3. A hypothesis: missing index, non-sargable predicate (a condition that can't use an index), bad estimate, sort spilling to disk.
4. One change at a time.
5. The plan after the change with the same parameters, comparing `Execution Time` and `Buffers`.
6. The cost: index size, write speed, whether other queries changed plans.
::::

## Remember

- Can you list the stages a query passes through, and what the planner relies on to choose a plan?
- Can you explain why a `SELECT` alias can't be used in `WHERE`, and why the physical plan may still differ from the logical order?
- Do you know when the planner picks Seq Scan, Index Scan, Index Only Scan or Bitmap Heap Scan, and why high `Heap Fetches` points to missing VACUUM?
- Can you read a plan: find the most expensive node after multiplying by `loops`, and compare estimated with actual `rows`?
- Do you know the first reflex when a query slows down after an import, and why not to force a plan?

## Interview questions

### Junior

:::interview[What's the difference between EXPLAIN and EXPLAIN ANALYZE?]{level=junior}
**`EXPLAIN` only prints the expected plan and estimated costs without running the statement; `EXPLAIN ANALYZE` really runs it.**

`EXPLAIN ANALYZE` adds real time, row counts and loop counts, so writes must be wrapped in `BEGIN ... ROLLBACK`. Add `BUFFERS` to see pages read from cache versus disk.
:::

:::interview[Why can't you use a SELECT alias in WHERE?]{level=junior}
**Because in the logical order `WHERE` is evaluated before `SELECT`, so the alias doesn't exist yet.**

The logical order is FROM/JOIN → ON → WHERE → GROUP BY → HAVING → SELECT → DISTINCT → ORDER BY → LIMIT. `ORDER BY` comes after `SELECT`, so it can use the alias. The physical plan may differ from this order as long as the result is the same.
:::

:::interview[Is a Seq Scan always a bad sign?]{level=junior}
**No. When you need most of the table, or the table is small, reading sequentially beats walking an index and jumping randomly into the table.**

It's worrying when a Seq Scan on a large table returns very few rows compared with `Rows Removed by Filter`.
:::

### Mid

:::interview[How do Index Scan, Index Only Scan and Bitmap Heap Scan differ?]{level=mid}
**They differ in how they touch the table: row by row, not at all, or grouped by page.**

- An Index Scan walks the index and fetches each row from the heap in index order; good for few rows or when order is needed.
- An Index Only Scan answers from the index and reads the heap only for pages not marked all-visible.
- A bitmap scan collects the pages to read into a bitmap and reads them in physical order; good for a medium number of rows and able to combine indexes, but it loses ordering.
:::

:::interview[What do cost=0.43..8.45 and actual time=0.5..0.6 rows=1 loops=37 mean?]{level=mid}
**Cost is an estimate in abstract units; actual time and rows are real measurements for one loop.**

Cost: 0.43 before the first row, 8.45 for the whole node including its children. Actual time is in ms per loop; the node ran 37 times, so it took about 22 ms in total and returned about 37 rows.
:::

:::interview[Why is a big gap between estimated and actual rows the most important signal in a plan?]{level=mid}
**Because every planner decision (scan type, join algorithm and order, parallelism) is based on row estimates.**

An error at a low node spreads through the whole tree: expecting one row, the planner picks a nested loop, and 50,000 actual rows turn into 50,000 lookups. Fix it with `ANALYZE`, a higher statistics target, or `CREATE STATISTICS`.
:::

### Senior

:::interview[A query is fast in psql but slow from the Java application. What could be going on?]{level=senior}
**Usually a different plan (a generic plan, a parameter type cast), or the time isn't spent in the database at all.**

- The prepared statement switched to a generic plan that's bad for common values (check with `EXPLAIN EXECUTE`, try `plan_cache_mode`).
- The parameter type differs from the column type, forcing a cast that disables the index.
- The app pulls the whole result set into memory because of the fetch size.
- The time is actually spent waiting for locks, waiting for a pooled connection, on the network or in ORM mapping.

Use `auto_explain` and tracing to tell them apart.
:::

:::interview[Would you turn off enable_seqscan or lower random_page_cost to make the planner use your index?]{level=senior}
**`enable_seqscan = off`: never in production. Lowering `random_page_cost`: yes on SSDs, and re-measure.**

- `enable_seqscan = off` is only for experiments, to see what the alternative plan costs.
- Lowering `random_page_cost` to 1.1–1.5 is reasonable on SSDs with data in RAM; set it at database level and re-measure the main queries.
- When the planner gets a single query wrong, the cause is usually a bad estimate or an index that doesn't match the query; fix that first.
:::

:::interview[How do you size the InnoDB buffer pool? What are the signs it's too small?]{level=senior}
**Set `innodb_buffer_pool_size` to hold the working set (the hot data and indexes), typically 50–75% of RAM on a MySQL-only machine, leaving the rest for the OS and per-connection memory.**

- Signs it's too small: `Innodb_buffer_pool_reads` (reads from disk) is a meaningful share of `Innodb_buffer_pool_read_requests`; high read IOPS under unchanged load; `Innodb_buffer_pool_wait_free` > 0; old queries slowing down as data grows; latency spikes after every report that scans a big table.
- Too big hurts too: a swapping server is worse than reading from disk.
- It's resizable online since 5.7; `innodb_dedicated_server=ON` sizes it from RAM. PostgreSQL differs: `shared_buffers` is usually only about 25% of RAM because it also relies on the OS page cache.
:::

## Useful phrases for interviews

- "Before adding anything, I'd run EXPLAIN with ANALYZE and BUFFERS on production-sized data."
- "I read the plan inside out, starting from the deepest node, and I multiply the actual time by the number of loops."
- "The estimate says one row but the actual count is fifty thousand, so the statistics are the first thing I'd look at."
- "A sequential scan isn't necessarily bad; for most of the table it's the cheapest way to read it."
- "It says index-only scan, but the heap fetches are high, which tells me the visibility map is out of date."
- "I'd rank queries by total execution time in pg_stat_statements, not by the slowest single call."
- "Forcing a plan would stop the bleeding, but I'd rather fix the estimate or the data so it doesn't come back."
- "Remember that EXPLAIN ANALYZE actually runs the statement, so for a DELETE I wrap it in a transaction and roll back."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
