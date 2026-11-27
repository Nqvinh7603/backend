---
title: "Subqueries, CTEs, recursive CTEs, window functions and temporary tables"
description: "When a subquery re-runs for every row, when a CTE is inlined or materialized, walking trees with WITH RECURSIVE and stopping cycles, window functions whose default frame gives wrong answers, top-N per group, de-duplication, when you need a temporary table; measured on PostgreSQL 18 with 1 million rows, plus how to review SQL an AI wrote."
date: 2026-11-19
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

:::summary
```mermaid
flowchart TD
  N{"What do you need?"} -->|"One value, one condition"| SQ["Subquery: IN, EXISTS, scalar"]
  SQ -->|"Correlated, many outer rows"| J["Rewrite: JOIN a pre-aggregated table"]
  N -->|"Split a long query into named steps"| CTE["CTE: WITH"]
  N -->|"Trees, graphs"| R["WITH RECURSIVE + cycle guard"]
  N -->|"Per-group values, keep every row"| W["Window: OVER (PARTITION BY ... ORDER BY ...)"]
  N -->|"Large intermediate result, reused"| T["Temp table + index + ANALYZE"]
```

- A correlated subquery re-runs per outer row: 200,000 rows take 9.7 seconds; rewritten as a JOIN, 127 ms.
- A CTE (`WITH`) names a step, it is **not** a temp table; forcing `MATERIALIZED` in the wrong place costs thousands of times.
- `WITH RECURSIVE` fetches a 5,000-node tree in one statement; cyclic data needs a path, `CYCLE` or depth guard.
- With `ORDER BY` inside `OVER` the default frame is `RANGE`: tied rows are summed together, silently.
- Temp tables have real statistics and indexes, but you must `ANALYZE` them yourself and they leak through connection pools.

**Read on if:** you write multi-step SQL reports, walk trees in the database, or are reviewing long SQL an AI wrote.
:::

::::sheet
### Subqueries that loop
A **correlated subquery** (one referencing the outer row) in `SELECT` re-runs **once per outer row**. Rewrite it as a JOIN against a pre-aggregated table.

| Outer rows | Correlated | JOIN pre-aggregated |
| --- | --- | --- |
| 2,000 | 307 ms | 98 ms |
| 200,000 | 9,684 ms | 127 ms |

### A CTE names a step
A **CTE** (`WITH`) lets you read a long query step by step; it is **not** a temp table. PostgreSQL 12+ inlines a CTE that's used once.

```sql
WITH paid AS (
  SELECT customer_id, sum(amount) AS total
  FROM orders WHERE status = 'PAID'
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM customer c JOIN paid p
  ON p.customer_id = c.id;
```

### WITH RECURSIVE walks a tree
An **anchor** (starting rows) `UNION ALL` a **recursive** part, looping until no new rows appear. A 5,000-node tree: one statement instead of 5,000 from Java.

```mermaid
flowchart TD
  A["Anchor: parent_id IS NULL"] --> R["Join category to previous round"]
  R --> Q{"New rows?"}
  Q -->|yes| R
  Q -->|no| E["Return result"]
```

### Window functions
Compute over a group while **keeping every row**. `OVER` has `PARTITION BY`, `ORDER BY` and a **frame** (which rows count for the current row).

- Ranking: `ROW_NUMBER`, `RANK`, `DENSE_RANK`
- Previous, next row: `LAG`, `LEAD`
- Runs after `WHERE`: wrap it to filter on it
- Top-N per group with an index: `LATERAL ... LIMIT` is faster

### When to use a temp table
A **temporary table** holds real data and indexes; good for multi-step batches and reports. The cost: it lives per connection.

| | CTE | Temp table |
| --- | --- | --- |
| Index on intermediate result | No | Yes |
| Reuse | Within one statement | Many statements, same session |
| Fits | Queries in a request | Batches, heavy reports |

