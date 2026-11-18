---
title: "Inside an index: B-trees, B+trees, clustered tables, heaps and choosing a primary key"
description: "Why databases use B+trees, how an InnoDB clustered index differs from a PostgreSQL heap, how unique indexes treat NULL, composite indexes with range predicates, bigint vs UUIDv4 vs UUIDv7 as a primary key, and maintaining indexes once they bloat."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [b-plus-tree, clustered-index, heap-table, primary-key-design, index-bloat, unique-index]
---

> **Indexes in depth** series: **1. Inside an index** · [2. Index types beyond the B-tree](/en/posts/cac-loai-index-gin-gist-lsm-bitmap)

A senior interview won't stop at "add an index and it gets faster". You'll be asked why InnoDB secondary indexes store the primary key instead of the row's address, what PostgreSQL pays for doing the opposite, why a UUIDv4 primary key is slow, and what's wrong with "the B+tree gets unbalanced, so rebuild it". Every number in this post comes from real runs on PostgreSQL 16 and MySQL 8.4.

Read first: [Indexes, EXPLAIN, N+1 and pagination](/en/posts/database-phan-3) (leftmost prefix, covering indexes, sargability). The hands-on parts on hash indexes, `LIKE`, composite column order and `INCLUDE` live in the [index lab on the airline dataset](/en/posts/explain-analyze-postgres-thuc-hanh) and aren't repeated here.

## 1. Keys vs indexes

- A **key** is a **constraint**: primary key = not null and unique; unique key = unique; foreign key = the value must exist in the parent table.
- An **index** is a **data structure**: a sorted copy of a few columns plus a pointer back to the row, trading disk space and write cost for read speed.

They meet because the database **enforces** constraints with indexes: checking "does this value already exist?" without an index would mean scanning the whole table on every insert. So PRIMARY KEY and UNIQUE always come with an index. Foreign keys differ: InnoDB creates an index on the child column automatically, PostgreSQL **doesn't**.

## 2. B-trees and B+trees

A **B-tree** is a balanced multi-way search tree: all leaves sit at the same depth, a node with k children holds k−1 sorted keys, search/insert/delete are O(log n), and **every node, internal ones included, carries the data** for its keys.

A **B+tree** (used by InnoDB, PostgreSQL, SQL Server and Oracle) keeps **data, or row pointers, only in the leaves**; internal nodes hold nothing but separator keys. The leaves form a **linked list**, so a range scan finds its starting point and then walks sideways.

```mermaid
flowchart TB
  R["Internal: 30 | 90"] --> A["Internal: 8"]
  R --> B["Internal: 40"]
  R --> C["Internal: 99"]
  A --> L1["Leaf: 1"]
  A --> L2["Leaf: 8, 20"]
  B --> L3["Leaf: 30"]
  B --> L4["Leaf: 40, 44"]
  C --> L5["Leaf: 90"]
  C --> L6["Leaf: 99, 150"]
  L1 -.-> L2 -.-> L3 -.-> L4 -.-> L5 -.-> L6
```

| | B-tree | B+tree |
| --- | --- | --- |
| Data | In every node | Only in leaves |
| Single-key lookup | May stop early | Always reaches a leaf, uniform cost |
| Range, `ORDER BY` | Walks up and down the tree | Walks sideways along the leaves |
| Internal fan-out | Small (nodes also carry data) | Large (keys only) |

**Doing the height math.** A node is a page (16 KB in InnoDB, 8 KB in PostgreSQL).

- InnoDB, `BIGINT` PK: an internal entry is about 8 bytes of key plus a 6-byte page number, so roughly 1,170 pointers per page. With ~1 KB rows a leaf holds ~15 rows. Three levels: 1,170 × 1,170 × 15 ≈ **20 million rows**.
- PostgreSQL, measured in section 5: a `bigint` PK index on 1 million rows has 2,733 leaf pages (~366 entries per leaf) and `tree_level = 2`, meaning root, one internal level, then leaves.

