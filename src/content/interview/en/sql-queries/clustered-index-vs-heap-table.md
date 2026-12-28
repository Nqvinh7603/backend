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

InnoDB stores the table inside the primary-key index (the clustered index), with rows sorted by key. PostgreSQL stores rows in an unordered heap, and every index only holds the row's location.

```mermaid
flowchart TD
  S["InnoDB<br/>secondary index"] -->|"stores PK"| C["Clustered PK index<br/>leaf = row data"]
  P["PostgreSQL<br/>every index, incl. PK"] -->|"stores TID"| H["Heap<br/>no order"]
```

**3 points to say:**

1. InnoDB: keep the PK short and increasing.
2. PostgreSQL: a heap, keep HOT updates.
3. Rebuild indexes only when bloat is measured.

## 1. Looking up an email through a clustered index and a heap

Take `SELECT * FROM users WHERE email = ?` with an index on `email`. In InnoDB that index only yields the PK value, say 42. The database then walks the PK tree to find 42, and the row sits right in that tree's leaf.

PostgreSQL also walks the `email` index, but gets a TID, a page number and a position in that page, and reads that heap page directly. A PK lookup takes the same two steps.

## 2. An InnoDB PK should be short and increasing

Every secondary index copies the PK into each of its entries. Move from an 8-byte `BIGINT` to a 16-byte UUID and a 100-million-row table needs about 800 MB more for each secondary index.

With an increasing PK, new rows always go to the end of the tree. A random UUIDv4 lands in the middle, and a full page there has to split, which slows `INSERT` down. If you need UUIDs, pick UUIDv7, because it grows with time.

## 3. HOT updates spare PostgreSQL from touching every index

An `UPDATE` in PostgreSQL writes a new version of the row at another position, so normally every index needs a new entry. If the changed columns have no index and the page has room, the new version stays in the same page and the indexes are left alone. That is a HOT update. For tables updated often, leave room up front:

```sql
ALTER TABLE orders SET (fillfactor = 85);  -- leave room for HOT updates
```

## Follow-up questions

- **Should you rebuild indexes on a schedule?** No; run `REINDEX CONCURRENTLY` only when you measure bloat.
- **Which model is better?** InnoDB wins on PK lookups. PostgreSQL wins on secondary lookups but pays more on updates.
- **Trap:** PostgreSQL's `CLUSTER` sorts the table once. Rows written later don't follow that order, so don't treat it like InnoDB's clustered index.