### Remember
- `NOT IN` meeting a NULL returns nothing; use `NOT EXISTS`.
- A CTE used twice gets materialized: filters aren't pushed in.
- PostgreSQL before 12 always materialized CTEs.
- MySQL stops a recursive CTE at 1,000 iterations.
### Interview points
- CTE vs subquery? → Same result; CTEs read better and allow recursion.
- `SUM() OVER (ORDER BY day)` looks odd? → Default RANGE frame; use `ROWS`, add `id`.
- A CTE hundreds of times slower after refactoring? → Materialized; move the filter inside.
### Common mistakes
- Cyclic data: a recursive CTE runs forever on PostgreSQL.
- Forgetting to `ANALYZE` a temp table: planner guesses 1,659 rows, not 50.
- Temp tables leaking through the pool; use `ON COMMIT DROP`.
::::

## 1. The real problem

A "customer's largest order next to each order" report takes 0.3 seconds for 2,000 orders and **9.7 seconds** for 200,000. Rewritten as one JOIN, the same result takes 127 ms. No error anywhere; the steps were just split the wrong way.

## 2. Why multi-step SQL is slow or wrong without any error

**Key idea:** you write the **result** you want and the database picks **how to run it**; how you split the steps decides whether the optimizer sees the whole query or runs blind pieces.

```mermaid
flowchart LR
  subgraph C["Correlated subquery"]
    O1["Every outer row"] --> S1["Re-run the subquery"]
  end
  subgraph J["JOIN a pre-aggregated table"]
    A1["Aggregate once"] --> H1["Join to outer rows"]
  end
```

Not specific to PostgreSQL: MySQL, SQL Server and Oracle all have correlated subqueries, CTEs and window functions from the same SQL standard, with the same traps.

| Trap | Symptom | Root cause |
| --- | --- | --- |
| A looping subquery | time grows linearly with outer rows | a `SubPlan` runs once per row |
| A materialized CTE | refactored for readability, now hundreds of times slower | CTE used twice or forced `MATERIALIZED`, filter not pushed in |
| Recursion that never stops | the query runs until timeout | the tree data has a cycle |
| `RANGE` frame | running totals look odd on days with two orders | tied rows all count as the "current row" |
| Temp table without statistics | the next join picks the wrong algorithm | autovacuum never `ANALYZE`s temp tables |

## 3. Mental model

