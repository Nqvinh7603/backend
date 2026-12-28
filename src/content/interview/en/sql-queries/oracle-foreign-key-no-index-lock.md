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

When you delete a parent row and the foreign key in the child table has no index, Oracle locks the whole child table. The fix is to index the foreign key.

```mermaid
flowchart TD
  A["A: inserts an order<br/>not committed"] --> B["B: deletes customer 5<br/>needs all of orders, waits for A"] --> C["C, D, E: write to orders<br/>queue behind B"]
```

**3 points to say:**

1. No index means a lock on the whole child table.
2. Only when a parent is deleted or its key changes.
3. Oracle does not create this index.

## 1. Oracle locks all of `orders` to delete one customer

`DELETE FROM customer WHERE id = 5` removes one row, but Oracle must be sure nobody is adding an order for customer 5. If `orders.customer_id` has an index, it checks the spot for customer 5 in that index. If not, it locks the whole `orders` table and scans all of it.

One transaction with an uncommitted new order is enough to make the delete wait. Every later write to `orders` then queues behind the delete. Changing the parent's primary key, or `MERGE` into the parent, takes the same lock.

## 2. Spotting `enq: TM - contention` and the missing index

In production you will see many sessions waiting on the event `enq: TM - contention`. This query lists the foreign keys without an index:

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

## 3. A parent that is never deleted can go without

Take a table of provinces: its keys are never deleted or changed, so `orders.province_id` never triggers this lock. Index the other foreign keys. JPA's `@JoinColumn` only creates the foreign key, so declare the index yourself in a migration.

## Follow-up questions

- **How long is the lock held?** Only for the delete statement. But to get it, the statement waits for every transaction writing to the child table.
- **Do PostgreSQL and MySQL have this?** PostgreSQL does not lock the whole table, but scans all of it on every parent delete. MySQL creates the index itself.
- **Trap:** Oracle only creates indexes for `PRIMARY KEY` and `UNIQUE`. Assume foreign keys get one too, and you find out when somebody deletes a customer in production.