The upper levels almost always sit in RAM, so a lookup usually costs a single disk read, at the leaf.

:::tradeoff[B+tree or B-tree for a database index]{level=mid}
- **B-tree** (data in every node): a lookup can occasionally stop early, but the fan-out is small, so the tree is taller, and range scans have to move up and down the tree.
- **B+tree** (data only in leaves, leaves linked): fan-out in the thousands, so 20 million rows fit in 3 levels; range scans and `ORDER BY` just walk the leaves; every lookup costs exactly the tree height, which makes it predictable.
- Databases choose the B+tree because OLTP queries are mostly equality, range and sort over data bigger than RAM, where every tree level may be a disk read.
:::

## 3. Clustered indexes and heaps

**InnoDB: the table is the clustered index.** The table is a B+tree ordered by the PK, with whole rows in its leaves. A secondary index stores the column value **plus the PK value** in its leaves, so reading through a secondary index means walking two trees.

```mermaid
flowchart LR
  Q["WHERE email = ?"] --> S["Secondary index on email: leaves hold email and PK"]
  S -->|"PK = 4791"| C["Clustered index on PK: leaves hold the full row"]
  C --> R["Full row"]
```

**PostgreSQL: the table is a heap.** Rows sit in pages in insertion order; every index, the PK included, stores a **TID** (page number + slot) in its leaves. One tree walk, then a direct jump into the heap. `CLUSTER` only reorders the table once.

:::pitfall[InnoDB doesn't let you pick any column as the clustered index]{level=mid}
The slides say "the clustered index defaults to the PK, but you can choose other columns". That's true for **SQL Server** (`CREATE CLUSTERED INDEX` on any column) and **false for InnoDB**, where the order is fixed: (1) the primary key; (2) without a PK, the first unique index whose columns are all `NOT NULL`; (3) failing that, a hidden 6-byte `DB_ROW_ID` (`GEN_CLUST_INDEX`). Verified on MySQL 8.4: a table with only `UNIQUE (code)` and `code NOT NULL` shows exactly one index, `uq_code`, in `mysql.innodb_index_stats`, because it has become the clustered index. To change the clustering column in InnoDB, change the PK. PostgreSQL has no permanent clustered index at all.
:::

**Why does InnoDB store the PK instead of an address?** Row locations in InnoDB move constantly (page splits, merges, rebuilds); storing the PK means a moved row never forces secondary index updates. PostgreSQL made the opposite choice and pays on the write side: with MVCC, **every `UPDATE` writes a new row version at a new TID**, so every index needs a new entry, even indexes on columns that didn't change. The escape hatch is the **HOT update**: if the update touches no indexed column **and** the page has free space, the new version stays on the same page and no index is touched. Lab: a 100,000-row table with an index on `status`, updating 50,000 rows:

| Table | Column updated | `fillfactor` | HOT updates |
| --- | --- | --- | --- |
| `h100` | `note` (not indexed) | 100 | 0 / 50,000 |
| `h80a` | `note` (not indexed) | 80 | 12,506 / 50,000 |
| `h80b` | `status` (indexed) | 80 | 0 / 50,000 |

Full pages can't do HOT; leaving 20% free got 25% HOT (updating consecutive rows used up each page's free space; scattered updates with autovacuum cleaning up do much better); touching an indexed column is never HOT.

:::tradeoff[Secondary indexes pointing at the PK (InnoDB) or at a physical location (PostgreSQL)]{level=senior}
- **InnoDB, leaves hold the PK:** moving a row never touches secondary indexes; updating non-indexed columns touches no index. The cost: reading through a secondary index is **two tree walks**, and a fat PK (16-byte UUID, composite key) bloats **every** secondary index.
- **PostgreSQL, leaves hold a TID:** one tree walk per read, and all indexes are equal. The cost: every non-HOT update adds an entry to **every** index, which means write amplification, bloat and more WAL.
- In 2016 Uber published why it moved a large system from PostgreSQL to MySQL, mainly write amplification on heavily indexed, constantly updated tables, plus the physical replication of that era. The lesson isn't "MySQL is better"; it's that the storage model has to fit the workload: on PostgreSQL, keep update-heavy tables lightly indexed, avoid indexing columns that change often, and lower the `fillfactor`.
:::

