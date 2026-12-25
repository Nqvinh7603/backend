---
title: "What is a clustered index, and how do InnoDB and PostgreSQL storage models affect index design?"
level: mid
access: pro
order: 460
subtopic: indexes
tier: extended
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
  wrong:
    - "InnoDB indexes UUID columns fine, and the PK duplicate check is one index lookup, not a table scan."
    - "InnoDB has no separate heap: rows live in the leaves of the clustered index on the PK."
    - "Nothing re-sorts the whole table. Only the page receiving the new row splits when it is full."
---

## Short answer

**InnoDB** stores the table **as the primary-key index itself** (clustered index): rows sorted by key. **PostgreSQL** stores the table as a **heap** (no order); every index just points to the row's location.

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"stores PK"| C["Clustered PK index<br/>leaf = row data"]
  P["PostgreSQL<br/>every index, incl. PK"] -->|"stores TID"| H["Heap<br/>no order"]
```


**3 points to say:**

1. InnoDB: keep the PK short and increasing.
2. PostgreSQL: a heap, keep HOT updates.
3. Rebuild indexes only when bloat is measured.

## 1. How do the two layouts differ?

Like libraries: InnoDB shelves books by call number (PK); PostgreSQL puts books anywhere and uses catalog cards that record their location.

| | InnoDB | PostgreSQL |
|---|---|---|
| Table ordered by | PK | nothing |
| Secondary index holds | the PK value | the row location |
| Lookup via secondary | two tree walks | one tree, then the table |

## 2. Why should an InnoDB PK be short and increasing?

- Every secondary index carries the PK, so a long PK bloats them all.
- An increasing PK appends at the end; a **random UUIDv4** inserts in the middle, splitting pages, which is slow.
- UUIDv7 grows with time, so it does better.

## 3. What is the heap's weak spot?

`UPDATE` writes a new row version elsewhere, so every index must change. A **HOT update** avoids that when the changed columns have no index and the page has room.

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- leave room for HOT updates
```

## Follow-up questions

- **Rebuild indexes on a schedule?** No; run `REINDEX CONCURRENTLY` only when bloat is measured.
- **Which model is better?** InnoDB is fast for PK lookups; PostgreSQL is cheap for secondary lookups but heavier on updates.
- **Trap:** "PostgreSQL has a clustered index via `CLUSTER`." `CLUSTER` sorts the table once; new data doesn't keep the order.
