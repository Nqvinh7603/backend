---
title: "Subqueries, CTEs, recursive CTEs, window functions and temporary tables"
description: "When a subquery re-runs for every row, when PostgreSQL 16 and MySQL 8.4 inline or materialize a CTE, walking trees with WITH RECURSIVE and stopping cycles, window functions whose default frame gives wrong answers, top-N per group, de-duplication, and when you need a temporary table, measured on 1 million rows."
date: 2026-11-19
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [cte, recursive-cte, window-function, subquery, temporary-table]
---

Reporting queries tend to have several steps: filter, aggregate, rank, compare with the previous period. This post compares four ways to split those steps (subqueries, CTEs, window functions, temporary tables) on readability, speed and the traps that give wrong results without any error, measured on PostgreSQL 16.14 and MySQL 8.4.11 with a 1-million-row `orders` table. Read [how SQL runs and execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) and [the JOIN and GROUP BY exercises](/en/posts/bai-tap-sql-join-group-by) first.

:::summary
- A correlated subquery re-runs per outer row: 200,000 rows took 13.8 seconds; as a JOIN, 110 ms.
- A CTE (`WITH`) names a step; it is **not** a temporary table. A misplaced `MATERIALIZED` can be 500× slower.
- `WITH RECURSIVE` fetches a 5,000-node tree in 8 ms versus 778 ms when Java sends 5,000 queries.
- A cycle in the data makes a recursive CTE run forever; stop it with a path, `CYCLE` (PG 14+) or a depth limit.
- Window function trap: with `ORDER BY` the default frame is `RANGE`, so tied rows are summed together.
- Temporary tables have real statistics and indexes, but you must `ANALYZE` them and they leak through connection pools.

**Picture it:** a CTE is naming each step of a recipe, a window function is grading each student while still seeing the whole class's marks, and a temporary table is a tray of prepped ingredients.
:::

**At a glance:**

```mermaid
flowchart TD
  N{"What do you need?"} -->|"One value, one condition"| SQ["Subquery: IN, EXISTS, scalar"]
  SQ -->|"Correlated, many outer rows"| J["Rewrite: JOIN a pre-aggregated table"]
  N -->|"Split a long query into named steps"| CTE["CTE: WITH"]
  N -->|"Trees, graphs"| R["WITH RECURSIVE + cycle guard"]
  N -->|"Per-group values, keep every row"| W["Window: OVER (PARTITION BY ... ORDER BY ...)"]
  N -->|"Large intermediate result, reused"| T["Temp table + index + ANALYZE"]
```

::::sheet
### Subqueries that loop
A **correlated subquery** (one referencing the outer row) in `SELECT` re-runs **once per outer row**. Rewrite it as a JOIN against a pre-aggregated table.

| Outer rows | Correlated | JOIN pre-aggregated |
| --- | --- | --- |
| 2,000 | 194 ms | 104 ms |
| 200,000 | 13,812 ms | 110 ms |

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
An **anchor** (starting rows) `UNION ALL` a **recursive** part, looping until no new rows appear. A 5,000-node tree: 8 ms, versus 778 ms when Java sends 5,000 queries.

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
- A CTE 500× slower after refactoring? → Materialized; move the filter inside.
### Common mistakes
- Cyclic data: a recursive CTE runs forever on PostgreSQL.
- Forgetting to `ANALYZE` a temp table: planner guesses 2,320 rows, not 50.
- Temp tables leaking through the pool; use `ON COMMIT DROP`.
::::

## 1. Subqueries: four shapes, and which one loops

**Key idea:** scalar, `IN`/`EXISTS` and derived tables are usually computed once or turned into joins; a correlated scalar in `SELECT` re-runs per row.

PostgreSQL 16, index on `customer_id`, fetching the customer's `max(amount)` for every order:

| Outer rows | Correlated subquery | JOIN against a per-customer aggregate |
| --- | --- | --- |
| 2,000 | 194 ms (`SubPlan`, loops=2000) | 104 ms |
| 200,000 | **13,812 ms** (loops=200000) | **110 ms** |

The correlated version grows linearly with outer rows; the JOIN stays almost flat because it aggregates once. With few outer rows and a good index, correlated is fine.

