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

You write `JOIN`; the database decides **how** to combine the two tables. For the same `bookings JOIN tickets`, a nested loop can take 3.7 seconds while a hash join takes 0.7; change the filter and the ranking can flip. The first half of this post covers the three join algorithms, how to recognize them in a plan, and the traps in writing joins. The second half is about partitioning: splitting a large table into pieces, how that differs from sharding, and why it sits near the bottom of the list of things to try when a table gets too big.

Read first: join syntax in [ERD, JOIN, GROUP BY](/en/posts/database-erd-join-group-by), indexes in [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3), and reading plans in [part 1](/en/posts/sql-chay-the-nao-va-execution-plan). The PostgreSQL 16 and MySQL 8.4 plans below are real output from my runs on the dataset from [part 2](/en/posts/explain-analyze-postgres-thuc-hanh) (2.1 million `bookings`, 3.1 million `tickets`).

## 1. Nested loop join

For each row of the outer table, find the matching rows in the inner table:

```text
for each row b in bookings where <conditions on b>:           -- outer
    for each row t in tickets where t.book_ref = b.book_ref:  -- inner: index lookup if available
        emit (b, t)
```

Cost ≈ outer rows × the cost of one inner lookup. With an index on the inner join column, each lookup is a few pages; without one, every outer row means a full scan of the inner table. So **an index on the inner table's join column** is what makes a nested loop viable. A nested loop works with any join condition (`<`, `BETWEEN`, `LIKE`) and returns its first row almost immediately, which suits `LIMIT` well.

Forcing PostgreSQL into a nested loop for the 132,789 bookings with `total_amount >= 500000`:

```text
Nested Loop  (actual time=1.378..428.104 rows=196171 loops=1)
  ->  Seq Scan on bookings b  (actual time=1.360..104.560 rows=132789 loops=1)
        Filter: (total_amount >= '500000'::numeric)
  ->  Index Only Scan using tickets_book_ref_idx on tickets t  (actual time=0.002..0.002 rows=1 loops=132789)
        Index Cond: (book_ref = b.book_ref)
```

Each lookup takes only 0.002 ms, but multiplied by `loops=132789` that's about 270 ms.

**Block nested loop (BNL).** When the inner table has no index, MySQL before 8.0.20 collects outer rows in a **join buffer** (`join_buffer_size`) and scans the inner table once per full buffer, comparing in memory. If `t1 JOIN t2` yields 10 rows, a plain nested loop typically scans `t3` 10 times; with a join buffer holding all 10 rows, it scans once. Since **MySQL 8.0.20, BNL has been replaced entirely by hash join**; seeing `Using join buffer (Block Nested Loop)` means an old MySQL version.

## 2. Hash join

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

The **build** phase reads the smaller input into a hash table keyed on the join column; the **probe** phase streams the larger input row by row and looks each one up. Cost is roughly O(n + m) and **no index is needed**. In exchange it needs memory, only works for equality conditions (in PostgreSQL), and can't return a row until the build is finished.

```text
Hash Join  (actual time=148.566..728.749 rows=196171 loops=1)
  Hash Cond: (t.book_ref = b.book_ref)
  ->  Seq Scan on tickets t  (actual time=0.084..267.757 rows=3100000 loops=1)
  ->  Hash  (actual time=147.911..147.912 rows=132789 loops=1)
        Buckets: 262144  Batches: 1  Memory Usage: 7106kB
        ->  Seq Scan on bookings b  (actual time=4.577..128.159 rows=132789 loops=1)
              Filter: (total_amount >= '500000'::numeric)
```

The `Hash` node is the build phase: 7 MB, and `Batches: 1` means it fit in memory. Lower `work_mem` to 1 MB and it becomes `Batches: 4  Memory Usage: 1772kB` with `temp written=327`.

**Spilling to disk (Grace hash join).** When the build input doesn't fit in memory, both inputs are split into N partitions by a second hash function on the join key, written to temp files, and then each pair of partitions i is joined; a row can only match rows in the same partition, so the result is still correct, at the cost of an extra round of disk reads and writes. MySQL does the same with "chunk files" once `join_buffer_size` (256 KB by default) is exceeded. PostgreSQL 11+ adds **Parallel Hash**: several workers build one shared hash table.

