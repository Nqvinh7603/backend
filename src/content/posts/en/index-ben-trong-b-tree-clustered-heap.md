---
title: "Inside an index: B-trees, B+trees, clustered tables, heaps and choosing a primary key"
description: "With UUIDv4 as the primary key of 1 million orders, the index is nearly twice the size and every insert writes twice the log. A look inside the B+tree explains why, and helps you pick a primary key and look after indexes on a live table."
date: 2026-11-18
area: database
level: senior
access: pro_only
kind: concept
series: backend-advanced
tags: [b-plus-tree, clustered-index, heap-table, primary-key-design, index-bloat, unique-index]
---

:::summary
An index is a sorted tree, so increasing keys are appended at the end while random keys squeeze into the middle and split pages. That is why a primary key should be `bigint` or UUIDv7. MySQL copies the primary key into every other index, and PostgreSQL may have to touch every index because you updated one column, so each has its own thing to watch.
:::

::::sheet
### Keys, indexes and the B+tree structure
A key is a constraint on the data, while an index is a structure for fast lookups. A **B+tree** keeps its data in linked leaves and usually fits 20 million rows in 3 levels.

```mermaid
flowchart TD
  R["Root: separator keys"] --> A["Inner node"]
  R --> B["Inner node"]
  A --> L1["Leaf: data"]
  A --> L2["Leaf: data"]
  B --> L3["Leaf: data"]
  L1 -->|range scan walks across| L2
  L2 --> L3
```

### InnoDB's clustered index and PostgreSQL's heap
InnoDB stores whole rows in the primary key tree (the **clustered index**), and secondary indexes store only the PK, so a lookup walks two trees. PostgreSQL stores rows in a heap, and every index points to a physical location (TID).

| | InnoDB | PostgreSQL |
| --- | --- | --- |
| Rows live in | PK tree leaves | The heap |
| Secondary indexes store | PK | TID |
| What to aim for | Short, increasing PK | Few indexes on heavily updated tables |

### UNIQUE constraints and NULL values
NULL isn't treated as equal to NULL, so a UNIQUE column usually allows many NULLs.

- MySQL InnoDB: multiple NULLs insert fine
- PostgreSQL: allowed unless `NULLS NOT DISTINCT` (15+)
- SQL Server: only one NULL
- Another option in PostgreSQL: a unique partial index

### bigint, UUIDv4 and UUIDv7 primary keys
Increasing keys are added at the end of the tree, so leaves stay about 90% full. UUIDv4 keys land in the middle and cause **page splits**. UUIDv7 is nearly increasing, so it writes almost as little WAL as `bigint`.

| PostgreSQL | PK size | WAL for 200K inserts |
| --- | --- | --- |
| `bigint` | 21 MB | 27 MB |
| UUIDv4 | 38 MB | 60 MB |
| UUIDv7 | 30 MB | 30 MB |

### Composite indexes and index bloat
A query without the leading column `a` usually can't use an `(a, b)` index, except through a skip scan. Deleting many rows leaves empty space in the index, called **bloat**.

- With a range condition on `a`, `b` doesn't narrow the scan
- Delete 90% of rows, then VACUUM: the index is still 21 MB
- Run `REINDEX INDEX CONCURRENTLY`: down to 2.2 MB
- Creating an index in production: `CONCURRENTLY` (PostgreSQL), `LOCK=NONE` (MySQL)

### Remember
- A B+tree keeps data in linked leaves and is very shallow.
- In InnoDB, a read through a secondary index walks two trees.
- In PostgreSQL, a non-HOT update adds an entry to every index.
- Use `bigint` or UUIDv7 as the primary key, and avoid UUIDv4.
### Interview points
- Why do indexes use a B+tree? → It is shallow, and range scans just read neighbouring leaves.
- Why is a UUIDv4 PK slow? → Inserts land mid-tree, split pages and enlarge the index.
- Should you rebuild indexes on a schedule? → No, only when measured bloat persists.
### Common mistakes
- Assuming a UNIQUE column that allows NULL blocks duplicates.
- Not dropping the INVALID index left by a failed `CREATE INDEX CONCURRENTLY`.
- Forgetting that MySQL's online ALTER can hang on a metadata lock.
::::

Take two identical orders tables in PostgreSQL, 1 million rows each, differing only in the type of the primary key. With `bigint`, the primary key index is 21 MB. With UUIDv4 it is 38 MB. Insert another 200,000 rows and the first table writes 27 MB to the WAL (the log the database must write before it can report a commit), the second one 60 MB.

A UUID is 16 bytes and a `bigint` is 8, so somewhat larger makes sense. But UUIDv7 is also 16 bytes, and it takes only 30 MB, with 30 MB of WAL. The rest of the difference comes from the order in which keys are inserted.

## Page splits with a UUIDv4 primary key

The index you create every day is a B+tree. Each node is a page, 8 KB in PostgreSQL and 16 KB in MySQL. The upper nodes hold only keys that show the way, and each one branches into hundreds or thousands of children, so 20 million rows usually fit in 3 levels. The data sits in the bottom level, the leaves, in sorted order and linked together. To read a range you go down to the first leaf and walk sideways.

An increasing key always lands on the rightmost leaf. When that leaf fills up, a new one is opened, and the old leaves stay about 90% full. A UUIDv4 lands on any leaf. If the leaf is already full, the database splits it in two, each half empty. This is a page split. It happens all over the tree, so leaves end up only about 71% full, and each insert touches a different page, which means more WAL.

