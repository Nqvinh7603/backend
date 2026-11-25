---
title: "How joins run (nested loop, hash join, merge join) and when to partition a table"
description: "The three join algorithms and when the database picks each one, hash joins spilling to disk, the LEFT JOIN plus WHERE trap, join decomposition, partitioning vs sharding, MySQL partitioning limits, and the escalation ladder for a table that has grown too big."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [nested-loop-join, hash-join, merge-join, table-partitioning, partition-pruning, sharding]
---

> **Query optimization** series: [1. How SQL runs and reading execution plans](/en/posts/sql-chay-the-nao-va-execution-plan) · [2. PostgreSQL index lab on an airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) · **3. Join algorithms and partitioning**

You write `JOIN`; the database decides **how** to combine the two tables: for the same `bookings JOIN tickets`, a nested loop takes 3.7 seconds and a hash join 0.7. This post helps you read the three join algorithms in a plan, avoid the traps in writing joins, and know when to partition (split a big table into pieces) rather than shard. The plans below are real PostgreSQL 16 and MySQL 8.4 output on the dataset from [part 2](/en/posts/explain-analyze-postgres-thuc-hanh) (2.1 million `bookings`, 3.1 million `tickets`).

Read first: [ERD, JOIN, GROUP BY](/en/posts/database-erd-join-group-by) · [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) · [part 1](/en/posts/sql-chay-the-nao-va-execution-plan).

:::summary
- Nested loop: each outer row looks up the inner table; **needs an inner index**, suits `LIMIT`.
- Hash join: build from the small input, probe with the large; **needs memory**, else spills (`Batches > 1`).
- Merge join: walk two sorted inputs in step; PostgreSQL uses it often, **MySQL doesn't have it**.
- A condition on the right-hand table in `WHERE` turns a `LEFT JOIN` into an `INNER JOIN`.
- Partitioning splits a table inside **one** server; sharding splits across **many** for write capacity.
- Partitioning traps: PK/unique must include the key; queries without the key read every partition.
- A table that's too big: climb the ladder, from rewriting the query to another database.

**Picture it:** a nested loop looks up each word in a dictionary; a hash join copies the short list onto a whiteboard and scans the long list; a merge join is two people running down two alphabetized lists.
:::

::::sheet
### Three join algorithms
Databases join in three ways. None always wins; the **optimizer** picks based on estimated row counts and available indexes.

| Algorithm | Needs | Fits when |
| --- | --- | --- |
| Nested loop | Index on the inner table | Few rows, a `LIMIT` |
| Hash join | Memory (`work_mem`) | Joining most of two big tables |
| Merge join | Two sorted inputs | PostgreSQL; MySQL lacks it |

### How a hash join works
The **build** phase reads the smaller input into a hash table on the join key; the **probe** phase reads the larger input and looks each row up. O(n + m), no index needed, but short on memory it **spills to disk** (`Batches > 1`).

```mermaid
flowchart TD
  S["Smaller input"] -->|build| H["Hash table on the join key"]
  L["Larger input, row by row"] -->|probe| H
  H --> R["Matching rows"]
  H -.->|"exceeds work_mem"| D["Spills to disk: Batches > 1"]
```

### Writing joins correctly
The optimizer orders the tables itself; your job is indexing the `ON` columns and placing conditions correctly. A right-table condition in **`WHERE`** turns a `LEFT JOIN` into an `INNER JOIN`.

```sql
-- Wrong: drops users with no orders
SELECT u.id, o.id FROM users u
LEFT JOIN orders o ON o.user_id = u.id
WHERE o.status = 'PAID';
-- Right: filter in ON
LEFT JOIN orders o ON o.user_id = u.id
               AND o.status = 'PAID';
```

### Partition or shard
**Partitioning** splits a table into pieces on **one** server: less to read, cheap removal of old data. **Sharding** splits across **many** servers to scale writes.

- One month: 188 ms down to 11.6 ms through pruning
- Drop a month: `DELETE` 316 ms, `DETACH` 2 ms
- PK/unique must include the partition key
- No key filter: scans all 15 partitions