**Early filtering.** For `t1 JOIN t2 ON t1.a = t2.a WHERE t1.b > 3 AND t2.c < 4`, MySQL 8.4's `EXPLAIN FORMAT=TREE` shows `Filter: (t1.b > 3)` under the `Hash` node and `Filter: (t2.c < 4)` under the probe side: the hash join filters both inputs before combining them.

The MySQL team's TPC-H-style benchmark for the hash join launch (8.0.18) showed queries going from over 400 seconds with BNL down to around 2.5 seconds.

:::pitfall[Hash joins need no index but do need memory, and work_mem applies per node]{level=senior}
"Both nested loop and hash join benefit from indexes" isn't quite right: a nested loop **needs** an index on the inner join column; a hash join doesn't use an index to combine rows, and an index only helps it if it's used to filter an input. What a hash join needs is memory: exceed `work_mem` (PostgreSQL) or `join_buffer_size` (MySQL) and it spills to disk, visible as `Batches > 1` and `temp read/written`. Don't raise `work_mem` globally too far: it's a limit **per Sort/Hash node** of every query (hashes also get `hash_mem_multiplier`, 2 by default since PostgreSQL 15), so 200 connections × 3 nodes × 256 MB can exhaust the server's RAM. `SET LOCAL work_mem = '256MB'` for the reporting job alone is safer.
:::

## 3. Merge join

Sort both inputs by the join key, then walk them side by side with two pointers: advance whichever side has the smaller key, emit a joined row when they're equal. If both inputs **already come sorted** from an index, the sort disappears. PostgreSQL picks a merge join when `ORDER BY` matches the join key and both sides are indexed:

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

No Sort, no hash table, and it stops after 100,000 rows. Drop the `ORDER BY ... LIMIT` (count everything) and the planner goes back to a hash join.

:::pitfall[MySQL has no merge join; PostgreSQL uses it all the time]{level=mid}
"Merge joins are rarely used because sorting is expensive" is only true of MySQL, and in fact MySQL has **no** sort-merge join at all: its optimizer has nested loops (plus variants such as batched key access) and, since 8.0.18, hash joins. PostgreSQL, SQL Server and Oracle all have merge joins and choose them fairly often: when both inputs are already sorted by an index, when the result needs `ORDER BY` on the join key, or when both inputs are huge and a hash table wouldn't fit in memory. Don't carry an observation about one database over to another without looking at the plan.
:::

## 4. Comparison and a Java simulation

An in-memory simulation (Java 21, 200,000 persons, 2,000 countries) makes the complexity visible. A nested loop without an index is two nested `for` loops, O(n × m); an index nested loop replaces the inner loop with a `TreeMap.get`, O(n log m). The hash join looks like this; the merge join is two pointers over two sorted lists as described in section 3 (the full version handles duplicate keys on both sides).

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

Inside a database the gaps are smaller, because the dominant cost is reading pages. Measured with `\timing` on PostgreSQL (warm cache, no parallelism):

| Query | Hash join | Nested loop + index |
| --- | --- | --- |
| 6% of bookings (`total_amount >= 500000`), ~196,000 result rows | 300–390 ms | ~395 ms |
| All 2.1 million bookings × 3.1 million tickets | **685 ms** | **3,750 ms** |

:::tradeoff[Nested loop, hash join or merge join]{level=senior}
- **Nested loop**: best when the outer side is small and the inner side has an index on the join column; returns the first row immediately (good for `LIMIT` and paginated APIs); works with any join condition. A disaster when the outer side is larger than estimated or the inner index is missing.
- **Hash join**: best for joining most of two large tables on an equality with no suitable index (reports, ETL). Needs memory for the smaller input, spills to disk when short; returns nothing until the build is done.
- **Merge join** (PostgreSQL): good when both sides are already ordered by the key or the result needs `ORDER BY` on the join key; light on memory. If it has to sort two large inputs, it usually loses to a hash join.
- The planner chooses based on row estimates. At the lab's 6% filter the two algorithms are practically tied; when a plan is bad, suspect the estimate before the algorithm.
:::

## 5. Writing joins that are correct and fast

**The order of tables in the query usually doesn't matter**: the optimizer reorders joins itself (PostgreSQL tries every order up to `join_collapse_limit` = 8 tables, and from 12 tables it switches to GEQO, which can choose poorly). The advice "join the big table to the small table" is vague: the planner picks the build/outer side from the row counts **after filtering**. Your job is to index the columns in `ON`, keep estimates accurate, and use hints (MySQL `/*+ JOIN_ORDER(...) */`, PostgreSQL `pg_hint_plan`) only as a last resort.

