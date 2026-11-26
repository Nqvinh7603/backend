---
title: "What is normalization? State 1NF, 2NF and 3NF briefly?"
level: junior
access: free
order: 50
tags: [normalization, schema-design]
posts: [database-phan-2, bai-tap-sql-e-learning]
related: [bcnf-4nf-5nf-normal-forms, when-to-denormalize-sql-schema, many-to-many-relationship-erd]
---

## Short answer

Normalization organises tables so that each fact is stored exactly once, avoiding redundancy and insert, update and delete anomalies. 1NF: every cell holds one atomic value, no repeating groups. 2NF: 1NF plus every non-key column depends on the *whole* key. 3NF: 2NF plus no non-key column depends transitively on another non-key column.

## Deep dive

The mnemonic: every column depends on "the key, the whole key, and nothing but the key".

**1NF violation:** a column `tags = 'java,sql,kafka'` or a group `phone1, phone2, phone3`. Consequences: no index per tag, `LIKE '%sql%'` also matches `mysql`, no FK, and a fourth phone needs an `ALTER TABLE`. Fix: a child table `user_phone(user_id, phone)` or a join table `post_tag`.

**2NF violations** only happen with a *composite* key. `enrollment(student_id, course_id, course_name, grade)`: `course_name` depends only on `course_id` → move it to `course`. A table with a single-column PK cannot violate 2NF (it can still violate 3NF).

**3NF violation:** `employee(id, dept_id, dept_name)` — `dept_name` depends on `dept_id`, not on `id`. Renaming a department means updating thousands of rows; miss one and the data contradicts itself.

**Put attributes where they belong:** a learner's rating of a course belongs to the `user_course` relationship, not to `course`, because it depends on the (user, course) pair. `course` should hold at most an aggregate (average rating) as a cache.

Values repeated across rows (the same department name over and over) usually signal a 2NF/3NF violation, not a 1NF one.

## Tips & follow-ups

- Always give a concrete anomaly (update anomaly) rather than reciting definitions.
- Follow-up: "Does normalization slow things down?" → more joins on reads, but lean, consistent writes; denormalize deliberately when measured.
- OLTP schemas usually stop at 3NF/BCNF.
- **Common misconception:** "PostgreSQL has arrays, so a list in one column is fine for 1NF" — technically allowed, but you lose FKs and need GIN; fine only for simple tags.
