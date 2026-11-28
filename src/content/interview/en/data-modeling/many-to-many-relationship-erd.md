---
title: "How do you implement a many-to-many relationship, and how do you read crow's foot ERD notation?"
level: junior
access: free
order: 60
tags: [erd, schema-design, relationships]
posts: [database-erd-join-group-by, bai-tap-sql-e-learning]
related: [database-normalization-1nf-2nf-3nf, primary-key-vs-unique-key]
---

## Short answer

An **M:N** relationship is implemented with a **join table** holding two foreign keys to the two tables, usually with **the FK pair as a composite primary key**. In **crow's foot** notation each end of a line has two symbols: a bar/circle for the **minimum** (1 or 0) and a bar/crow's foot for the **maximum** (1 or many).

## 1. What does the join table look like?

```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)
);
CREATE INDEX ON user_course(course_id);   -- for the reverse direction
```

- **PK `(user_id, course_id)`**: blocks duplicate enrolments and serves "courses of user X".
- **Index on `course_id`**: "students of course Y" needs it, because of the leftmost prefix.
- The join table carries **attributes of the relationship**: enrolment date, rating, progress.

## 2. When does a join table need its own PK?

When it grows into **an entity with its own lifecycle**: give it a surrogate PK and keep `UNIQUE(user_id, course_id)`.

## 3. How do you read `TEACHER ||--o{ COURSE`?

| End | Symbol | Meaning |
|---|---|---|
| TEACHER side | `\|\|` | Exactly one (min 1, max 1) |
| COURSE side | `o{` | Zero or many |

Each course has **exactly one teacher**, each teacher teaches **0..n courses**: the FK `teacher_id NOT NULL` sits in `course`. Chen notation uses diamonds for relationships and writes 1/N/M on the lines; crow's foot is more compact and more common.

## 4. Separate tables for users, teachers, admins?

**Usually not.** One `users` table + a `user_role` table, since one person can both learn and teach. Split off only **profile tables** (`teacher_profile`) for role-specific attributes.

## Summary

- M:N: a join table, composite PK of two FKs.
- Index the second FK for reverse lookups.
- Relationship attributes live in the join table.
- Crow's foot: minimum (0/1) and maximum (1/many) at each end.
- User roles: a `user_role` table, not separate user tables.

## Follow-up questions

- **Where does the FK go for 1–N and 1–1?** 1–N on the "many" side; 1–1 as FK + `UNIQUE` on the dependent side.
- **What happens to the join table when a user is deleted?** `ON DELETE CASCADE` is reasonable for a pure join table.
- **Trap:** Storing a list of ids as a string in one column to avoid a join table: no FK, no index, violates 1NF.