**ON vs WHERE.** With an `INNER JOIN`, putting a filter in `ON` or `WHERE` gives the same result; `WHERE` reads better. With a `LEFT JOIN` it's a different story:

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

`EXPLAIN` of the second query in PostgreSQL shows a plain `Hash Join`, not a `Hash Left Join`: the planner sees that the `WHERE` removes every NULL row and downgrades the `LEFT JOIN` to an `INNER JOIN`.

:::pitfall[A condition on the right-hand table in WHERE turns a LEFT JOIN into an INNER JOIN]{level=mid}
`LEFT JOIN orders o ON o.customer_id = c.id WHERE o.status = 'PAID'` no longer returns customers without a PAID order, because for them `o.status` is NULL and `NULL = 'PAID'` isn't true. This bug shows up in "all customers and their revenue" reports the moment someone adds a status filter. Conditions on the right-hand table of a `LEFT JOIN` belong in `ON`; put them in `WHERE` only when you really mean to filter (like `WHERE o.id IS NULL` to find customers with no orders). The tell in a PostgreSQL plan: you wrote `LEFT JOIN` but the plan says plain `Hash Join`/`Nested Loop`.
:::

:::tradeoff[JOIN, IN/EXISTS or JOIN + DISTINCT to filter by another table]{level=mid}
- **`JOIN` + `DISTINCT`**: easy to write, but duplicates rows when the other side has several matches (1–3 tickets per booking), then spends extra work removing the duplicates.
- **`EXISTS` / `IN (subquery)`**: says exactly "at least one", becomes a semi-join and stops at the first match. Usually the best choice for filtering on existence. A subquery also helps when it returns a very small set used to filter a large table.
- **`NOT IN (subquery)`**: a trap when the subquery can return NULL: a single NULL makes the result empty. Use `NOT EXISTS` (an anti-join).
- There's no absolute rule; compare with `EXPLAIN ANALYZE` on real data.
:::

## 6. Case study: join decomposition

**Context.** The "posts by tag" page runs `tag JOIN tag_post JOIN post WHERE tag.name = 'mysql'`. The system is gradually being split into services, `post` is about to get its own database, and post content is read very heavily.

**Option.** Split it into single-table queries and combine them in the application:

```sql
SELECT id FROM tag WHERE name = 'mysql';                    -- 1 row, cacheable for a long time
SELECT post_id FROM tag_post WHERE tag_id = 1234;           -- list of ids
SELECT * FROM post WHERE id = ANY(:ids);                    -- MySQL: WHERE id IN (...)
```

:::tradeoff[One JOIN or several single-table queries]{level=senior}
- **One JOIN**: one round-trip, the database sees the whole picture and picks the best algorithm, and everything is read from the same snapshot, so it's consistent.
- **Split queries**: per-entity caching works well, a table can move to another service or shard easily, each query is simple. The cost: more round-trips, data across queries can be inconsistent outside a shared transaction, the application has to combine and paginate, and a very long `IN` list costs parsing time and can hit parameter limits (the PostgreSQL JDBC driver allows at most 32,767 parameters per statement; use `= ANY(?)` with a single array parameter).
- Split when a service or cache boundary forces it; keep the JOIN when the tables share a database. Don't let the split turn into N+1 (one query per id).
:::

## 7. Partitioning a table

**Partitioning** splits one table's data into separate physical pieces that are still queried as a single table. **Vertical** partitioning splits columns (moving a long, rarely read `description` into a side table so the main table stays compact); **horizontal** partitioning splits rows by a **partition key**, e.g. `bookings` by month of `book_date`. "Partitioning" usually means the latter.

| | Partitioning | Sharding |
| --- | --- | --- |
| Scope | Pieces inside **one** server | Pieces across **many** servers |
| Application | Doesn't need to know | Must know (or go through middleware such as Vitess or Citus) |
| Main purpose | Read less (pruning), cheap removal of old data, per-piece maintenance | Spread write load and storage beyond one machine |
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
PostgreSQL and MySQL only check uniqueness **within each partition**, so every PK/unique constraint must include the partition key columns (`PRIMARY KEY (book_ref)` fails with *must include all partitioning columns*). Partition `bookings` by `book_date` and the PK becomes `(book_ref, book_date)`, and the database **no longer guarantees** that `book_ref` is unique across the table: two bookings with the same code in different months can both be inserted. Ways out: choose a partition key that's part of the natural key, generate globally unique ids (a sequence, UUIDv7), or keep a small side table that enforces global uniqueness. Foreign keys pointing at a partitioned table must reference the whole `(book_ref, book_date)`; MySQL doesn't support foreign keys on partitioned InnoDB tables at all.
:::