## 4. Unique indexes and NULL

In standard SQL, NULL is not equal to NULL, so:

| Database | Multiple NULLs in a UNIQUE column |
| --- | --- |
| MySQL InnoDB | Allowed (verified: two `email = NULL` rows insert fine) |
| PostgreSQL | Allowed, unless you declare `NULLS NOT DISTINCT` (15+) |
| SQL Server | Only one NULL; for more, use a filtered index `WHERE col IS NOT NULL` |

```sql
CREATE UNIQUE INDEX acc_email ON acc (email);                     -- many NULLs allowed
CREATE UNIQUE INDEX acc_phone ON acc (phone) NULLS NOT DISTINCT;  -- one NULL only
INSERT INTO acc VALUES (1, NULL, NULL), (2, NULL, '1');           -- OK
INSERT INTO acc VALUES (3, NULL, NULL);
-- ERROR: duplicate key value violates unique constraint "acc_phone"
```

:::pitfall[A unique constraint on a nullable column doesn't stop duplicates the way you think]{level=mid}
`UNIQUE (tenant_id, external_ref)` with a nullable `external_ref` allows any number of `(1, NULL)` rows on MySQL and PostgreSQL. If the business rule is "at most one record without a reference per tenant", declare the column `NOT NULL` with a meaningful default, or use `NULLS NOT DISTINCT` (PostgreSQL 15+), or a partial unique index `ON t (tenant_id) WHERE external_ref IS NULL`. When you **do** want many NULLs (unverified emails), say so in a comment so the next person doesn't "fix" it.
:::

The slides recommend `NOT NULL` indexed columns because NULLs "take space". The space part is negligible (a NULL is one bit in the null bitmap); the real reason is semantics: `NOT IN` against a subquery containing NULL returns nothing, and unique indexes allow many NULLs.

## 5. Choosing a primary key: bigint, UUIDv4 or UUIDv7

**Increasing** keys always insert into the rightmost leaf: when a page fills up, a new page is started and the old one stays full. **Random** keys insert in the middle of the tree: full pages get **split in half**, each half ~50% full, scattered across RAM and disk.

PostgreSQL 16 lab, 1 million rows per table. UUIDv7 is hand-rolled in PL/pgSQL (48 bits of milliseconds + 12 bits of sub-millisecond fraction + random bits, like PostgreSQL 18's `uuidv7()`):

| Primary key | PK size | Leaf density | `leaf_fragmentation` | WAL for 200,000 more inserts |
| --- | --- | --- | --- | --- |
| `bigint` identity | 21 MB | 90% | 0 | 27 MB |
| UUIDv4 (`gen_random_uuid()`) | 38 MB | 71% | 50% | 60 MB |
| UUIDv7 | 30 MB | 90% | 0 | 30 MB |

InnoDB lab on MySQL 8.4, 1 million rows, plus a secondary index on `email`:

| Primary key | Clustered index | Secondary on `email` | Insert time |
| --- | --- | --- | --- |
| `BIGINT AUTO_INCREMENT` | 41 MB | 48 MB | 2.7 s |
| random `BINARY(16)` (v4-style) | 80 MB | 62 MB | 4.4 s |
| `UUID_TO_BIN(UUID(), 1)` (time-ordered) | 50 MB | 62 MB | 2.7 s |

The `email` index grows with the PK (62 MB vs 48 MB) even though nobody touched it, because secondary leaves carry a copy of the PK. (UUIDv7 insert time on PostgreSQL was dominated by the hand-written PL/pgSQL function, so it's left out.)

:::pitfall[A UUIDv4 primary key causes page splits, index bloat and double the WAL]{level=senior}
Random keys land in the middle of the B+tree, full pages split in half and leave pages 50–70% full. Measured on 1 million rows: the InnoDB clustered index is 80 MB with random UUIDs vs 41 MB with `BIGINT AUTO_INCREMENT`; PostgreSQL writes 60 MB of WAL for 200,000 inserts vs 30 MB with UUIDv7, because the first change to each page after a checkpoint writes the whole page to WAL, and with scattered keys every page is a "first change". Once the index outgrows RAM, every insert also costs a random read. If IDs must be generated client-side, use **UUIDv7** (or ULID), stored as `uuid`/`BINARY(16)`, never `varchar(36)`.
:::

:::tradeoff[Increasing bigint, UUIDv4, UUIDv7/ULID or Snowflake]{level=senior}
- **`bigint` identity:** smallest, sequential inserts. Downsides: you need the database to get an ID, and it leaks volume and is guessable (`/orders/1001` → try `1002`).
- **UUIDv4:** generated anywhere, unguessable, but fully random, so page splits as in the lab.
- **UUIDv7/ULID:** 48 bits of time up front, so nearly increasing, and still generated anywhere (UUIDv7 is RFC 9562). Downsides: 16 bytes, leaks creation time. PostgreSQL 18 has `uuidv7()`; JDK 21 doesn't.
- **Snowflake (64 bits: time + machine id + counter):** a `bigint` that's generated in a distributed way, but you must hand out unique machine ids and you depend on the clock.
- Sensible default for one service on one database: `bigint` PK, plus a unique UUIDv7 column if you need a public ID. IDs generated in many places: UUIDv7 as the PK.
:::

A minimal UUIDv7 generator in Java 21, with a 12-bit counter to keep order within the same millisecond:

```java
import java.security.SecureRandom;
import java.util.UUID;
import java.util.concurrent.locks.ReentrantLock;

public final class UuidV7 {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final ReentrantLock LOCK = new ReentrantLock();
    private static long lastMillis = -1;
    private static int counter;                       // 12 bits in the rand_a field

    public static UUID next() {
        long millis; int seq;
        LOCK.lock();
        try {
            millis = System.currentTimeMillis();
            if (millis <= lastMillis) {               // same millisecond or clock went back
                millis = lastMillis;
                if (++counter > 0xFFF) { millis = ++lastMillis; counter = 0; }
            } else {
                lastMillis = millis;
                counter = RANDOM.nextInt(0x400);      // random start, leaves room to grow
            }
            seq = counter;
        } finally {
            LOCK.unlock();
        }
        long msb = (millis << 16) | 0x7000L | seq;    // 48-bit time | version 7 | 12-bit counter
        long lsb = (RANDOM.nextLong() & 0x3FFFFFFFFFFFFFFFL) | 0x8000000000000000L; // variant
        return new UUID(msb, lsb);
    }
}
```

On JDK 21: 1 million IDs in ~160 ms, with the top 64 bits strictly increasing (compared **unsigned**). `ReentrantLock` avoids pinning virtual threads. In production, use a well-tested library.

## 6. Composite indexes with range predicates

**"You must have the leading column" is no longer absolute.** The slides conclude that an index on `(country, province, name)` can't serve a query filtering only on `province`. But **MySQL 8.0.13+** and **PostgreSQL 18** have **skip scan**: when the leading column has few distinct values (like `country`), the database hops through each leading value and seeks the second column within each group. MySQL 8.4, 1 million rows, index `(a, b)`, `a` has 100 values:

```text
EXPLAIN ANALYZE SELECT a, b, id FROM t WHERE b = 2;
-> Covering index skip scan on t using idx_ab over b = 2
   (actual time=0.016..0.391 rows=1000 loops=1)
```

`SELECT * ... WHERE b = 2` still scans the whole table: MySQL's skip scan requires the index to **cover** every column read. PostgreSQL 16 has no skip scan (Parallel Seq Scan, 18 ms); the PostgreSQL 18 behaviour couldn't be run in this lab.

**A range on the leading column (the slide quiz).** With an index on `(a, b)`: how many columns do `a > 1 AND b = 2`, `a >= 1 AND b = 2` and `a BETWEEN 2 AND 8 AND b = 2` use? The slides answer (a), (a, b), (a, b). Run on MySQL 8.4 with constants changed so the range is narrow enough to be chosen (with `a > 1` on data where `a` runs 0–99, the range covers 98% of the table and the optimizer scans the table):

| Predicate | `key_len` | Scanned range (`EXPLAIN FORMAT=TREE`) | Estimated entries scanned |
| --- | --- | --- | --- |
| `a > 97 AND b = 2` | 4 | `(97 < a)` | 37,722 |
| `a >= 97 AND b = 2` | 8 | `(97 <= a AND 2 <= b)` | 62,908 |
| `a BETWEEN 97 AND 99 AND b = 2` | 8 | `(97 <= a <= 99 AND b = 2)` | 38,702 |
| `a IN (97, 98, 99) AND b = 2` | 8 | three ranges `(a = 97 AND b = 2)`, … | 30 |

:::pitfall[A second column in key_len or Index Cond doesn't mean it narrows the scan]{level=senior}
With an index on `(a, b)` and `WHERE a >= 97 AND b = 2`, MySQL reports `key_len = 8` and PostgreSQL prints `Index Cond: ((a >= 97) AND (b = 2))`, matching the "(a, b)" answer. In reality `b` only positions the **starting point** `(97, 2)`; every entry with a larger `a` is still read and `b` is just filtered inside the index (Index Condition Pushdown). On 1 million rows: MySQL estimates 62,908 entries scanned and PostgreSQL's Bitmap Index Scan reads 38 index buffers; rewritten as `a IN (97, 98, 99) AND b = 2` it's 30 entries and 9 buffers. Look at the scanned range in `EXPLAIN FORMAT=TREE` or the buffers in `EXPLAIN (ANALYZE, BUFFERS)`.
:::

The slides also advise putting **high-cardinality columns first** because "the tree gets more branches". That's wrong: B+tree height depends on the total number of entries and the key length, not on column order. The correct rule and its numbers are in [step 5 of the index lab](/en/posts/explain-analyze-postgres-thuc-hanh). Switching to `(name, province, country)` as the slides suggest would also break `WHERE country = 'US'`.

## 7. Index maintenance

### 7.1. B+trees don't get unbalanced, they bloat

The slides say "a B+tree may become unbalanced over time, so rebuild it". B+trees are **always balanced** by the way splits and merges work; what degrades is **page density** (bloat) and **fragmentation**. PostgreSQL lab: a `bigint` PK index on 1 million rows, delete 90%, then `VACUUM`:

| State | `tree_level` | Leaf pages | Leaf density | Size |
| --- | --- | --- | --- | --- |
| Freshly built | 2 | 2,733 | 90% | 21 MB |
| After 90% `DELETE` + `VACUUM` | 2 | 2,733 | 9% | 21 MB |
| After `REINDEX INDEX CONCURRENTLY` | 1 | 274 | 90% | 2.2 MB |

:::pitfall[A B+tree never gets unbalanced; bloat is what you should watch]{level=mid}
Splits and merges keep every leaf at the same depth, so "the index got unbalanced" is the wrong diagnosis. What degrades is page density, measured with `pgstatindex()` (the `pgstattuple` extension): after deleting 90% of the rows, `VACUUM` only reclaims completely empty pages, so the 1-million-row PK index stays at 21 MB with 9% leaf density; `REINDEX INDEX CONCURRENTLY` brings it to 2.2 MB. Rebuild when you measure persistently low density, not on a calendar. MySQL: `OPTIMIZE TABLE` (a full InnoDB table rebuild). If bloat keeps coming back from deleting old data, fix the root cause with partitioning and dropping partitions.
:::

PostgreSQL's `fillfactor` defaults to 100 for tables and 90 for B-trees; lower the table `fillfactor` to 80–90 on update-heavy tables to leave room for HOT updates.

### 7.2. Building an index on a live table

- **PostgreSQL:** a plain `CREATE INDEX` blocks all writes for the whole build; in production use `CREATE INDEX CONCURRENTLY` (no write block, but two table scans, no transaction block, and it waits for open transactions).
- **MySQL 5.6+:** `ALTER TABLE t ADD INDEX idx (col), ALGORITHM=INPLACE, LOCK=NONE`. Before 5.6 you used `pt-online-schema-change` (shadow table + triggers) or `gh-ost` (binlog-based). `ALTER` algorithms and expand/contract are covered in [the database basics post](/en/posts/database).

:::pitfall[A failed CREATE INDEX CONCURRENTLY leaves an INVALID index behind]{level=senior}
If `CREATE UNIQUE INDEX CONCURRENTLY` hits duplicates or gets cancelled, the index still exists with `pg_index.indisvalid = false` (verified: the error says `could not create unique index`, yet `pg_index` still lists `acc_email | f`). An INVALID index is never used for reads but **is still maintained on writes**. After every failure: `DROP INDEX CONCURRENTLY` and retry; migration scripts should check `indisvalid`.
:::

:::pitfall[MySQL online ALTER TABLE can still freeze the whole table through the metadata lock]{level=senior}
`LOCK=NONE` allows reads and writes during the build, but at its start and end `ALTER` needs an **exclusive metadata lock** for a moment. If a long-running transaction (or a session that forgot to commit) holds a shared metadata lock, the `ALTER` waits, and **every new query** on the table, `SELECT` included, queues behind it. Prevention: set `lock_wait_timeout` to a few seconds and retry, and check `information_schema.innodb_trx` first. PostgreSQL has the same problem with `ACCESS EXCLUSIVE`: set `lock_timeout`.
:::

### 7.3. Unused indexes, prefix indexes, and when not to index

The slides say "limit the number of indexes". Better with data: `pg_stat_user_indexes` (`idx_scan = 0`) or `sys.schema_unused_indexes` (MySQL 8) list unused indexes; before dropping one, make sure the stats cover a long enough period and the index doesn't back a unique/foreign key or serve a replica. MySQL 8 has **invisible indexes** to switch one off as a trial.

MySQL **prefix indexes** (`INDEX (email(12))`) are smaller but can't cover a query, can't serve `ORDER BY` on the full column, and a `UNIQUE` prefix treats two strings sharing the first 12 characters as duplicates. PostgreSQL has no prefix indexes; use an expression index on `(left(email, 12))`.

**Don't index:** tiny tables; evenly distributed low-cardinality columns (unless you look up a rare value, then use a partial index); write-mostly tables such as raw logs; columns that never appear in `WHERE`, `JOIN`, `ORDER BY` or `GROUP BY`.

:::til[MySQL merges two indexes for an OR when both sides are indexed]{level=mid}
With `WHERE id = 1 OR age = 18` and no index on `age`, MySQL 8.4 scans the whole 1-million-row table (~112 ms). But `WHERE id = 1 OR name = 'user77'` with `name` indexed gives an **index merge**: scan `PRIMARY` for one side, `idx_name` for the other, deduplicate by row ID, 0.07 ms in total. PostgreSQL does the same with `BitmapOr`. `OR` doesn't kill indexes by itself; a side without an index does.
:::

## Exercises

### Exercise 1: Verify three claims from this post

Task (paraphrased): pick three claims about indexes; for each, give the statement, the SQL that tests it, the real result and an explanation.

**Claim 1: reading through a secondary index needs an extra step to fetch the row, and a covering index removes it.** PostgreSQL 16, table `t(id, a, b, c)` with 1 million rows, index `(a, b)`:

```sql
EXPLAIN (ANALYZE, BUFFERS) SELECT c FROM t WHERE a = 5 AND b BETWEEN 1 AND 50;
-- Bitmap Heap Scan, rows=500, Heap Blocks: exact=275, Buffers: 279
EXPLAIN (ANALYZE, BUFFERS) SELECT a, b FROM t WHERE a = 5 AND b BETWEEN 1 AND 50;
-- Index Only Scan using idx_ab, Heap Fetches: 0, Buffers: 5
CREATE INDEX idx_ab_inc ON t (a, b) INCLUDE (c);
-- first query again: Index Only Scan using idx_ab_inc, Buffers: 6
```

Needing column `c` means visiting 275 heap pages (the 500 rows are scattered); with every column in the index it's 5–6 pages.

**Claim 2: without the leading column a composite index is unusable, except via skip scan.** MySQL 8.4: `SELECT a, b, id ... WHERE b = 2` runs a covering index skip scan in 0.4 ms; `SELECT * ... WHERE b = 2` is `type: ALL` over 998,360 rows because skip scan requires a covering index. PostgreSQL 16: Seq Scan for both.

**Claim 3: implicit casts and functions on the column disable the index.** MySQL 8.4, table `u` with 1 million rows, indexed `code VARCHAR(20)`, `id INT` primary key:

| Query | Plan | Time |
| --- | --- | --- |
| `WHERE id = '500'` (numeric column, string literal) | PK lookup | ~0.04 ms |
| `WHERE code = '00000500'` | `Index lookup ... idx_code` | ~0.006 ms |
| `WHERE code = 500` (string column, numeric literal) | `Table scan` | ~114 ms |
| `WHERE LENGTH(name) = 6` | `Table scan` | ~102 ms |
| `WHERE id + 1 = 501` | `Table scan` | ~106 ms |

Comparing a string column to a number makes MySQL convert **every column value** to a number, so an index sorted as strings is useless; a numeric column compared to a string literal only converts the literal once. `code = 500` is also **semantically wrong**: `'500'`, `'0500'` and `'500abc'` all equal the number 500. Functions and arithmetic on the column fail the same way because the index stores raw values.

### Exercise 2: Choose a primary key for an orders table

Task (my own): an order service on PostgreSQL, 5 million orders a month, a mobile app that creates orders offline and syncs later (IDs generated on the client), and IDs that appear in public URLs.

Solution: rule out `bigint` as the only ID (clients can't generate it upfront, and it leaks order volume). Rule out UUIDv4 (the table will reach hundreds of millions of rows; the lab showed an ~80% larger index and double the WAL). Pick **UUIDv7** as the PK: clients can generate it, the index stays compact (30 MB, 90% leaf density), and the next ID can't be guessed; accept that it reveals creation time (orders already have `created_at`). Store it as `uuid`. When the table grows and old data must go, see [partitioning](/en/posts/join-algorithm-va-partition) and [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).

The slide's range quiz on composite indexes is solved in section 6.

## Interview questions

### Junior

:::interview[What's the difference between a key and an index?]{level=junior}
A key is a data constraint (PK, unique, foreign key); an index is a data structure for fast lookup. The database enforces PK and UNIQUE with indexes; for foreign keys, InnoDB creates an index on the child column automatically, PostgreSQL doesn't.
:::

:::interview[Why do databases use B+trees rather than binary trees or B-trees?]{level=junior}
Each node is a disk page. B+tree internal nodes hold only keys, so fan-out is in the thousands and 20 million rows fit in 3 levels; linked leaves make range scans and `ORDER BY` a sideways walk. Binary trees are far too tall; B-trees carry data in internal nodes, so their fan-out is smaller.
:::

:::interview[Does a unique index allow multiple NULLs?]{level=junior}
On MySQL and PostgreSQL, yes, because NULL isn't equal to NULL. SQL Server allows one NULL. PostgreSQL 15+ has `NULLS NOT DISTINCT` to treat NULLs as duplicates.
:::

### Mid

:::interview[What's a clustered index? Can InnoDB cluster on a column other than the primary key?]{level=mid}
A clustered index has whole rows in its leaves, so it defines the physical order; one per table. InnoDB doesn't let you choose: the PK, otherwise the first unique index with all columns `NOT NULL`, otherwise a hidden row id. SQL Server is the one that lets you cluster on a non-PK column. PostgreSQL uses a heap.
:::

:::interview[Why do InnoDB secondary indexes store the primary key rather than the row address?]{level=mid}
Row locations change on page splits, merges and rebuilds; storing the PK means moving a row never forces secondary index updates. The cost is a second lookup into the clustered index, and a fat PK makes every secondary index fat.
:::

:::interview[What is a HOT update in PostgreSQL, and how do you get more of them?]{level=mid}
If an update changes no indexed column and the page has room, the new version stays on the same page and no index gets a new entry. To get more: lower the table `fillfactor`, don't index frequently changing columns, keep autovacuum fast enough. Track `n_tup_hot_upd` in `pg_stat_user_tables`.
:::

:::interview[With an index on (a, b), can WHERE b = ? use the index?]{level=mid}
Usually not, because the leading column is missing. The exception is skip scan (MySQL 8.0.13+, PostgreSQL 18) when `a` has few values; MySQL also requires a covering index. If `WHERE b = ?` is a main query, create an index that starts with `b` instead of relying on skip scan.
:::

### Senior

:::interview[Why is a UUIDv4 primary key slow, and what would you use instead?]{level=senior}
Random keys insert into the middle of the tree, causing page splits, a bigger and fragmented index, and once the index outgrows RAM, a random read per insert. On 1 million rows: an 80 MB InnoDB clustered index vs 41 MB for bigint; PostgreSQL writes twice the WAL of UUIDv7. Use bigint if the database assigns IDs, UUIDv7/ULID/Snowflake if they're generated in a distributed way.
:::

:::interview[How do the InnoDB and PostgreSQL storage models affect index design?]{level=senior}
InnoDB: secondaries store the PK, reads cost two tree walks, so the PK should be short and increasing; updating non-indexed columns touches no index. PostgreSQL: indexes point to TIDs, reads cost one tree walk, but non-HOT updates add an entry to every index, so update-heavy tables need few indexes, a lower `fillfactor` and a well-tuned autovacuum.
:::

:::interview[Should you rebuild indexes regularly because B+trees become unbalanced?]{level=senior}
No. B+trees are always balanced; what degrades is bloat after mass deletes or updates. Measure with `pgstatindex`, rebuild deliberately with `REINDEX CONCURRENTLY` or `OPTIMIZE TABLE`; if bloat keeps coming back from time-based deletes, partition instead.
:::

:::interview[How would you add a unique index to a 200-million-row production table?]{level=senior}
Clean up duplicates first (`GROUP BY ... HAVING count(*) > 1`). PostgreSQL: `CREATE UNIQUE INDEX CONCURRENTLY`, watch `pg_stat_progress_create_index`, check `indisvalid`, then `ADD CONSTRAINT ... UNIQUE USING INDEX`. MySQL: `ALGORITHM=INPLACE, LOCK=NONE` with a small `lock_wait_timeout`, or gh-ost, after checking for long transactions. Run it off-peak and watch replication lag.
:::

## Useful phrases for interviews

- "Internal nodes only hold keys, so the fan-out is over a thousand and twenty million rows fit in three levels."
- "In InnoDB the table *is* the clustered index, so every secondary index carries a copy of the primary key."
- "Postgres pays on the write side: a non-HOT update has to touch every index on the table."
- "We lowered the fillfactor to leave room for HOT updates on that hot table."
- "Random UUIDs split pages all over the tree; a time-ordered UUIDv7 keeps inserts on the rightmost leaf."
- "The tree wasn't unbalanced, it was bloated; leaf density was down to nine percent."
- "`key_len` says both columns, but the second one only positions the start of the range."
- "Comparing a varchar column to a number forces an implicit conversion on every row, so the index is useless."
- "Before an online DDL I check for long-running transactions, otherwise the metadata lock queues every query."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