### When a table gets too big
Measure first, then **climb one step at a time**, moving up only when the current step isn't enough. Each step costs more and is harder to undo.

```mermaid
flowchart TD
  A["Rewrite the query"] --> B["Index"]
  B --> C["Archive"]
  C --> D["Cache"]
  D --> E["Read replica"]
  E --> F["Partition, shard"]
  F --> G["A different database"]
```

### Remember
- Nested loop needs an index on the inner table.
- Hash join needs no index, but needs memory.
- Partition: one server; shard: many servers.
- Climb step by step; don't jump straight to sharding.
### Interview points
- When does a hash join win? → Joining most of two big tables on equality.
- `Batches: 4` on a Hash node? → Build didn't fit `work_mem`, spilled to disk.
- Partition `orders` by date, what breaks? → Unique, FKs, queries without the key.
### Common mistakes
- Filtering the right table of a `LEFT JOIN` in `WHERE`.
- Partitioning a small table, or one queried mostly by id.
- Forgetting `work_mem` applies per node, not per query.
::::


## 1. Nested loop join

**Key idea:** each outer row finds its matches in the inner table; cost ≈ outer rows × one lookup, so the inner table needs an index on the join column.

```text
for each row b in bookings where <conditions on b>:           -- outer
    for each row t in tickets where t.book_ref = b.book_ref:  -- inner: index lookup if available
        emit (b, t)
```

Without an index, every outer row means a full scan of the inner table. Works with any join condition (`<`, `BETWEEN`, `LIKE`) and returns its first row almost immediately.

Forcing PostgreSQL into a nested loop for the 132,789 bookings with `total_amount >= 500000`:

```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (actual time=1.360..104.560 rows=132789 loops=1)
        Filter: (total_amount >= '500000'::numeric)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
        Index Cond: (book_ref = b.book_ref)
```

Each lookup is 0.002 ms; multiplied by `loops=132789` that's about 270 ms.

## 2. Hash join

**Key idea:** **build** a hash table from the small input, **probe** it with the large one: O(n + m), no index needed, but it needs memory.

```mermaid
flowchart LR
  subgraph Build["1. Build: smaller input"]
    C["filtered bookings<br/>132,789 rows"] --> H["Hash table<br/>key = book_ref"]
  end
  subgraph Probe["2. Probe: stream the larger input"]
    T["tickets<br/>3.1 million rows"] --> L{"hash(book_ref)<br/>in the table?"}
  end
  H -.-> L
  L -->|yes| O["Emit joined row"]
  L -->|no| X["Discard"]
```

Equality conditions only (in PostgreSQL), and no row comes out until the build is finished.

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  Hash Cond: (t.book_ref = b.book_ref)
  ->  Seq Scan on tickets t  (actual time=0.084..267.757 rows=3100000 loops=1)
  ->  Hash  (actual time=147.911..147.912 rows=132789 loops=1)
        Buckets: 262144  Batches: 1  Memory Usage: 7106kB
        ->  Seq Scan on bookings b  (actual time=4.577..128.159 rows=132789 loops=1)
              Filter: (total_amount >= '500000'::numeric)
