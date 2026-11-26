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

An N–M relationship is implemented with a join table holding two foreign keys to the two tables, usually with the FK pair as a composite primary key. In crow's foot notation each end of a line has two symbols: a bar or circle for the minimum (1 or 0) and a bar or crow's foot for the maximum (1 or many).

## Deep dive

```sql
CREATE TABLE user_course (
  user_id     bigint NOT NULL REFERENCES users(id),
  course_id   bigint NOT NULL REFERENCES course(id),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  rating      smallint CHECK (rating BETWEEN 1 AND 5),
  PRIMARY KEY (user_id, course_id)
);
CREATE INDEX ON user_course(course_id);
```

The PK `(user_id, course_id)` prevents duplicate enrolments and serves "courses of user X". The reverse query ("learners of course Y") needs an extra index on `course_id` because of the leftmost-prefix rule. Join tables often carry attributes of the *relationship* (enrolment date, rating, progress); when one grows into an entity with its own lifecycle, give it a surrogate PK and keep `UNIQUE(user_id, course_id)`.

**Reading `TEACHER ||--o{ COURSE`:** the TEACHER end `||` means exactly one (min 1, max 1); the COURSE end `o{` means zero or many. So each course has exactly one teacher and each teacher teaches 0..n courses → a `teacher_id NOT NULL` FK lives on `course`. Chen notation uses diamonds for relationships and writes 1/N/M on the lines; crow's foot is more compact and standard in modern tools.

**Separate tables for user, teacher, admin?** Usually not: one `users` table plus roles (`user_role`), since one person can both learn and teach. Only split profile tables (`teacher_profile`) for role-specific attributes.

## Tips & follow-ups

- 1–N: the FK goes on the "many" side. 1–1: FK + `UNIQUE` on the dependent side.
- Mentioning the index on the join table's second FK scores points.
- Follow-up: "What happens to the join table when a user is deleted?" → `ON DELETE CASCADE` is reasonable for a pure join table.
- **Common misconception:** storing a comma-separated id list in one column to avoid a join table — no FK, no index, and a 1NF violation.
