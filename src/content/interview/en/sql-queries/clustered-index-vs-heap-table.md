---
title: "What is a clustered index, and how do InnoDB and PostgreSQL storage models affect index design?"
level: mid
access: pro
order: 450
subtopic: indexes
tags: [index, innodb, postgresql, storage]
posts: [index-ben-trong-b-tree-clustered-heap]
related: [uuid-vs-auto-increment-primary-key, covering-index-and-scan-types, primary-key-vs-unique-key]
quiz:
  question: "Why does a UUIDv4 primary key often slow down INSERTs on a large InnoDB table?"
  options:
    - "The table is a clustered index on the PK; random keys land all over the tree and split pages"
    - "InnoDB cannot index a UUID column, so it must scan the table to check for duplicates"
    - "Rows with a UUID PK are stored in a separate heap, so each INSERT writes two places"
    - "InnoDB re-sorts the whole table after every INSERT to keep the PK order"
  answer: 0
  why: "InnoDB stores rows in the leaves of the clustered index on the PK, so random keys insert into the middle of the tree, split pages and bloat secondary indexes (which store the PK). Nothing re-sorts the table; only the page being inserted into splits."
---

## Short answer

In **InnoDB** the table **is the clustered index** on the primary key: the leaf level holds the rows, ordered by key. **PostgreSQL** stores the table as a **heap** (no order); every index, including the PK, just points to the row's physical location (TID).

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"stores PK"| C["Clustered PK index<br/>leaf = row data"]
  P["PostgreSQL<br/>every index, incl. PK"] -->|"stores TID"| H["Heap<br/>no order"]
```

**3 points to say:**

1. InnoDB: the table is the **clustered index on the PK**, secondary indexes store the PK; so the PK should be **short and increasing** (UUIDv4 inserts randomly, slow).
2. PostgreSQL: the table is a **heap**, every index points to a **TID**; keep **HOT updates** with `fillfactor` and few indexes on frequently changed columns.
3. **Rebuild indexes when you measure bloat**, not on a schedule.

## 1. How do the two models differ?

| Aspect | InnoDB (MySQL) | PostgreSQL |
|---|---|---|
| Table stored as | Clustered index on the PK | Unordered heap |
| Secondary index holds | The PK value | A TID (physical location) |
| Lookup via secondary | Two tree traversals | One traversal, then the heap |
| No PK defined | First unique NOT NULL key, or a hidden row id | No effect |

## 2. Why does an InnoDB secondary index store the PK?

When a page splits, rows move. If secondaries stored addresses they would all need updating; storing the PK means **only the clustered index changes**. Consequences:

- **Keep the PK short**: every secondary index carries it.
- **Keep the PK increasing**: inserts go to the end, fewer page splits. UUIDv4 inserts randomly, so it's slow.
- **PK range queries** are fast because neighbouring rows share pages.

## 3. What's the weakness of PostgreSQL's heap?

Because of MVCC, an `UPDATE` writes a **new row version in a new place**, so in principle every index must be updated. A **HOT update** (Heap-Only Tuple) avoids that when:

- no indexed column changed, and
- the current page has free space.

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- leave room for HOT updates
SELECT n_tup_upd, n_tup_hot_upd FROM pg_stat_user_tables WHERE relname = 'orders';
```

## 4. Should you rebuild indexes on a schedule?

**No blind schedule.** A B+tree doesn't become unbalanced, but it can **bloat** (half-empty pages after many deletes and updates). Measure with `pgstattuple`; if high, `REINDEX CONCURRENTLY` (PostgreSQL 12+) or `OPTIMIZE TABLE` in MySQL.

## Follow-up questions

- **Why is UUIDv4 a slow InnoDB PK?** Random inserts into the clustered index cause page splits and poor caching; UUIDv7 is time-ordered and behaves better.
- **Which model is better?** InnoDB is fast for PK lookups; PostgreSQL is cheaper for secondary lookups but heavier on updates.
- **Trap:** "PostgreSQL has clustered indexes via `CLUSTER`." `CLUSTER` reorders the table once; new rows don't keep the order.

::::deep[Implicit covering, HOT and updated_at]
An InnoDB secondary index is automatically covering for the PK columns, since the PK value sits in its leaves. In PostgreSQL, an index on a frequently changed column like `updated_at` breaks HOT for every update; only index it when a real query needs it. Track `n_tup_hot_upd / n_tup_upd` to see whether a `fillfactor` of 80–90 helps.
::::
