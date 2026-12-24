---
title: "Deleting one customer freezes the whole orders table: what does a foreign key without an index do?"
level: senior
access: pro
order: 780
subtopic: oracle
tags: [oracle, index, locking, foreign-key]
posts: [transaction-gay-hai-va-cach-tim, index-ben-trong-b-tree-clustered-heap]
related: [foreign-keys-and-relationship-tables, database-deadlock-prevention, add-index-on-large-production-table]
quiz:
  question: "`orders.customer_id` is a foreign key without an index. A inserts an order and has not committed. B deletes a different customer who has no orders. What happens in Oracle?"
  options:
    - "B runs at once, because they touch two different customers"
    - "B waits for A, and later writes to `orders` queue behind B"
    - "B gets ORA-02292 at once"
    - "A is killed by a deadlock"
  answer: 1
  why: "Without the index Oracle has to lock the whole `orders` table to delete a customer. A is writing to it, so B waits, and whoever writes to `orders` after B queues behind B."
  wrong:
    - "True when `customer_id` has an index. Without it B needs a lock on the whole child table, not on a few rows."
    - "ORA-02292 means the customer still has orders. This one has none."
    - "A waits for nothing from B, so there is no cycle."
---

## Short answer

You delete a **parent** row and the foreign key in the **child** table has no index: Oracle **locks the whole child table**. Writes to the child queue up. The fix: **index the foreign key**.

```mermaid
flowchart TD
  A["A: inserts an order<br/>not committed"] --> B["B: deletes customer 5<br/>needs all of orders, waits for A"] --> C["C, D, E: write to orders<br/>queue behind B"]
```

**3 points to say:**

1. No index means a lock on the whole child table.
2. Only when a parent is deleted or its key changes.
3. Oracle does not create this index.

## 1. Why lock the whole table?

Before deleting customer 5, Oracle must be sure nobody is adding an order for customer 5. With an index it only looks at the spot for customer 5. Without one it holds the whole table, and scans all of it to check.

Changing the parent's primary key, or `MERGE` into the parent, does the same.

## 2. How do you find it in production?

Many sessions wait on **`enq: TM - contention`**. Then look for foreign keys without an index:

```sql
SELECT c.table_name, cc.column_name, c.constraint_name
FROM user_constraints c
JOIN user_cons_columns cc ON cc.constraint_name = c.constraint_name
WHERE c.constraint_type = 'R'
  AND NOT EXISTS (
    SELECT 1 FROM user_ind_columns i
    WHERE i.table_name = cc.table_name
      AND i.column_name = cc.column_name
      AND i.column_position = cc.position);
```

To add the index while the app runs, use `ONLINE` (Enterprise Edition). On other editions pick a quiet hour.

## 3. When can you skip the index?

When the parent key is never deleted or changed, as in a table of provinces. Otherwise index it.

JPA's `@JoinColumn` creates the foreign key, not an index.

## Follow-up questions

- **How long is the lock held?** Only for the delete statement. But to get it, the statement waits for every transaction writing to the child table.
- **Do PostgreSQL and MySQL have this?** PostgreSQL does not lock the whole table, but scans all of it on every parent delete. MySQL creates the index itself.
- **Trap:** "There is a foreign key, so there is an index." Oracle only creates indexes for `PRIMARY KEY` and `UNIQUE`.
