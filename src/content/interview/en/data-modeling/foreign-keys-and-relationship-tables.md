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

For 1–N, the reference column goes in the child table. For 1–1, it goes in the table created later, with `UNIQUE`. N–N needs a junction table. A foreign key (FK) is a constraint on that column; within one database, keep it by default.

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
3. Drop FKs only across shards or services.

## 1. Which table holds the reference column

`order_item` has an `order_id` column, because each line belongs to exactly one order while an order has many lines. `payment_txn` has an `order_id` too, but an order may have only one transaction, so the column also gets `UNIQUE` and the relationship becomes 1–1.

With students and courses, each side has many of the other, so every enrolment is a row in its own table:

```sql
CREATE TABLE enrollments (
  student_id BIGINT REFERENCES students(id),
  course_id  BIGINT REFERENCES courses(id),
  PRIMARY KEY (student_id, course_id)
);
```

The composite primary key blocks duplicate enrolments. If you put `course_ids = '1,4,7'` in `students` instead, the DB can't check that course 7 exists, and "who is taking course 4" becomes painful to write.

## 2. Foreign keys lock the parent row on insert

On each insert the DB does one index lookup on the parent table, which is cheap. The lock matters more: InnoDB holds one on the parent row until the transaction ends, so anyone who wants to `UPDATE` that row waits. PostgreSQL locks more lightly and only blocks deleting the parent or changing its key.

Consider dropping the FK once you have measured transactions waiting on each other at the parent row. The other case is parent and child living on different shards or services, where the DB can't check across.

After dropping it, keep the index on the reference column and schedule a job that looks for orphan rows.

## Follow-up questions

- **Does PostgreSQL index FK columns for you?** No. Without an index, every parent delete scans the whole child table.
- **What else goes in a junction table?** Attributes of the relationship, such as enrolment date or rating. Add an index on `(course_id)` for the reverse question.
- **Trap:** Dropping FKs because you heard nobody uses them in production. Within one database the check usually costs very little, while orphan rows must be cleaned up by hand.