:::til[NOT IN with a NULL returns nothing; NOT EXISTS doesn't have that problem]{level=mid}
`WHERE x NOT IN (SELECT y FROM t)` returns no rows at all if `t.y` contains a single NULL, because `x <> NULL` is "unknown". Use `NOT EXISTS` or `LEFT JOIN ... WHERE t.y IS NULL` ([the database basics post](/en/posts/database)).
:::

::::deep[The four subquery shapes and what the optimizer does]
| Shape | Example | What the optimizer does |
| --- | --- | --- |
| Scalar (returns one value) | `WHERE amount > (SELECT avg(amount) FROM orders)` | computes it once |
| `IN` / `EXISTS` | `WHERE EXISTS (SELECT 1 FROM payment p WHERE p.order_id = o.id)` | semi-join or anti-join (a join that only checks existence) |
| Derived table (in `FROM`) | `FROM (SELECT customer_id, sum(amount) ...) t` | usually merged into the outer query |
| Correlated scalar in `SELECT` | `(SELECT max(amount) FROM orders o2 WHERE o2.customer_id = o.customer_id)` | PostgreSQL: a `SubPlan` run **once per outer row** |
::::

## 2. CTEs: naming a step, not a temporary table

**Key idea:** a CTE lets you read a long query step by step; whether it's materialized (run into a separate intermediate result) is the optimizer's call.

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

**PostgreSQL 12+** inlines a CTE when it isn't recursive, has no side effects (`INSERT/UPDATE/DELETE`, `VOLATILE` functions) and is referenced **once**; otherwise it materializes it. Force either with `AS MATERIALIZED` or `AS NOT MATERIALIZED`.

| `WITH x AS (SELECT * FROM orders) SELECT * FROM x WHERE id = 5` | Plan | Time |
| --- | --- | --- |
| Default (inlined) | PK Index Scan | **0.17 ms** |
| `AS MATERIALIZED` | Seq Scan over 1 million rows, then a filtering CTE Scan | **85 ms** |

:::pitfall[Referencing a CTE twice materializes it over the whole table]{level=senior}
`WITH x AS (SELECT customer_id, sum(amount) ... GROUP BY customer_id) SELECT ... FROM x a JOIN x b ... WHERE a.customer_id = 7`: `x` is used twice, so PostgreSQL aggregates all 1 million rows before filtering for customer 7. Move the condition into the CTE, or write `NOT MATERIALIZED` and check the plan again.
:::

::::deep[CTEs on MySQL 8 and on PostgreSQL before 12]
- Materializing means running the whole CTE into memory or disk first, then reading from that; when inlined, the CTE is treated like a subquery.
- **MySQL 8** has the same two options: merge the CTE into the outer query, or materialize it into an internal temporary table. When it materializes, it may build a temporary index for the join (`Index lookup on b using <auto_key0>` in `EXPLAIN FORMAT=TREE`).
- PostgreSQL before 12 always materialized CTEs: a CTE was an "optimization fence", outer conditions were never pushed inside. Old advice like "CTEs are slow, use subqueries" or "use a CTE to force execution order" comes from that. On current versions, if you want the fence you have to write `MATERIALIZED`.
::::

## 3. Recursive CTEs: walking a tree in one statement

**Key idea:** an anchor (the starting rows) `UNION ALL` a recursive term (joined to the previous iteration's result), repeated until an iteration produces no new rows.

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

Uses: category trees, org charts, nested comments, bills of materials, generating date series, all in **one round-trip** (numbers in Exercise 1).

:::pitfall[A cycle in the data makes a recursive CTE never stop]{level=senior}
One bad `parent_id` (the root pointing at a descendant) makes the recursion produce rows forever; PostgreSQL has no default limit, and my query ran until `statement_timeout = 2s` killed it.

| Guard | Syntax |
| --- | --- |
| Path array, skip visited nodes | `WHERE n.id <> ALL (s.path)` |
| PostgreSQL 14+ | `CYCLE id SET is_cycle USING visited` (the looping row gets `is_cycle = true` and isn't expanded) |
| Depth limit | `WHERE s.depth < 100` |

MySQL stops at `cte_max_recursion_depth` (1,000 by default): `ERROR 3636 Recursive query aborted after 1001 iterations`.
:::

::::deep[UNION or UNION ALL, and other ways to store trees]
- MySQL's 1,000 limit keeps the query from hanging, but a genuinely deeper tree also fails.
- `UNION` (de-duplicating) can also stop a cycle, but only when the repeated row is **identical** to an earlier one. Add a `depth` or `path` column and every new row differs, so `UNION` no longer helps. A subtree count with only an `id` column and `UNION` stopped correctly at 6 rows.
- For trees that are read a lot and rarely changed, there are other storage options:
  - **Materialized path**: store a string like `1/2/3/` and find a subtree with an indexed `LIKE '1/2/%'`.
  - PostgreSQL's `ltree` type: like a materialized path, with operators and GiST indexes.
  - **Closure table**: a `(ancestor, descendant, depth)` table holding every ancestor–descendant pair; very fast to read, heavy to write.
- An adjacency list (`parent_id`) plus `WITH RECURSIVE` is a sensible default: simple writes, fast enough reads for trees of tens of thousands of nodes with an index on `parent_id`.
::::

## 4. Window functions: per-group values that keep every row

**Key idea:** `GROUP BY` collapses rows; a window function (`... OVER (...)`) computes over a "window" of related rows and still returns each row.

`OVER` has `PARTITION BY` (groups), `ORDER BY` (order within the group) and a frame (which rows count for the current row).

Windows run **after** `WHERE`, `GROUP BY`, `HAVING`, **before** `ORDER BY`, `LIMIT`: `WHERE row_number() OVER (...) <= 3` isn't allowed, so wrap it and filter outside.

:::pitfall[ORDER BY inside OVER defaults to a RANGE frame: tied rows are summed together]{level=mid}
With no explicit frame, the frame is `RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW`: rows with the **same sort value** all count as "the current row". Two orders on 2 Nov (20 and 30):

| id | day | amount | `sum() OVER (ORDER BY day)` | with `ORDER BY day, id ROWS ...` | `last_value() OVER (ORDER BY day)` |
| --- | --- | --- | --- | --- | --- |
| 1 | 01 Nov | 10 | 10 | 10 | 10 |
| 2 | 02 Nov | 20 | **60** | 30 | 30 |
| 3 | 02 Nov | 30 | 60 | 60 | 30 |
| 4 | 03 Nov | 5 | 65 | 65 | 5 |

Per-row running total: write `ROWS` and add `id` to `ORDER BY`. The group's last value: `ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING`.
:::

**Top-N per group** ("each customer's 3 largest orders"), 1 million orders, 10,001 customers, index on `(customer_id, amount DESC)`:

| Approach | Time |
| --- | --- |
| `row_number() OVER (PARTITION BY customer_id ORDER BY amount DESC)` then filter `rn <= 3` | 404 ms (reads all 1 million rows) |
| `customer CROSS JOIN LATERAL (SELECT ... WHERE customer_id = c.id ORDER BY amount DESC LIMIT 3)` | **122 ms** (3 index rows per customer) |

::::deep[The three parts of OVER, common functions and when LATERAL wins]
| Part of `OVER` | What it does |
| --- | --- |
| `PARTITION BY` | splits rows into groups, like `GROUP BY` without collapsing |
| `ORDER BY` | the order within the group; needed for ranking, running totals, `LAG`/`LEAD` |
| The frame | which rows of the group count for the current row, for example `ROWS BETWEEN 6 PRECEDING AND CURRENT ROW` for a 7-day average |

- Ranking with `ROW_NUMBER`, `RANK`, `DENSE_RANK` (compared in [the JOIN and GROUP BY exercises](/en/posts/bai-tap-sql-join-group-by)); previous/next row with `LAG`, `LEAD`; running totals with `SUM(...) OVER (ORDER BY ...)`; `FIRST_VALUE`, `LAST_VALUE`.
- `last_value` with the default frame only looks up to the current row, so it returns that row itself (last column of the table above).
- A running total needs a tiebreaker (`id`) in `ORDER BY` so tied rows get a deterministic order.
- `LATERAL` (also in MySQL 8.0.14+) wins when there's a separate table of groups and an index in the right order. When ranking across all the data, or with very few groups, the window function is simpler.
::::

::::deep[Deleting duplicates with ROW_NUMBER on PostgreSQL and MySQL]
Keep the row with the smallest `id` for each email:

```sql
DELETE FROM app_user WHERE id IN (
  SELECT id FROM (
    SELECT id, row_number() OVER (PARTITION BY email ORDER BY id) AS rn
    FROM app_user
  ) t
  WHERE rn > 1
);
```

- Works on both PostgreSQL 16 and MySQL 8.4 (I tried it: 2 of 5 rows deleted).
- `WITH r AS (...) DELETE FROM r WHERE rn > 1` only works on SQL Server. PostgreSQL and MySQL don't allow deleting through a CTE.
- MySQL forbids a subquery that reads the table being deleted from: `DELETE ... WHERE id IN (SELECT id FROM app_user WHERE ...)` gives `ERROR 1093`. Wrapping it in an extra derived table as above makes MySQL materialize it first, so it works.
- Afterwards add `UNIQUE (email)`, or the duplicates come back next week.
::::

## 5. Temporary tables: when to split the steps

**Key idea:** a temporary table (`CREATE TEMP TABLE`) has real data, indexes and statistics, but it lives per session (connection).

Use one when the intermediate result is **large**, **reused**, and the optimizer misjudges its row count: report jobs, reconciliation, ETL. Not in an OLTP request: each creation writes to the catalog (`pg_class`, `pg_attribute`).

:::tradeoff[Subquery, CTE or temporary table]{level=mid}
| | Subquery / CTE | Temporary table |
| --- | --- | --- |
| Optimizer | sees the whole query, pushes conditions inside | sees real data after `ANALYZE` |
| Index on the intermediate result | no (MySQL may build an `auto_key`) | yes |
| Reuse | within one statement | across statements in the same session |
| Good for | queries inside a request | heavy batches and reports |
:::

:::pitfall[PostgreSQL temp tables have no statistics until you ANALYZE them]{level=senior}
`tmp_big` from 500,000 orders, filtered on `customer_id = 7` (about 50 real rows): before `ANALYZE` the planner estimated **2,320** rows, after it **50**. Always `ANALYZE tmp_x` after loading it.
:::

:::pitfall[Temp tables live per connection, and the pool keeps connections for a long time]{level=mid}
With HikariCP, the "session" is the physical connection, which may live 30 minutes. Request A's temp table is still there when request B borrows the connection: stale data or "already exists". Use `ON COMMIT DROP` inside a transaction, or `DROP` it in `finally`.
:::

::::deep[Why statistics are missing, PgBouncer and MySQL's limit]
- Autovacuum can't touch temporary tables because they belong to the session that created them. Before `ANALYZE`, `reltuples = -1`, so the planner guesses from the page count. Wrong estimates make later joins pick the wrong algorithm.
- Readability: CTEs are clearest, deeply nested subqueries are hard to read; temp tables mean several statements whose order must be tracked.
- Cost: subqueries/CTEs write nothing extra; temp tables write the data and the catalog.
- Creating them thousands of times a minute bloats the system catalog.
- PgBouncer in transaction mode can't support temp tables that span transactions (see [HikariCP connection pool](/en/posts/connection-pool-hikaricp)).
- MySQL refuses to use one `TEMPORARY` table twice in the same statement: `ERROR 1137 Can't reopen table`.
::::

## Exercises

### Exercise 1: Fetch a subtree with Java and with WITH RECURSIVE

**Task:** a `node(id, parent_id)` table has 5,000 nodes. Fetch every node under the root with (a) a Java BFS sending `SELECT id FROM node WHERE parent_id = ?` per node, and (b) one `WITH RECURSIVE` statement. Count the statements, time both, then add a cycle and show both still stop.

::::deep[Solution to Exercise 1: JDK 21, pgjdbc 42.7.7, PostgreSQL 16]
```java
/** One query per visited node: the "N+1" way of walking a tree. */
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

/** One round trip; the path array stops cycles, the depth limit stops runaway data. */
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

Data: `INSERT INTO node SELECT g, ... g / 4 ... FROM generate_series(1, 5000) g`, an index on `parent_id`, three rounds to warm up the JIT and caches, keeping the last:

```text
Java loop : 5000 nodes, 5000 queries, 778 ms
WITH RECURSIVE: 5000 nodes, 1 query, 8 ms
same result: true
with cycle, guarded CTE returns: 5000 nodes
```

Database and Java ran on the same machine, so the 778 ms is almost entirely the cost of sending and receiving each query. Over a real network (0.5 to 1 ms per round-trip) approach (a) takes seconds. After `UPDATE node SET parent_id = 5000 WHERE id = 1` (the root becomes a child of a leaf), both still stop thanks to `seen` and `path`. Drop the `<> ALL (s.path)` condition and the CTE runs until the timeout.
::::

### Exercise 2: A revenue report with window functions

**Task:** tables `ord(id, customer_id, day, amount)` and `app_user(id, email)`. Write: (a) revenue per day, the running total, and the change versus the previous day; (b) each customer's 2 largest orders, ties broken by the smaller `id`; (c) delete duplicate emails, keeping the smallest `id`. The data has two orders on the same day with the same amount to catch frame mistakes.

::::deep[Solution to Exercise 2: three statements and their output on PostgreSQL 16]
```sql
-- data: (1,1,'11-01',100) (2,2,'11-01',40) (3,1,'11-02',70) (4,1,'11-02',70) (5,2,'11-03',90) (6,1,'11-03',10)

-- (a) aggregate per day first, then run the window over the collapsed rows
WITH daily AS (SELECT day, sum(amount) AS revenue FROM ord GROUP BY day)
SELECT day, revenue,
       sum(revenue) OVER (ORDER BY day ROWS UNBOUNDED PRECEDING) AS running,
       revenue - lag(revenue) OVER (ORDER BY day)               AS vs_prev_day
FROM daily ORDER BY day;
--  2026-11-01 | 140 | 140 |
--  2026-11-02 | 140 | 280 |   0
--  2026-11-03 | 100 | 380 | -40

-- (b) ROW_NUMBER plus an id tiebreaker so ties are deterministic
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

Notes:

- (a) aggregates per day first, so each day is exactly one row and the tie trap disappears. Still write `ROWS UNBOUNDED PRECEDING` explicitly so whoever edits the query later doesn't break it by accident.
- (b) uses `ROW_NUMBER` because the task says "exactly 2 orders". To "keep tied orders", use `RANK`/`DENSE_RANK`, and confirm the interpretation with whoever wrote the task.
- `lag()` returns `NULL` on the first row. If the report needs 0, use `lag(revenue, 1, 0)` or `COALESCE`.
::::

## Remember

- [ ] A correlated subquery slows down with the outer row count; rewrite it as a JOIN against a pre-aggregated table.
- [ ] A CTE referenced twice gets materialized; force either way with `MATERIALIZED`/`NOT MATERIALIZED`.
- [ ] Every `WITH RECURSIVE` gets a depth limit, a path or `CYCLE`; MySQL stops at 1,000 iterations.
- [ ] Running totals need `ROWS` and a tiebreaker; watch for the default `RANGE` frame and `last_value`.
- [ ] Top-N per group with an index in the right order: `LATERAL` beats `ROW_NUMBER`.
- [ ] Temp tables: `ANALYZE` after loading, `ON COMMIT DROP` when going through a connection pool.

## Useful phrases for interviews

- "I use common table expressions to break a long report into named steps."
- "The correlated subquery ran once per outer row, so it scaled linearly with the data."
- "Because the CTE was referenced twice, Postgres materialized it and couldn't push the filter down."
- "Since version 12, a CTE that's used once is inlined into the outer query."
- "Without cycle detection, one bad parent_id makes the recursive query run forever."
- "The default window frame is RANGE, so ties were summed together."
- "A running total needs ROWS and a unique tiebreaker in ORDER BY."
- "For top-N per group, LATERAL with LIMIT beat ROW_NUMBER three to one."
- "Temporary tables aren't analyzed by autovacuum, so I run ANALYZE right after loading them."

---

Self-compiled notes from official documentation and hands-on practice.