**Key idea:** pick the tool by the shape of the problem; write the readable query first, then open the plan to see whether the optimizer runs it the way you think.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `IN`/`EXISTS`, scalar subquery | one condition, one value | correlated in `SELECT` over many outer rows |
| CTE (`WITH`) | splitting a long query into named steps | you want to "cache" a step for speed (that's a temp table) |
| `WITH RECURSIVE` | trees, graphs, generating date series | the data may have cycles and you have no guard |
| Window function | ranking, running totals, comparing with the previous row, keeping every row | one row per group is enough (`GROUP BY`) |
| `LATERAL ... LIMIT` | top-N per group with an index in the right order | ranking over the whole data set |
| Temp table | large intermediate result reused in batches | inside an OLTP request, behind PgBouncer transaction mode |

## 4. In PostgreSQL 18

**Key idea:** each tool is a few lines of SQL; what's worth remembering is the plan and the traps, folded below.

```sql
-- Slow: re-runs for every outer row
SELECT o.id, (SELECT max(amount) FROM orders o2
              WHERE o2.customer_id = o.customer_id) AS max_amount
FROM orders o WHERE o.id <= 200000;

-- Fast: aggregate once, then JOIN
SELECT o.id, m.max_amount
FROM orders o
JOIN (SELECT customer_id, max(amount) AS max_amount
      FROM orders GROUP BY customer_id) m USING (customer_id)
WHERE o.id <= 200000;

-- A correct running total: state ROWS and a tiebreaker
SELECT day, amount,
       sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING) AS running
FROM ord;
```

Other databases: MySQL 8.0+ has CTEs, `WITH RECURSIVE`, window functions and `LATERAL` (8.0.14+); SQL Server uses `CROSS APPLY` instead of `LATERAL`. From Java (JDBC, jOOQ, JPA native queries) everything here is **one round trip**.

::::deep[The numbers in this post: data and versions]
The numbers were re-run on **PostgreSQL 18.7** (Docker, laptop) with a 1-million-row `orders` table, 10,001 `customer` rows, indexes on `customer_id` and `(customer_id, amount DESC)`; the data uses `random()`. Read the timings as ratios. MySQL numbers are labelled **MySQL 8.4**; they weren't re-run on MySQL 9.7 LTS (April 2026).

The data script, to run in `psql` (for example `docker run --rm -e POSTGRES_PASSWORD=pg postgres:18`). Because it uses `random()`, absolute numbers will differ by a few percent but the ratios hold:

```sql
-- PostgreSQL 18: lab data (about 10 seconds)
CREATE TABLE customer (id int PRIMARY KEY, name text);
INSERT INTO customer SELECT g, 'c' || g FROM generate_series(0, 10000) g;

CREATE TABLE orders (
  id          bigint PRIMARY KEY,
  customer_id int NOT NULL,
  status      text NOT NULL,
  amount      numeric(10,2) NOT NULL,
  created_at  timestamptz NOT NULL
);
INSERT INTO orders
SELECT g,
       floor(random() * 10001)::int,
       (array['PAID','NEW','CANCELLED'])[1 + floor(random() * 3)],
       round((random() * 1000)::numeric, 2),
       now() - random() * interval '365 days'
FROM generate_series(1, 1000000) g;
CREATE INDEX ON orders (customer_id);
CREATE INDEX orders_cust_amount ON orders (customer_id, amount DESC);

-- 5,000-node tree for the recursive CTE section and Exercise 2
CREATE TABLE node (id bigint PRIMARY KEY, parent_id bigint);
INSERT INTO node
SELECT g, CASE WHEN g = 1 THEN NULL ELSE g / 4 + 1 END
FROM generate_series(1, 5000) g;
CREATE INDEX ON node (parent_id);

VACUUM ANALYZE;
```

The previous version of this post measured on PostgreSQL 16.14 and MySQL 8.4.11 with slightly different data; those numbers stay in each section for comparison.

PostgreSQL 18 doesn't change CTE or window function syntax or semantics; `EXPLAIN` now shows memory and disk usage on CTE, Material and WindowAgg nodes, and window aggregates run faster.
::::

::::deep[Subqueries: four shapes, and which one loops]
Scalar, `IN`/`EXISTS` and derived tables are usually computed once or turned into joins; a correlated scalar subquery in `SELECT` re-runs for every row.

PostgreSQL 18.7, only a `customer_id` index, fetching the customer's `max(amount)` for each order:

| Outer rows | Correlated subquery | JOIN with a per-customer aggregate |
| --- | --- | --- |
| 2,000 | 307 ms (`SubPlan`, loops=2000) | 98 ms |
| 200,000 | **9,684 ms** (loops=200000) | **127 ms** |

On PostgreSQL 16 the same measurement gave 194/104 ms and 13,812/110 ms. Correlated grows linearly with outer rows; the JOIN stays almost flat because it aggregates once. With few outer rows and a good index, correlated is fine: add `(customer_id, amount DESC)` so `max()` reads one entry, and the 200,000-row query drops to 554 ms.

| Shape | Example | What the optimizer does |
| --- | --- | --- |
| Scalar (returns one value) | `WHERE amount > (SELECT avg(amount) FROM orders)` | computes it once |
| `IN` / `EXISTS` | `WHERE EXISTS (SELECT 1 FROM payment p WHERE p.order_id = o.id)` | turns it into a semi-join or anti-join (a join that only checks existence) |
| Derived table (in `FROM`) | `FROM (SELECT customer_id, sum(amount) ...) t` | usually merges it into the outer query |
| Correlated scalar in `SELECT` | `(SELECT max(amount) FROM orders o2 WHERE o2.customer_id = o.customer_id)` | PostgreSQL: a `SubPlan` that runs **once per outer row** |

:::til[NOT IN with a NULL returns nothing; NOT EXISTS doesn't have that problem]{level=mid}
`WHERE x NOT IN (SELECT y FROM t)` with a single NULL in `t.y` matches no rows, because `x <> NULL` is "unknown". Use `NOT EXISTS` or `LEFT JOIN ... WHERE t.y IS NULL` ([database basics](/en/posts/database)).
:::
::::

::::deep[CTEs: naming a step, not a temporary table]
A CTE makes a long query readable step by step; whether it's materialized (run separately into an intermediate table) is the optimizer's call.

```sql
WITH paid AS (
  SELECT customer_id, sum(amount) AS total
  FROM orders WHERE status = 'PAID'
  GROUP BY customer_id
)
SELECT c.name, p.total
FROM customer c JOIN paid p ON p.customer_id = c.id
WHERE p.total > 1000;
```

**PostgreSQL 12+** inlines a CTE that is non-recursive, side-effect free (no `INSERT/UPDATE/DELETE`, no `VOLATILE` functions) and referenced **once**; otherwise it materializes it. Force either with `AS MATERIALIZED` or `AS NOT MATERIALIZED`.

| `WITH x AS (SELECT * FROM orders) SELECT * FROM x WHERE id = 5` | Plan | PostgreSQL 18.7 | PostgreSQL 16 |
| --- | --- | --- | --- |
| Default (inlined) | Index Scan on the PK | **0.02 ms** | 0.17 ms |
| `AS MATERIALIZED` | Seq Scan of 1 million rows, then a filtering CTE Scan | **94 ms** | 85 ms |

:::pitfall[Referencing a CTE twice materializes it over the whole table]{level=senior}
`WITH x AS (SELECT customer_id, sum(amount) ... GROUP BY customer_id) SELECT ... FROM x a JOIN x b ... WHERE a.customer_id = 7`: `x` is used twice, so PostgreSQL aggregates all 1 million rows before filtering customer 7. Move the filter inside the CTE, or write `NOT MATERIALIZED` and check the plan again.
:::

- Materializing means running the whole CTE into memory or disk before reading it; when inlined, it's handled like a subquery.
- **MySQL 8** has the same two options: merge the CTE into the outer query, or materialize it into an internal temp table. When it materializes, it can build a temporary index for the join (`Index lookup on b using <auto_key0>` in `EXPLAIN FORMAT=TREE`).
- PostgreSQL before 12 always materialized CTEs: a CTE was an "optimization fence", and outer conditions were never pushed inside. The old advice "CTEs are slow, use subqueries" or "use a CTE to force execution order" comes from there. In newer versions you must write `MATERIALIZED` to get the fence.
::::

::::deep[Recursive CTEs: walking a tree in one statement]
An anchor (the starting rows) `UNION ALL` a recursive part (joined to the previous round's result), repeated until a round produces no new rows.

```sql
WITH RECURSIVE tree AS (
  SELECT id, parent_id, name, 1 AS depth, name::text AS path
  FROM category WHERE parent_id IS NULL                      -- anchor
  UNION ALL
  SELECT c.id, c.parent_id, c.name, t.depth + 1, t.path || ' > ' || c.name
  FROM category c JOIN tree t ON c.parent_id = t.id          -- recursive term
)
SELECT id, depth, path FROM tree ORDER BY path;
--  1 | 1 | Books
--  2 | 2 | Books > IT
--  4 | 3 | Books > IT > Database
--  3 | 3 | Books > IT > Java
--  6 | 4 | Books > IT > Java > Spring
```

Use it for category trees, org charts, nested comments, BOMs (bills of materials) and date series, all in **one round trip** (numbers in Exercise 2).

:::pitfall[A cycle in the data makes a recursive CTE never stop]{level=senior}
One wrong `parent_id` (the root pointing at a child) and the recursion produces rows forever; PostgreSQL has no default limit, so my query ran until `statement_timeout = 2s` cut it off.

| Guard | Syntax |
| --- | --- |
| A path array, skip visited nodes | `WHERE n.id <> ALL (s.path)` |
| PostgreSQL 14+ | `CYCLE id SET is_cycle USING visited` (the repeating row gets `is_cycle = true` and isn't expanded) |
| A depth limit | `WHERE s.depth < 100` |

MySQL stops at `cte_max_recursion_depth` (default 1,000): `ERROR 3636 Recursive query aborted after 1001 iterations`.
:::

- MySQL's 1,000 limit keeps the query from hanging, but a real tree deeper than 1,000 levels fails too.
- `UNION` (de-duplicating) also stops a cycle, but only when the repeated row is **identical** to an earlier one. Add a `depth` or `path` column and every new row differs, so `UNION` no longer helps. A subtree count with only an `id` column using `UNION` stops correctly at 6 rows.
- For trees read far more than they're changed, there are other storage options:
  - **Materialized path**: store the string `1/2/3/` and find subtrees with an indexed `LIKE '1/2/%'`.
  - PostgreSQL's `ltree` type: a materialized path with operators and GiST indexes.
  - **Closure table**: an `(ancestor, descendant, depth)` table holding every ancestor–descendant pair; very fast reads, heavy writes.
- An adjacency list (`parent_id`) plus `WITH RECURSIVE` is a sensible default: simple writes, fast enough reads for trees of tens of thousands of nodes with an index on `parent_id`.
::::

::::deep[Window functions: frames, common functions and top-N per group]
`GROUP BY` collapses rows; a window function (`... OVER (...)`) computes over a "window" of related rows while still returning each row. Windows run **after** `WHERE`, `GROUP BY`, `HAVING` and **before** `ORDER BY`, `LIMIT`: you can't write `WHERE row_number() OVER (...) <= 3`; wrap it and filter outside.

| Part of `OVER` | What it does |
| --- | --- |
| `PARTITION BY` | splits into groups, like `GROUP BY` without collapsing |
| `ORDER BY` | order within the group; needed for ranking, running totals, `LAG`/`LEAD` |
| Frame | which rows count for the current row, e.g. `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` for a 7-day average |

:::pitfall[ORDER BY inside OVER defaults to a RANGE frame: tied rows are summed together]{level=mid}
With no frame stated, the frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: rows with the **same sort value** all count as the "current row". Two orders on 02/11 (20 and 30):

| id | day | amount | `sum() OVER (ORDER BY day)` | with `ORDER BY day, id ROWS ...` | `last_value() OVER (ORDER BY day)` |
| --- | --- | --- | --- | --- | --- |
| 1 | 01/11 | 10 | 10 | 10 | 10 |
| 2 | 02/11 | 20 | **60** | 30 | 30 |
| 3 | 02/11 | 30 | 60 | 60 | 30 |
| 4 | 03/11 | 5 | 65 | 65 | 5 |

Per-row running total: state `ROWS` and add `id` to `ORDER BY`. Last value of the group: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
:::

- Ranking with `ROW_NUMBER`, `RANK`, `DENSE_RANK` (compared in [the JOIN and GROUP BY exercises](/en/posts/bai-tap-sql-join-group-by)); previous/next row with `LAG`, `LEAD`; running totals with `SUM(...) OVER (ORDER BY ...)`; `FIRST_VALUE`, `LAST_VALUE`.
- With the default frame `last_value` only sees up to the current row, so it returns that row itself (last column of the table above).
- A running total needs a tiebreaker (`id`) in `ORDER BY` so tied rows have a deterministic order.

**Top-N per group** ("each customer's 3 largest orders"), 1 million orders, 10,001 customers, index `(customer_id, amount DESC)`:

| Approach | PostgreSQL 18.7 | PostgreSQL 16 |
| --- | --- | --- |
| `row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC)` then filter `rn <= 3` | 366 ms (reads all 1 million rows) | 404 ms |
| `customer CROSS JOIN LATERAL (SELECT ... WHERE customer_id = c.id ORDER BY amount DESC LIMIT 3)` | **29 ms** (3 index rows per customer) | 122 ms |

`LATERAL` (MySQL 8.0.14+ has it too) wins when there's a separate group table and an index in the right order. When ranking over the whole data set, or with very few groups, the window function is simpler.
::::

::::deep[A revenue report and de-duplication with window functions]
Tables `ord(id, customer_id, day, amount)` and `app_user(id, email)`: (a) daily revenue, running total and change versus the previous day; (b) each customer's 2 largest orders, ties broken by the smaller `id`; (c) delete duplicate emails, keeping the smallest `id`. The data has two orders on the same day with the same amount to catch the frame bug.

```sql
-- data: (1,1,'11-01',100) (2,2,'11-01',40) (3,1,'11-02',70) (4,1,'11-02',70) (5,2,'11-03',90) (6,1,'11-03',10)

-- (a) aggregate by day first, then run the window over the grouped result
WITH daily AS (SELECT day, sum(amount) AS revenue FROM ord GROUP BY day)
SELECT day, revenue,
       sum(revenue) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS running,
       revenue - lag(revenue) OVER (ORDER BY day)               AS vs_prev_day
FROM daily ORDER BY day;
--  2026-11-01 | 140 | 140 |
--  2026-11-02 | 140 | 280 |   0
--  2026-11-03 | 100 | 380 | -40

-- (b) ROW_NUMBER + an id tiebreaker for a deterministic result on ties
SELECT customer_id, id, amount FROM (
  SELECT customer_id, id, amount,
         row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC, id) AS rn
  FROM ord
) t WHERE rn <= 2 ORDER BY customer_id, rn;
--  1 | 1 | 100
--  1 | 3 |  70      (order 4 is also 70 but has a larger id)
--  2 | 5 |  90
--  2 | 2 |  40

-- (c) de-duplicate (works on PostgreSQL and MySQL 8)
DELETE FROM app_user WHERE id IN (
  SELECT id FROM (SELECT id, row_number() OVER (PARTITION BY email ORDER BY id) AS rn FROM app_user) t
  WHERE rn > 1);
-- DELETE 2; ids 1, 2, 4 remain
```

- (a) groups by day first, so there's exactly one row per day and the tie trap disappears. Still write `ROWS UNBOUNDED PRECEDING` so the next person editing the query doesn't break it by accident.
- (b) uses `ROW_NUMBER` because the task says "exactly 2 orders". To "keep tied orders", use `RANK`/`DENSE_RANK`, and agree on the meaning with whoever asked.
- `lag()` returns `NULL` on the first row. If the report needs 0, use `lag(revenue, 1, 0)` or `COALESCE`.
- The delete runs on both PostgreSQL 16 and MySQL 8.4 (I tried: 2 of 5 rows deleted).
- `WITH r AS (...) DELETE FROM r WHERE rn > 1` only works on SQL Server. PostgreSQL and MySQL don't allow deleting through a CTE.
- MySQL forbids a subquery that reads the table being deleted from: `DELETE ... WHERE id IN (SELECT id FROM app_user WHERE ...)` raises `ERROR 1093`. Wrapping it in one more derived table, as above, makes MySQL materialize it first, so it runs.
- Afterwards add `UNIQUE (email)`, or the duplicates are back next week.
::::

::::deep[Temporary tables: when to split the steps]
A temporary table (`CREATE TEMP TABLE`) has real data, indexes and statistics, but lives per session (connection). Use it when the intermediate result is **large**, **reused** and the optimizer misestimates row counts: report jobs, reconciliation, ETL. Not inside OLTP requests: every creation writes to the catalog (`pg_class`, `pg_attribute`).

:::tradeoff[Subquery, CTE or temporary table]{level=mid}
| | Subquery / CTE | Temp table |
| --- | --- | --- |
| Optimizer | sees the whole query, pushes filters inside | sees real data after `ANALYZE` |
| Index on the intermediate result | no (MySQL may build an `auto_key`) | yes |
| Reuse | within one statement | many statements in the same session |
| Fits | queries inside a request | batches, heavy reports |
:::

:::pitfall[PostgreSQL temp tables have no statistics until you ANALYZE them]{level=senior}
`tmp_big` built from 500,000 orders, filtered on `customer_id = 7` (about 50 real rows): before `ANALYZE` the planner estimates **1,659** rows, afterwards **50** (PostgreSQL 18.7; version 16 guessed 2,320). Always `ANALYZE tmp_x` after loading it.
:::

:::pitfall[Temp tables live per connection, and the pool keeps connections for a long time]{level=mid}
With HikariCP, the "session" is a physical connection that lives up to 30 minutes. Request A's temp table is still there when request B borrows the connection: stale reads or "already exists" errors. Use `ON COMMIT DROP` inside a transaction, or `DROP` in `finally`.
:::

- Autovacuum can't touch temp tables because they belong to the creating session. Before `ANALYZE`, `reltuples = -1`, so the planner guesses from the page count. Wrong estimates make later joins pick the wrong algorithm.
- Readability: CTEs are clearest, deeply nested subqueries are hard to read; temp tables are several statements whose order you have to follow.
- Cost: subqueries/CTEs write nothing extra; temp tables write data and catalog rows.
- Creating them thousands of times a minute bloats the system catalog.
- PgBouncer in transaction mode can't use temp tables that span transactions (see [HikariCP connection pool](/en/posts/connection-pool-hikaricp)).
- MySQL won't let you use the same `TEMPORARY` table twice in one statement: `ERROR 1137 Can't reopen table`.
::::

## 5. Working with AI

**Key idea:** an AI writes fluent multi-step SQL that's usually right on small sample data; what you check is ties, NULLs, cycles and the plan on real data.

**Give the AI:** drafting a report from a business description, generating test data with ties and NULLs, turning a correlated subquery into a JOIN, explaining a long plan.

**Check in AI-written code:**

- [ ] Every `OVER (ORDER BY ...)` used for a running total has `ROWS` and a tiebreaker (`id`).
- [ ] Every `WITH RECURSIVE` has a guard: path, `CYCLE` or depth.
- [ ] No `NOT IN (subquery)` over a nullable column.
- [ ] No correlated subquery in `SELECT` over many outer rows (look for `SubPlan` in the plan).
- [ ] Any CTE used twice or marked `MATERIALIZED` has had its plan checked.
- [ ] Temp tables are `ANALYZE`d after loading and have `ON COMMIT DROP` or a `DROP` in `finally`.
- [ ] Every ranking or running-total query has a test with tied data.

**Sample prompt:**

```text
The report query below runs on PostgreSQL 18, orders table with 1 million rows.
1. List every window function and its actual frame (including the default).
2. Point out correlated subqueries, materialized CTEs and NOT IN over nullable columns.
3. Write 6 rows of test data with two orders on the same day for the same amount and one NULL; state the expected result.
4. Run EXPLAIN ANALYZE and report which node has the largest loops.
Don't rewrite the query until I've agreed with the list above.
```

## 6. Exercises for the AI era

**Key idea:** practise catching silent bugs and choosing how to split steps, not typing `OVER` syntax.

### Exercise 1: Review a running total the AI wrote

The AI writes a per-order running revenue query and says "tested, the totals are right": `SELECT id, day, amount, sum(amount) OVER (ORDER BY day) AS running FROM ord ORDER BY day`. Real data has many orders per day. Find the bug, give test data that proves it, then fix it.

::::deep[Solution to Exercise 1]
The bug: no frame is stated, so it's `RANGE ... CURRENT ROW`. Orders on the same `day` all count as the "current row", so every order of that day gets the whole day's total (the table in the window functions section: order 2 shows 60 instead of 30). The end-of-day total is still right, which is why "the totals are right" passed.

Test data: two orders on 02/11 (20 and 30), expected running totals 30 then 60.

Fix: `sum(amount) OVER (ORDER BY day, id ROWS UNBOUNDED PRECEDING)`. `id` makes the order deterministic, `ROWS` makes each row its own step.
::::

### Exercise 2: Choose between walking a tree in Java and WITH RECURSIVE

A `node(id, parent_id)` table has 5,000 nodes. The AI offers two ways to fetch every node under the root: (a) a Java BFS with one `SELECT id FROM node WHERE parent_id = ?` per node; (b) one `WITH RECURSIVE` statement. Pick one, state the number of queries and round trips for each, and say how each one stops a cycle.

::::deep[Solution to Exercise 2: JDK 21, pgjdbc 42.7.7, PostgreSQL 16]
Pick (b): one round trip instead of 5,000. Keep (a) only when each step needs Java logic (calling another service, per-node permissions).

```java
/** One query per node: the "N+1" way to walk a tree. */
static List<Long> loopInJava(Connection c, long root, int[] queries) throws SQLException {
    List<Long> out = new ArrayList<>();
    Deque<Long> todo = new ArrayDeque<>(List.of(root));
    Set<Long> seen = new HashSet<>();
    try (PreparedStatement ps = c.prepareStatement("SELECT id FROM node WHERE parent_id = ?")) {
        while (!todo.isEmpty()) {
            long id = todo.poll();
            if (!seen.add(id)) continue;                   // cycle guard
            out.add(id);
            ps.setLong(1, id);
            queries[0]++;
            try (ResultSet rs = ps.executeQuery()) {
                while (rs.next()) todo.add(rs.getLong(1));
            }
        }
    }
    return out;
}

/** One round trip; the path array stops cycles, the depth limit stops corrupt data. */
static List<Long> recursiveCte(Connection c, long root) throws SQLException {
    String sql = """
        WITH RECURSIVE sub AS (
          SELECT id, 1 AS depth, ARRAY[id] AS path FROM node WHERE id = ?
          UNION ALL
          SELECT n.id, s.depth + 1, s.path || n.id
          FROM node n JOIN sub s ON n.parent_id = s.id
          WHERE n.id <> ALL (s.path) AND s.depth < 100
        )
        SELECT id FROM sub
        """;
    List<Long> out = new ArrayList<>();
    try (PreparedStatement ps = c.prepareStatement(sql)) {
        ps.setLong(1, root);
        try (ResultSet rs = ps.executeQuery()) {
            while (rs.next()) out.add(rs.getLong(1));
        }
    }
    return out;
}
```

Data: `INSERT INTO node SELECT g, ... g / 4 ... FROM generate_series(1, 5000) g`, an index on `parent_id`, three rounds to warm up the JIT and cache, last round reported:

```text
Java loop : 5000 nodes, 5000 queries, 778 ms
WITH RECURSIVE: 5000 nodes, 1 query, 8 ms
same result: true
with cycle, guarded CTE returns: 5000 nodes
```

The database and Java ran on the same machine, so 778 ms is almost pure per-query send/receive cost. Over a real network (0.5 to 1 ms per round trip) option (a) takes seconds. After `UPDATE node SET parent_id = 5000 WHERE id = 1` (the root becomes a child of a leaf), both still stop thanks to `seen` and `path`. Drop the `<> ALL (s.path)` condition and the CTE runs until it times out.

Re-running the SQL alone on PostgreSQL 18.7 (psql, no JDBC): 3.5–4.4 ms for 5,000 nodes, cycle or not; the `CYCLE id SET is_cycle USING visited` version takes 6 ms.
::::

### Exercise 3: Read an incident after a "refactor only" PR

A PR "split the report into CTEs for readability" is merged. A single-customer lookup goes from 0.2 ms to 90 ms; the new plan has `CTE Scan on x` above `Seq Scan on orders (rows=1000000)`. The query uses CTE `x` twice. Diagnose it, say what you do in the next 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** the CTE is used twice, so PostgreSQL materializes it: it runs all 1 million rows into an intermediate result before filtering the customer. The outer `customer_id = ?` isn't pushed inside.
- **Next 15 minutes:** revert the PR or add `AS NOT MATERIALIZED` to the CTE, and confirm with `EXPLAIN ANALYZE` that the plan is back to an Index Scan.
- **Root fix:** move the filter inside the CTE, or split the two uses into two small CTEs with their own filters. Add to the review checklist: every CTE used twice comes with its plan.
::::

## Remember

- [ ] A correlated subquery slows down with outer rows; rewrite it as a JOIN against a pre-aggregated table.
- [ ] A CTE used twice gets materialized; force it with `MATERIALIZED`/`NOT MATERIALIZED`.
- [ ] Every `WITH RECURSIVE` has a depth, path or `CYCLE` guard; MySQL stops at 1,000 iterations.
- [ ] Running totals state `ROWS` and a tiebreaker; watch the default `RANGE` and `last_value`.
- [ ] Top-N per group with an index in the right order: `LATERAL` beats `ROW_NUMBER`.
- [ ] Temp tables: `ANALYZE` after loading, `ON COMMIT DROP` when going through a connection pool.
- [ ] Review AI-written SQL with tied data, NULLs and a real plan (section 5).

## References

- [PostgreSQL 18: WITH queries (CTE)](https://www.postgresql.org/docs/18/queries-with.html)
- [PostgreSQL 18: Window functions](https://www.postgresql.org/docs/18/tutorial-window.html)
- [PostgreSQL 18 release notes](https://www.postgresql.org/docs/18/release-18.html)
- [MySQL 8.4: WITH (Common Table Expressions)](https://dev.mysql.com/doc/refman/8.4/en/with.html)

## Useful phrases for interviews

- "I use common table expressions to break a long report into named steps."
- "The correlated subquery ran once per outer row, so it scaled linearly with the data."
- "Because the CTE was referenced twice, Postgres materialized it and couldn't push the filter down."
- "Since version 12, a CTE that's used once is inlined into the outer query."
- "Without cycle detection, one bad parent_id makes the recursive query run forever."
- "The default window frame is RANGE, so ties were summed together."
- "A running total needs ROWS and a unique tiebreaker in ORDER BY."
- "For top-N per group, LATERAL with LIMIT beat ROW_NUMBER by more than ten to one."
- "Temporary tables aren't analyzed by autovacuum, so I run ANALYZE right after loading them."
