---
title: "How do you model 1–1, 1–N and N–N relationships with foreign keys? Should you drop FKs?"
level: mid
access: pro
order: 130
subtopic: schema-basics
tags: [data-modeling, foreign-key, relationships]
posts: [quy-trinh-data-modeling-va-table-template, thiet-ke-database-dat-ve-may-bay, database-erd-join-group-by, bai-tap-sql-e-learning]
related: [data-modeling-process-new-feature, shard-key-selection-cross-shard-queries, database-normalization-1nf-2nf-3nf, primary-key-vs-unique-key]
quiz:
  question: "How should an N–N relationship between `students` and `courses` be stored?"
  options:
    - "A junction table `enrollments(student_id, course_id)` with a composite primary key"
    - "A `course_ids` string column like `1,4,7` in `students`"
    - "A `student_id` column in `courses`, with a `UNIQUE` constraint"
    - "An id array in a JSON column on both tables for two-way reads"
  answer: 0
  why: "N–N needs a junction table to get FKs, indexes and no duplicates. A list of ids in one column has no constraints and is hard to JOIN; a column plus `UNIQUE` is how you model 1–1."
---

## Short answer

**1–N**: the reference column sits in the child table; **1–1**: in the table created later, with `UNIQUE`; **N–N**: a **junction table**. A foreign key is a **constraint** on that column; by default **keep the FK** inside one database.

```mermaid
flowchart TD
  R{"Relationship?"} -->|"1–N"| A["FK in child table"]
  R -->|"1–1"| B["FK in later table<br/>+ UNIQUE"]
  R -->|"N–N"| C["Junction table<br/>PK of 2 FKs"]
  A --> K{"Parent, child on different<br/>shard/service?"}
  K -->|"yes"| D["Drop FK, reconcile"]
```

**3 points to say:**

1. 1–N in the **child table**; 1–1 in the later table + **`UNIQUE`**; N–N via a **junction table**, never a list in one column.
2. **An FK is a constraint**: InnoDB takes a shared lock on the parent row, PostgreSQL only `FOR KEY SHARE`.
3. Only **drop FKs** when parent and child live on different shards/services; compensate with keys and **reconciliation**.

## 1. Where does the reference column go?

| Relationship | Goes in | Example |
|---|---|---|
| 1–N | Child table | `order_item.order_id` |
| 1–1 | The later table, `UNIQUE` | `payment_txn.order_id UNIQUE` |
| N–N | Join table, composite PK | `booking_passenger (booking_id, passenger_id)` |
| Two relations to the same table | Two separate FKs | `flight.departure_airport`, `flight.arrival_airport` + `CHECK (departure_airport <> arrival_airport)` |

**1–1 in `payment_txn`**: when an order is created there's no transaction yet, so no insert-then-update; a transaction without an order (a donation) doesn't change the `orders` table.

## 2. Why not store a "passenger list" in one column?

It violates 1NF, can't carry an FK, and makes "which flights did this passenger take" hard. Use a join table, plus an index on `(passenger_id, booking_id)` for the reverse direction.

## 3. What does an FK cost?

Checking it is **one index lookup** on the parent key. Locking differs:

- **InnoDB**: takes a **shared lock** on the parent row until the transaction ends, blocking any `UPDATE` of that parent. A hot parent (a `product` ordered constantly) becomes a source of lock waits and deadlocks.
- **PostgreSQL**: only `FOR KEY SHARE`, blocking deletes and key changes but not updates of ordinary columns.

## 4. When do you drop an FK?

- Parent and child are on **different shards/services**.
- An online DDL tool doesn't support FKs (gh-ost).
- **Measured lock contention**.

If you drop it, still **keep the index** on the reference column, and either check with a lock (`SELECT ... FOR SHARE`, then insert) or run an **orphan-detection job**. A plain `SELECT` then `INSERT` has a race condition.

## Follow-up questions

- **Does PostgreSQL index FK columns automatically?** No; without an index, deleting a parent scans the whole child table.
- **Do join tables need audit columns?** Usually just `created_at`.
- **Should you use `ON DELETE CASCADE`?** Fine for data that wholly belongs to the parent (an order's line items); avoid it for important business data, since one mistaken delete spreads through the whole tree.
- **When does a join table need its own PK?** When it grows into an entity with its own lifecycle: add a surrogate PK and keep `UNIQUE(user_id, course_id)`.
- **Trap:** "FKs are slow, production doesn't use them." Within one database the cost is usually negligible next to the risk of orphaned data.

::::deep[A sample N–M join table and reading crow's foot notation]
```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)          -- blocks double enrolment, serves "courses of user X"
);
CREATE INDEX ON user_course(course_id);     -- reverse direction "students of course Y" (leftmost prefix)
```

The join table carries **attributes of the relationship** (enrolment date, rating, progress). In crow's foot ERDs, `TEACHER ||--o{ COURSE` means each course has exactly one teacher (`||`) and each teacher teaches 0..n courses (`o{`): the `teacher_id NOT NULL` FK lives on `course`. User, teacher and admin usually aren't three tables: one `users` table plus `user_role`, with a separate profile table (`teacher_profile`) only for role-specific attributes.
::::