```

The `Hash` node (the build phase) uses 7 MB; `Batches: 1` means it fit in memory. Lower `work_mem` to 1 MB and it becomes `Batches: 4  Memory Usage: 1772kB` with `temp written=327`: it spilled to disk.

:::pitfall[work_mem applies per node]{level=senior}
`work_mem` is a limit **per Sort/Hash node** of every query: 200 connections × 3 nodes × 256 MB can exhaust the server's RAM. Raise it only for the reporting job: `SET LOCAL work_mem = '256MB'`.
:::

::::deep[Spilling to disk (Grace hash join), early filtering, the old block nested loop and MySQL's benchmark]
**Index and memory.** A hash join doesn't use an index to combine rows; an index only helps when it filters an input. Exceed `work_mem` (PostgreSQL's memory for each sort/hash step) or `join_buffer_size` (MySQL) and it spills to disk (`Batches > 1`, `temp read/written`). Hash nodes also get `hash_mem_multiplier`, 2 by default since PostgreSQL 15.

**Block nested loop (BNL).** When the inner table has no index, MySQL before 8.0.20 collects outer rows in a **join buffer** (`join_buffer_size`) and scans the inner table once per full buffer, comparing in memory. If `t1 JOIN t2` yields 10 rows, a plain nested loop typically scans `t3` 10 times; with a join buffer holding all 10 rows, it scans once.

Since **MySQL 8.0.20, BNL has been replaced entirely by hash join**. Seeing `Using join buffer (Block Nested Loop)` means an old MySQL version.

**Spilling to disk (Grace hash join).** When the build input doesn't fit in memory, both inputs are split into N partitions by a second hash function on the join key, written to temp files, and then each pair of partitions i is joined. A row can only match rows in the same partition, so the result is still correct, at the cost of an extra round of disk reads and writes. MySQL does the same with "chunk files" once `join_buffer_size` (256 KB by default) is exceeded. PostgreSQL 11+ adds **Parallel Hash**: several workers build one shared hash table.

**Early filtering.** For `t1 JOIN t2 ON t1.a = t2.a WHERE t1.b > 3 AND t2.c < 4`, MySQL 8.4's `EXPLAIN FORMAT=TREE` shows `Filter: (t1.b > 3)` under the `Hash` node and `Filter: (t2.c < 4)` under the probe side: the hash join filters both inputs before combining them.

**Benchmark.** The MySQL team's TPC-H-style benchmark for the hash join launch (8.0.18) showed queries going from over 400 seconds with BNL down to around 2.5 seconds.
::::

## 3. Merge join

**Key idea:** two pointers walk two inputs sorted by the join key; if the order already comes from an index, there's no sort.

Advance whichever side has the smaller key, emit a joined row when they're equal. PostgreSQL picks it when `ORDER BY` matches the join key:

```sql
SELECT b.book_ref, t.ticket_no
FROM bookings b JOIN tickets t ON t.book_ref = b.book_ref
ORDER BY b.book_ref LIMIT 100000;
```

```text
Limit  (actual time=0.014..61.773 rows=100000 loops=1)
  ->  Merge Join  (actual time=0.013..58.510 rows=100000 loops=1)
        Merge Cond: (b.book_ref = t.book_ref)
        ->  Index Only Scan using bookings_pkey on bookings b  (actual time=0.003..21.098 rows=67745 loops=1)
        ->  Index Scan using tickets_book_ref_idx on tickets t  (actual time=0.008..20.103 rows=100000 loops=1)
```

No Sort, no hash table, it stops after 100,000 rows; drop the `ORDER BY ... LIMIT` and it goes back to a hash join.

:::pitfall[MySQL has no merge join; PostgreSQL uses it all the time]{level=mid}
MySQL only has nested loops and hash joins (since 8.0.18). Look at the plan before carrying an observation to another database.
:::

::::deep[When other databases pick a merge join]
- MySQL has no sort-merge join; besides the plain nested loop it has variants such as batched key access.
- PostgreSQL, SQL Server and Oracle pick merge joins fairly often: inputs already sorted by an index, a result that needs `ORDER BY` on the join key, or two inputs too big for a hash table.
- Counting everything (no `LIMIT`) loses the early stop, so the hash join wins.
::::

## 4. Comparison and a Java simulation

**Key idea:** joining all of two large tables, the hash join is far faster; once the filter leaves few rows, it's practically a tie.

| Query (`\timing`, warm cache, no parallelism) | Hash join | Nested loop + index |
| --- | --- | --- |
| 6% of bookings (`total_amount >= 500000`), ~196,000 result rows | 300–390 ms | ~395 ms |
| All 2.1 million bookings × 3.1 million tickets | **685 ms** | **3,750 ms** |

:::tradeoff[Nested loop, hash join or merge join]{level=senior}
| | Good when | Fails when |
| --- | --- | --- |
| Nested loop | Small outer side, indexed inner side, `LIMIT` | Outer side larger than estimated, inner index missing |
| Hash join | Joining most of two large tables on an equality | Not enough memory |
| Merge join (PostgreSQL) | Already ordered by the key, result needs `ORDER BY` on it | Has to sort two large inputs |

When a plan is bad, suspect a wrong row estimate before the algorithm.
:::

::::deep[In-memory simulation in Java 21]
**Choosing in detail.** A nested loop returns its first row immediately (good for paginated APIs) and handles any join condition. A hash join suits cases with no suitable index (reports, ETL), but returns nothing until the build is done. A merge join is light on memory; if it has to sort two large inputs, it usually loses to a hash join.

A simulation with 200,000 persons and 2,000 countries makes the complexity visible. A nested loop without an index is two nested `for` loops, O(n × m); an index nested loop replaces the inner loop with a `TreeMap.get`, O(n log m). The merge join is two pointers over two sorted lists as in section 3 (the full version handles duplicate keys on both sides). The hash join:

```java
record Country(int id, String name) {}
record Person(int id, int countryId) {}
record Row(Person p, Country c) {}