UUIDv7 puts the time first. An id generated later is almost always larger than an earlier one, so it is appended at the end just like a `bigint`.

## bigint and UUIDv7 primary keys for the orders table

If a single database generates the ids, I use an auto-incrementing `bigint`. It is small and easy to read in logs. Its weakness is that it reveals your order volume: a customer who sees order 10452 today and 10890 tomorrow can work out how much you sell. So I add a UUIDv7 column to show in URLs.

```sql
CREATE TABLE orders (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  public_id  uuid   NOT NULL UNIQUE DEFAULT uuidv7(),     -- PostgreSQL 18; older versions generate in the app
  user_id    bigint NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
) WITH (fillfactor = 90);                                  -- leave room for HOT updates

CREATE INDEX CONCURRENTLY orders_user_created ON orders (user_id, created_at);

CREATE EXTENSION IF NOT EXISTS pgstattuple;
SELECT avg_leaf_density, leaf_fragmentation FROM pgstatindex('orders_pkey');
-- bigint: ~90 / 0     UUIDv4: ~71 / 50
```

That column costs one more index. When ids have to be generated in several places, or on a client before it has a network, use UUIDv7 as the primary key directly and keep things simple. Anyone holding a UUIDv7 can read the creation time from it, so where that has to stay private, don't expose it.

## Clustered indexes in MySQL and the heap in PostgreSQL

In MySQL (InnoDB), the table is the primary key's tree, and its leaves hold entire rows. This is called a clustered index. The other indexes don't store the row's address; they store the primary key value, so a search by email walks two trees.

```mermaid
flowchart LR
  Q["WHERE email = ?"] --> S["Secondary index: email + PK"]
  S -->|"PK = 4791"| C["Clustered index by PK:<br/>leaves hold the full row (InnoDB)"]
  Q -.-> H["PostgreSQL: the index points to a TID<br/>and jumps straight into the heap"]
```

As a result, however large the primary key is, every other index grows with it.

PostgreSQL keeps rows in a separate area called the heap, written wherever there is room. Every index points straight at a position in the heap, so only one tree is walked. In return, each update creates a new version at a new position, and every index needs a new entry pointing to it, including indexes on columns you didn't change. PostgreSQL avoids this with a HOT update: if no indexed column changed and the page still has room, the indexes are left alone. `fillfactor = 90` in the code above reserves 10% of free space for this. If a heavily updated table has a dozen indexes, look at `pg_stat_user_indexes` and drop the ones with `idx_scan = 0`.

## Index bloat and REINDEX CONCURRENTLY

A B+tree keeps itself balanced. The problem that builds up over time is empty space in the pages. Delete 90% of the rows and run `VACUUM`, and the primary key index is still 21 MB with its leaves 9% full. This is called bloat. `REINDEX INDEX CONCURRENTLY` brings it down to 2.2 MB.

Don't schedule a weekly rebuild. Measure with `pgstatindex` and act only when leaf density stays low, because new rows will fill most of the gaps.

To create an index on a live table, use `CONCURRENTLY`, outside a transaction, so writes aren't blocked. If the command fails halfway it leaves an `INVALID` index behind: no query uses it, yet every write may still have to update it. Check `pg_index.indisvalid` afterwards, and if it failed, `DROP INDEX CONCURRENTLY` and start again. MySQL has `LOCK=NONE`, but that command can still freeze the table, as Exercise 2 shows.

## Exercises

### Exercise 1: Choose a primary key for orders created offline

PostgreSQL, 5 million orders a month. The mobile app creates orders even without a network and syncs later, so ids must be generated on the client. The ids also appear in URLs. An AI suggests UUIDv4 "to be standard". What do you choose?

::::deep[Solution to Exercise 1]
An auto-incrementing `bigint` can't do it alone, because an offline client can't ask for the next number.

UUIDv4 would work, but a year is 60 million rows. Going by the measurements at the top, its index is about a quarter larger than UUIDv7's and it writes twice the WAL, with nothing gained in return.

Choose UUIDv7 as the primary key and store it as `uuid`, never as `text`. It reveals when the order was created, which is acceptable since customers see the order date anyway. An id that is hard to guess still doesn't replace checking that the order belongs to the person viewing it.
::::

### Exercise 2: ALTER TABLE with LOCK=NONE hangs every SELECT

MySQL 8.4. At 14:00 you run `ALTER TABLE orders ADD INDEX idx_status (status), ALGORITHM=INPLACE, LOCK=NONE`. At 14:01 every `SELECT` on `orders` hangs, the pool runs dry and `SHOW PROCESSLIST` is full of `Waiting for table metadata lock`. One session has been in `Sleep` since 13:20 with an uncommitted transaction. What happened, how do you get out of it, and what do you do differently next time?

::::deep[Solution to Exercise 2]
Even with `LOCK=NONE`, the command needs an exclusive lock on the table's structure (a metadata lock) for a moment at the start and at the end. The 13:20 session has read this table and not committed, so it still holds a shared one. The `ALTER` waits for it, and every later query, `SELECT` included, queues behind the `ALTER`.

`KILL` the session running the `ALTER` and the queue clears at once. If you want to keep the `ALTER`, you have to kill the 13:20 session instead, once you are sure what it was doing.

Next time, check `information_schema.innodb_trx` for long-open transactions before you start, and use `SET SESSION lock_wait_timeout = 5` so the `ALTER` gives up on its own. Then find the place where the app forgets to commit. PostgreSQL has the same problem, and there the setting is `lock_timeout`.
::::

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