:::pitfall[Queries that don't filter on the partition key read every partition]{level=mid}
Pruning only happens when `WHERE` has a condition on the partition key that the planner (or the executor, for run-time parameters) can use. Looking up `bookings_p` by `book_ref` produces 15 Index Scans; with 500 partitions that's 500 index descents, and planning time grows with the partition count too. Before partitioning, list the main queries: if most of them don't include the partition key, partitioning will make them slower. Wrapping the partition key in a function (`WHERE date(book_date) = ...`) kills pruning just like it kills index use.
:::

**MySQL partitioning** supports RANGE, LIST, HASH, KEY and RANGE/LIST COLUMNS. Limits: at most **8,192** partitions per table since 5.6.7 (the often-quoted 1,024 is from older versions); PK/unique keys must include every column in the partitioning expression (`PRIMARY KEY (id)` with `PARTITION BY RANGE (YEAR(created_at))` fails with error 1503); no foreign keys and no FULLTEXT. That's why many teams only use it for time-based log/event tables, to drop old data.

**Choose a partition key** by **distribution** (roughly even partitions, no "hot" partition) and **access pattern** (do the main queries filter on it?): RANGE on time for data with a lifecycle, LIST on tenant when queries always stay within one tenant, HASH for even spread when there's no natural range.

:::tradeoff[Partition or shard]{level=senior}
- **Partition**: inside one server, no application changes, transactions and joins work as usual. It reduces what you read and manages data lifecycle, but does **not** add write capacity, RAM or storage beyond one machine, and when the server dies everything is gone.
- **Shard**: spreads write load and data across machines, and a failure only affects part of it. The cost: cross-shard transactions and joins are very expensive or unavailable, a wrong shard key nearly means starting over, rebalancing is complex, and you operate several clusters.
- Usually partition first; shard only when one node (even with read replicas) can no longer handle the write load or the data size.
:::

Redis Cluster is a small, easy-to-observe example of sharding: keys hash into 16,384 slots split across the masters, clients get redirected with `MOVED`/`ASK`, and multi-key commands only work when the keys share a slot (hash tags), the same "no cross-shard joins or transactions" limit as above; see [Redis: persistence, replication, Sentinel and Cluster](/en/posts/redis-persistence-replication-cluster).

## 8. Case study: what to do with a table that's too big

**Context** (an illustrative scenario). The `bookings` table has reached 800 million rows and 600 GB. The p95 of the "booking history" API went from 50 ms to 900 ms, the nightly report overruns, and someone proposes "let's shard".

**Principle.** Measure first (size, top queries, access patterns), then climb one step at a time, moving up only when the current step isn't enough. Each step is more expensive and harder to undo than the one before.

| Step | Solves | Cost |
| --- | --- | --- |
| 1. Rewrite the query | Non-sargable predicates, `SELECT *`, deep `OFFSET`, N+1 | Next to nothing |
| 2. Index | Missing index, wrong column order, missing covering index | Slower writes, more storage |
| 3. Archive | 90% of the data nobody reads, bloating indexes and hurting the cache | An archive job, rules for accessing old data |
| 4. Cache | Repeated reads of the same data | Invalidation, stale data |
| 5. Read replicas | Read load beyond one node | Replication lag, read-after-write issues |
| 6. Partition / shard | Data lifecycle, pruning / write load beyond one node | Unique-key constraints, queries without the key; sharding loses joins/transactions |
| 7. A different database | Analytics over the whole history | Another system, data sync (CDC) |

**Outcome.** The API was slow because of deep `OFFSET` and a missing `(passenger_id, book_date)` index: steps 1–2 brought p95 back to 60 ms. 85% of the data was older than 18 months and only read by reports: monthly partitions so old ones could be detached, and the reports moved to an analytics database. No sharding needed.

:::tradeoff[Climb the ladder instead of jumping straight to sharding]{level=senior}
- The first steps (query, index) are cheap, quick, easy to undo, and solve most performance incidents.
- Archiving and caching shrink the hot data but add jobs and stale-data/invalidation problems.
- Replicas, partitions, shards and other databases change the architecture: lag, schema constraints, operational cost, and they're very hard to undo.
- In an interview, answer "what would you do with a huge table" by asking for numbers (size, read/write ratio, main queries, how much of the data is hot) and then walking up the steps, instead of saying "shard" right away.
:::

## Exercises

### Exercise 1: An effective strategy for archiving old data

**Task (the course homework, paraphrased):** design a strategy for archiving old data in the `bookings` table, keeping the latest 18 months in the main table.

**Solution.** Ask first: does old data still need to be queried, how long must it be kept by law, do you have to erase personal data on request? Three approaches:

1. **Monthly partitions + detach/drop**: each month, `ALTER TABLE bookings DETACH PARTITION bookings_2024_05 CONCURRENTLY` (PostgreSQL 14+, doesn't block queries), export the detached table to Parquet on object storage, then `DROP TABLE`. Almost no I/O on the main table; requires partitioning from the start or a big migration.
2. **Batched deletes** when partitioning isn't possible: `DELETE ... WHERE id IN (SELECT id ... WHERE book_date < ? ORDER BY id LIMIT 5000)`, commit per batch, pause between batches, watch replication lag, copy to an archive table before deleting (MySQL has `pt-archiver`). Slow, lots of WAL/binlog, needs `VACUUM` afterwards.
3. **Summary tables** by day/month for reporting, with the detail archived.

Safe batched deletion is covered in depth in [Deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

## Interview questions

### Junior

:::interview[What join algorithms do databases use?]{level=junior}
Nested loop (for each outer row, find matching inner rows; good with an index on the join column), hash join (build a hash table from the smaller input and probe it with the larger one; good for large equality joins) and merge join (sort both inputs and walk them in step; PostgreSQL has it, MySQL doesn't).
:::

:::interview[Does it matter whether a condition goes in ON or WHERE?]{level=junior}
Not for an INNER JOIN. For a LEFT JOIN it does: a condition on the right-hand table in WHERE removes the NULL rows and effectively turns it into an INNER JOIN; to keep every row of the left table, put the condition in ON.
:::

### Mid

:::interview[When is a hash join better than a nested loop?]{level=mid}
When joining most of two large tables on an equality, especially without a suitable index on the join column. A nested loop wins when the outer side is small and the inner side is indexed, or when you need the first rows fast with LIMIT. In the lab, joining all 2.1 million × 3.1 million rows took 0.7 seconds with a hash join and 3.7 with a nested loop.
:::

:::interview[In a PostgreSQL plan, what does Batches: 4 on a Hash node mean?]{level=mid}
The build input didn't fit in `work_mem`, so the hash join split both inputs into 4 partitions by a hash of the key, wrote the ones it couldn't process yet to temp files, and joined them pair by pair; you'll see `temp read/written` with it. Options: raise `work_mem` for that session, shrink the build input's rows or columns, or accept it if the query isn't hot.
:::

### Senior

:::interview[You partition an orders table by created_at. What can break?]{level=senior}
PK/unique constraints must include `created_at`, so `order_id` is no longer guaranteed unique across the table, and foreign keys pointing at the table have to change. Queries by `order_id` or `customer_id` without `created_at` scan every partition. You need a job that creates next month's partition in advance (or a default partition), or inserts fail. Many partitions increase planning time. What you gain is time-based pruning and removing old data by detaching.
:::

:::interview[The main table has reached a few hundred million rows and is getting slow. How do you approach it?]{level=senior}
Measure first: size, top queries by total time, read/write ratio, how much of the data is hot. Then climb step by step: rewrite queries, add indexes, archive, cache, read replicas, partition/shard, a different database. Each step is more expensive and harder to undo than the previous one, so move up only when the previous step isn't enough and the numbers prove it.
:::

## Useful phrases for interviews

- "The planner chose a nested loop because it expected only a handful of outer rows."
- "A hash join doesn't need an index, but it does need enough work_mem, otherwise it spills to disk in batches."
- "MySQL doesn't have a merge join, so I wouldn't carry that intuition over from Postgres."
- "That filter belongs in the ON clause; in WHERE it silently turns the left join into an inner join."
- "I'd use EXISTS here; joining and then adding DISTINCT just to remove duplicates is wasted work."
- "Partitioning helps us read less and drop old data cheaply, but it doesn't give us more write capacity."
- "Before partitioning, I'd check that the main queries actually filter on the partition key."
- "Let's go up the ladder one step at a time: query, index, archive, cache, replicas, and only then partitioning or sharding."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
