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
  wrong:
    - "A string of ids has no foreign key, cannot be indexed and is hard to JOIN; the DB cannot stop wrong or duplicate ids."
    - "One `student_id` column holds a single student per course; adding `UNIQUE` turns it into a 1–1 relationship."
    - "Storing it in two places lets the copies drift apart, and ids inside JSON still have no foreign key."
---

## Short answer

**1–N**: the reference column goes in the child table; **1–1**: in the later-created table with `UNIQUE`; **N–N**: a **junction table**. A foreign key (FK) is a **constraint** on that column; by default **keep FKs** within one database.

```mermaid
flowchart TD
  R{"Relationship?"} -->|"1–N"| A["FK in child table"]
  R -->|"1–1"| B["FK in later table<br/>+ UNIQUE"]
  R -->|"N–N"| C["Junction table<br/>PK of 2 FKs"]
  A --> K{"Parent, child on different<br/>shard/service?"}
  K -->|"yes"| D["Drop FK, reconcile"]
```

**3 points to say:**

1. N–N needs a junction table.
2. FKs block orphaned data.
3. Drop FKs only across shards.

## 1. Where does the reference column go?

Like a class register: each student writes their own class (1–N); clubs need a separate list of "who is in which club" (N–N).

| Relationship | Goes in | Example |
|---|---|---|
| 1–N | child table | `order_item.order_id` |
| 1–1 | later-created table, `UNIQUE` | `payment_txn.order_id UNIQUE` |
| N–N | junction table, composite primary key | `enrollments(student_id, course_id)` |

A list of ids in one column (`course_ids = '1,4,7'`) has no FK, is hard to JOIN, and hard to query in reverse.

## 2. What do FKs cost?

Checking an FK is just **one index lookup** on the parent. But:
- **InnoDB** locks the parent row until the transaction ends, blocking `UPDATE`s of the parent; a hot parent row easily becomes a lock-wait point.
- **PostgreSQL** locks more lightly, only blocking deletes and key changes on the parent.

## 3. When do you drop FKs?

- Parent and child live on **different shards or services**.
- **Lock contention has been measured**.

If you drop them, keep the index on the reference column and run **a job that finds orphan rows**.

## Follow-up questions

- **Does PostgreSQL index FK columns automatically?** No; without an index, deleting a parent scans the whole child table.
- **What else goes in a junction table?** Attributes of the relationship: enrolment date, rating; add an index on `(course_id)` for the reverse direction.
- **Trap:** "FKs are slow, production doesn't use them." Within one database the cost is usually negligible next to the risk of orphaned data.