// Hash join: build on the smaller input, probe with the larger one -> O(n + m)
static List<Row> hashJoin(List<Country> build, List<Person> probe) {
    var table = new HashMap<Integer, List<Country>>();
    for (var c : build) table.computeIfAbsent(c.id(), k -> new ArrayList<>()).add(c);
    var out = new ArrayList<Row>();
    for (var p : probe)
        for (var c : table.getOrDefault(p.countryId(), List.of())) out.add(new Row(p, c));
    return out;
}
```

```text
nested loop          808.8 ms  160033 rows
index nested loop     10.3 ms  160033 rows
hash join              3.1 ms  160033 rows
merge join            21.9 ms  160033 rows
```

Inside a database the gaps are smaller, because the dominant cost is reading pages (see the `\timing` table above).
::::

## 5. Writing joins that are correct and fast

**Key idea:** the optimizer orders the tables itself; you index the columns in `ON` and put `LEFT JOIN` conditions in the right place.

**ON vs WHERE.** With an `INNER JOIN`, both give the same result; with a `LEFT JOIN` it's a different story:

```sql
-- customers: An, Binh, Chi. orders: An has 1 PAID + 1 CANCELLED, Binh has 1 CANCELLED.
SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id AND o.status = 'PAID';
-- An | 10    Binh | NULL    Chi | NULL      → every customer, with a PAID order if there is one

SELECT c.name, o.id FROM customers c
LEFT JOIN orders o ON o.customer_id = c.id
WHERE o.status = 'PAID';
-- An | 10                                  → only customers with a PAID order
```

The second query's PostgreSQL plan shows a `Hash Join`, not a `Hash Left Join`: the planner has downgraded it to an `INNER JOIN`.

:::pitfall[A condition on the right-hand table in WHERE turns a LEFT JOIN into an INNER JOIN]{level=mid}
Customers without a PAID order have `o.status` = NULL, and `NULL = 'PAID'` isn't true, so they're dropped. Put it in `WHERE` only when you really mean to filter, like `WHERE o.id IS NULL` to find customers with no orders.
:::

::::deep[Join order, hints and filtering by another table]
**Common bug.** The `LEFT JOIN` + `WHERE` trap shows up the moment someone adds a status filter to an "all customers and their revenue" report. The planner spots that `WHERE` removes every NULL row, which is why it downgrades the join.

**Join order.** PostgreSQL tries every order up to `join_collapse_limit` = 8 tables; from 12 tables it switches to GEQO (an approximate search algorithm), which can choose poorly. The advice "join the big table to the small table" is vague: the planner picks the build/outer side from the row counts **after filtering**. Hints (MySQL `/*+ JOIN_ORDER(...) */`, PostgreSQL `pg_hint_plan`) are a last resort.

:::tradeoff[JOIN, IN/EXISTS or JOIN + DISTINCT to filter by another table]{level=mid}
- **`JOIN` + `DISTINCT`**: easy to write, but duplicates rows when the other side has several matches (1–3 tickets per booking), then spends extra work removing the duplicates.
- **`EXISTS` / `IN (subquery)`**: says exactly "at least one", becomes a semi-join (a join that only asks whether a match exists) and stops at the first match. Usually the best choice; also helps when the subquery returns a very small set used to filter a large table.
- **`NOT IN (subquery)`**: a trap when the subquery can return NULL: a single NULL makes the result empty. Use `NOT EXISTS` (an anti-join).
- There's no absolute rule; compare with `EXPLAIN ANALYZE` on real data.
:::
::::

## 6. Case study: join decomposition

**Key idea:** split a JOIN into single-table queries combined in the application; only worth it when a service or cache boundary forces it.

::::deep[The tag/post case study: the split queries and their cost versus one JOIN]
Join decomposition trades one round-trip and a consistent snapshot for per-entity caching and the freedom to split services.

**Context.** The "posts by tag" page runs `tag JOIN tag_post JOIN post WHERE tag.name = 'mysql'`; `post` is about to get its own database and is read very heavily. The split:

```sql
SELECT id FROM tag WHERE name = 'mysql';                    -- 1 row, cacheable for a long time
SELECT post_id FROM tag_post WHERE tag_id = 1234;           -- list of ids
SELECT * FROM post WHERE id = ANY(:ids);                    -- MySQL: WHERE id IN (...)
```

:::tradeoff[One JOIN or several single-table queries]{level=senior}
- **One JOIN**: one round-trip, the database sees the whole picture to choose an algorithm, and everything is read from one snapshot, so it's consistent.
- **Split queries**: per-entity caching works well, a table can move to another service/shard easily. The cost: more round-trips, data across queries can be inconsistent outside a shared transaction, the application combines and paginates.
- A very long `IN` costs parsing and can hit limits (the PostgreSQL JDBC driver allows at most 32,767 parameters per statement); use `= ANY(?)` with a single array parameter. Don't let the split turn into N+1.
:::
::::

## 7. Partitioning a table

**Key idea:** separate physical pieces still queried as one table; it only pays off when queries filter on the partition key.

Here that means splitting rows by a **partition key** (e.g. `bookings` by month of `book_date`); **pruning** is the planner skipping partitions that can't contain the rows you want.

**Partition or shard:**

| | Partitioning | Sharding |
| --- | --- | --- |
| Scope | Pieces inside **one** server | Pieces across **many** servers |
| Purpose | Read less (pruning), cheap removal of old data | Spread write load and storage beyond one machine |
| When the server dies | Every partition is gone | Only the shards on that server |

An experiment on PostgreSQL with `bookings_p` partitioned by month (15 partitions):

```sql
CREATE TABLE bookings_p (
  book_ref     char(6) NOT NULL,
  book_date    timestamptz NOT NULL,
  total_amount numeric(10,2) NOT NULL,
  PRIMARY KEY (book_ref, book_date)            -- must include the partition key
) PARTITION BY RANGE (book_date);
CREATE TABLE bookings_p_201703 PARTITION OF bookings_p FOR VALUES FROM ('2017-03-01') TO ('2017-04-01');
-- ... one partition per month (a DO loop or the pg_partman extension), plus a DEFAULT partition
CREATE INDEX ON bookings_p (book_date);        -- created on every partition
```

| Experiment | Plain `bookings` | `bookings_p` |
| --- | --- | --- |
| `count(*)` for one month | Seq Scan of the whole table, 13,376 pages, 188 ms | Scans only `bookings_p_201703`, 1,064 pages, 11.6 ms |
| `WHERE book_ref = '00A1B2'` (no partition key) | 1 Index Scan | **15** Index Scans, one per partition |
| Removing July 2016 (64,981 rows) | `DELETE` 316 ms, generates WAL and dead tuples | `DETACH PARTITION` 2 ms |

:::pitfall[On a partitioned table, PRIMARY KEY and UNIQUE must include the partition key]{level=senior}
Uniqueness is only checked **within each partition**: `PRIMARY KEY (book_ref)` fails with *must include all partitioning columns*. The PK becomes `(book_ref, book_date)`, and `book_ref` is **no longer guaranteed** unique across the table.
:::

:::pitfall[Queries that don't filter on the partition key read every partition]{level=mid}
Looking up by `book_ref` produces 15 Index Scans; wrapping the key in a function (`WHERE date(book_date) = ...`) kills pruning too. If most main queries lack the key, don't partition.
:::

**Choose a partition key** that gives roughly even partitions (no "hot" partition) and that the main queries filter on.

| Type | Use when |
| --- | --- |
| RANGE on time | Data has a lifecycle |
| LIST on tenant | Queries always stay within one tenant |
| HASH | You need even spread with no natural range |

**Partition first**; shard only when one node (even with read replicas) can't handle the write load or the data size.

::::deep[Partitioning constraints, MySQL partitioning and Redis Cluster]
**Partition or shard.** Partitioning: the application doesn't need to know, transactions and joins work as usual, but it does **not** add write capacity, RAM or storage beyond one machine. Sharding: the application must know (or go through middleware such as Vitess or Citus), and a failure only affects part of it; the cost is cross-shard transactions/joins that are very expensive or unavailable, a wrong shard key that nearly means starting over, and complex rebalancing. Partitioning also allows per-piece maintenance.

**Vertical partitioning** splits columns (moving a long, rarely read `description` into a side table); this post only covers horizontal.

**Global uniqueness.** With PK `(book_ref, book_date)`, two bookings with the same code in different months can both be inserted. Ways out: a partition key that's part of the natural key, globally unique ids (a sequence, UUIDv7), or a small side table that enforces global uniqueness. Foreign keys pointing at a partitioned table must reference the whole `(book_ref, book_date)`; MySQL doesn't support foreign keys on partitioned InnoDB tables at all.

**Pruning.** Only happens when `WHERE` has a condition on the partition key that the planner (or the executor, for run-time parameters) can use. 500 partitions means 500 index descents, plus planning time that grows with the partition count. Before partitioning, list the main queries.

**NoSQL.** The same idea as RANGE on time: a composite partition key `(channel_id, bucket)` where the bucket is a time window, so a busy channel's partition doesn't grow forever; see [Designing a Discord-style chat system](/en/posts/thiet-ke-he-thong-chat-discord).

**MySQL partitioning** supports RANGE, LIST, HASH, KEY and RANGE/LIST COLUMNS. Limits:

- At most **8,192** partitions per table since 5.6.7 (the often-quoted 1,024 is from older versions).
- PK/unique keys must include every column in the partitioning expression: `PRIMARY KEY (id)` with `PARTITION BY RANGE (YEAR(created_at))` fails with error 1503.
- No foreign keys and no FULLTEXT.

That's why many teams only use it for time-based log/event tables, to drop old data.

Redis Cluster is a small, easy-to-observe example of sharding: keys hash into 16,384 slots split across the masters, clients get redirected with `MOVED`/`ASK`, and multi-key commands only work when the keys share a slot (hash tags); see [Redis: persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).

Choosing a shard key, four case studies and resharding without downtime are in [Sharding: choosing a shard key and resharding](/en/posts/sharding-chon-shard-key-va-resharding); when to switch to NoSQL, NewSQL or columnar storage altogether is in [Choosing a database: SQL, NoSQL, NewSQL](/en/posts/chon-database-sql-nosql-newsql).
::::

## 8. Case study: what to do with a table that's too big

**Key idea:** measure first, and move up a step only when the current one isn't enough; each step is more expensive and harder to undo.

| Step | Cost |
| --- | --- |
| 1. Rewrite the query | Next to nothing |
| 2. Index | Slower writes, more storage |
| 3. Archive | An archive job |
| 4. Cache | Invalidation, stale data |
| 5. Read replicas | Replication lag |
| 6. Partition / shard | Unique-key constraints; sharding loses joins/transactions |
| 7. A different database | Another system, data sync |

**Example** (illustrative): `bookings` at 800 million rows and 600 GB, the "booking history" API's p95 up from 50 ms to 900 ms. The culprits were a deep `OFFSET` and a missing `(passenger_id, book_date)` index: steps 1–2 brought p95 back to 60 ms.

In an interview: ask for numbers (size, read/write ratio, main queries, hot data) first; don't say "shard" right away.

::::deep[What each step solves, and the rest of the example]
| Step | Solves | Cost |
| --- | --- | --- |
| 1. Rewrite the query | Non-sargable predicates (conditions that can't use an index), `SELECT *`, deep `OFFSET`, N+1 | Next to nothing |
| 2. Index | Missing index, wrong column order, missing covering index | Slower writes, more storage |
| 3. Archive | 90% of the data nobody reads, bloating indexes and hurting the cache | An archive job, rules for accessing old data |
| 4. Cache | Repeated reads of the same data | Invalidation, stale data |
| 5. Read replicas | Read load beyond one node | Replication lag, read-after-write issues |
| 6. Partition / shard | Data lifecycle, pruning / write load beyond one node | Unique-key constraints, queries without the key; sharding loses joins/transactions |
| 7. A different database | Analytics over the whole history | Another system, data sync (CDC: reading changes from the database's log and pushing them to another system) |

- In the example, someone proposed sharding and the nightly report was overrunning. 85% of the data was older than 18 months and only read by reports: monthly partitions to detach, reports moved to an analytics database. No sharding needed.
- Query, index: cheap, easy to undo, solve most incidents.
- Archive, cache: shrink the hot data, at the cost of jobs and invalidation.
- Replicas, partitions, shards, other databases: change the architecture (lag, schema constraints, operational cost) and are very hard to undo.
::::

## Exercises

### Exercise 1: An effective strategy for archiving old data

**Task:** design a strategy for archiving old data in the `bookings` table, keeping the latest 18 months in the main table.

::::deep[Solution to exercise 1: partition + detach, batched deletes, summary tables]
Ask first: does old data still need to be queried, how long must it be kept by law, do you have to erase personal data on request? Three approaches:

1. **Monthly partitions + detach/drop**: each month, `ALTER TABLE bookings DETACH PARTITION bookings_2024_05 CONCURRENTLY` (PostgreSQL 14+, doesn't block queries), export the detached table to Parquet on object storage, then `DROP TABLE`. Almost no I/O on the main table; requires partitioning from the start or a big migration.
2. **Batched deletes** when partitioning isn't possible: `DELETE ... WHERE id IN (SELECT id ... WHERE book_date < ? ORDER BY id LIMIT 5000)`, commit per batch, pause between batches, watch replication lag, copy to an archive table before deleting (MySQL has `pt-archiver`). Slow, lots of WAL/binlog, needs `VACUUM` afterwards.
3. **Summary tables** by day/month for reporting, with the detail archived.
::::

Safe batched deletion is covered in depth in [Deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

## Remember

- [ ] Nested loop needs an index, hash join needs memory; read `Batches: 4`.
- [ ] `work_mem` applies per node; raise it only for the reporting job.
- [ ] PostgreSQL uses merge joins; MySQL has none.
- [ ] Conditions on the right-hand table of a `LEFT JOIN` go in `ON`.
- [ ] Partitioning: the PK includes the key, queries must filter on it; only sharding adds write capacity.
- [ ] A huge table: ask for numbers, then climb the ladder.

## Useful phrases for interviews

- "The planner chose a nested loop because it expected only a handful of outer rows."
- "A hash join doesn't need an index, but it does need enough work_mem, otherwise it spills to disk in batches."
- "MySQL doesn't have a merge join, so I wouldn't carry that intuition over from Postgres."
- "That filter belongs in the ON clause; in WHERE it silently turns the left join into an inner join."
- "I'd use EXISTS here; joining and then adding DISTINCT just to remove duplicates is wasted work."
- "Partitioning helps us read less and drop old data cheaply, but it doesn't give us more write capacity."
- "Before partitioning, I'd check that the main queries actually filter on the partition key."
- "Let's go up the ladder one step at a time: query, index, archive, cache, replicas, and only then partitioning or sharding."
