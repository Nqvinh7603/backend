---
title: "SQL on the E-Learning database: reviewing AI-written queries for ratings, lesson progress and the schema"
description: "A dashboard says a 4-chapter course has 37 chapters, and that 40 students are 112% done. Following those two numbers shows where a join multiplies rows, how a percentage gets past 100, and which foreign key you think you have but don't."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [e-learning-schema, left-join, fan-out, window-functions, schema-review, check-constraint]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · **6. SQL on the E-Learning database**

:::summary
Joining from course to chapter to lesson repeats each chapter once per lesson, so aggregate at the level you are counting first and join afterwards. A completion rate above 100% means the numerator and the denominator are counting different things. On MySQL 8.4, `REFERENCES` written right after a column is ignored, so open `SHOW CREATE TABLE` and check that the foreign key is really there.
:::

::::sheet
### Which tables hold ratings and lesson progress
A rating belongs to the enrolment `user_course`. Per-lesson progress lives in `user_course_lesson`, and a lesson belongs to a course through its chapter.

```mermaid
flowchart TD
  U["user"] --> UC["user_course: rating, review"]
  C["course"] --> UC
  UC --> UCL["user_course_lesson: progress"]
  C --> CH["chapter"]
  CH --> L["lesson"]
  L --> UCL
```

### Join fan-out makes COUNT wrong
Joining `course → chapter → lesson` repeats each chapter once per lesson (**fan-out**), so `COUNT(ch.id)` returns the number of lessons.

```sql
SELECT c.name,
  COUNT(DISTINCT ch.id) AS chapters,
  COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson l   ON l.chapter_id = ch.id
GROUP BY c.id, c.name;
```

### LEFT JOIN: right-table conditions go in ON
Conditions on the right-hand table go in `ON`. In `WHERE` they drop the NULL rows, like an INNER JOIN.

| Put `status = 'DONE'` in | Result |
| --- | --- |
| `ON` | Students with no progress still show, with 0 lessons done |
| `WHERE` | Students with no progress are missing |

### Completion percentage and ranking
Count total and DONE lessons in two separate CTEs, both filtered on `ACTIVE`, then join them.

- `100.0 * done / NULLIF(total, 0)` avoids integer division and division by 0.
- Different filters on numerator and denominator can push the rate over 100%.
- `LIMIT 5` cuts off tied rows; use `DENSE_RANK` to keep them.
- Ranking by average rating needs a minimum rating count.

### Design problems in the E-Learning schema
The schema is fine for practising JOINs, but needs four fixes before real use.

| Problem | Proposal |
| --- | --- |
| Three tables user, teacher, admin | One `account` table with roles |
| `status varchar` accepts any text | Use `ENUM` or `CHECK` |
| No `completed_at` | Add the column, written once on completion |
| Column named `order` (keyword) | Rename to `position` |

### Remember
- To count parents after joining children, use `COUNT(DISTINCT)` or a CTE.
- `DISTINCT` can't fix a `SUM`, so aggregate before joining.
- `updated_date` is the last edit, which may differ from the completion time.
- In MySQL, verify foreign keys with `SHOW CREATE TABLE`.
### Interview points
- Why is rating on `user_course`? → It belongs to the many-to-many link between student and course.
- How do you compute % completed? → Count in two CTEs, LEFT JOIN them, then divide using `100.0` and `NULLIF`.
- What is the risk of `course_id` in the progress table? → It can drift, so check it or use a composite FK.
### Common mistakes
- `course_id` in `user_course_lesson` drifts from `lesson → chapter → course` and no constraint catches it.
- MySQL 8.4 ignores `REFERENCES` written after a column, so there is no foreign key.
- Filtering the LEFT JOIN's right table in `WHERE` loses rows.
::::

You asked an AI to write the dashboard for an online learning site, and every query runs without an error. Then the person in charge of the "SQL basics" course opens it. The course has 4 chapters and 37 lessons, but the chapters column says 37. Further down, in the progress table, 40 students have finished 112% of it.

The two numbers are wrong for two different reasons. The first is easier to find.

## Join fan-out makes COUNT return the wrong number of chapters

```mermaid
flowchart LR
  C["course"] --> CH["chapter"] --> L["lesson"]
  U["user"] --> UC["user_course: rating"]
  C --> UC
  UC --> UCL["user_course_lesson: progress"]
  L --> UCL
```

To get both the number of chapters and the number of lessons, the query walks from `course` down to `chapter` and then to `lesson`. A chapter with 10 lessons shows up 10 times after the join. The whole course becomes 37 rows, and `COUNT(ch.id)` faithfully counts those 37 rows. This is called fan-out.

If you only need a count, `COUNT(DISTINCT ch.id)` is enough. For a sum, `DISTINCT` won't help, because two chapters that are both 90 minutes long would be added only once. So before writing, decide what one result row stands for, then finish the aggregation at each level before joining the levels together.

Ratings have the same problem. `rating` lives in `user_course`, because it belongs to one student taking one course. Join down to lesson progress before averaging and a student with 30 lessons gets 30 votes. The column can also be NULL, so when you rank courses add `HAVING COUNT(uc.rating) >= 10`, or a course with a single 5-star rating ends up on top.

## Completion percentage needs two separate CTEs

In a completion rate, the denominator is how many lessons the course has, the numerator is how many this student has finished. Each one is aggregated in its own CTE and then joined onto the list of enrollments. This runs on both MySQL 8.4 and PostgreSQL:

```sql
WITH course_size AS (            -- denominator: ACTIVE lessons per course
  SELECT ch.course_id, COUNT(*) AS total
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
), done AS (                     -- numerator: same filters
  SELECT ucl.user_id, ucl.course_id, COUNT(*) AS done
  FROM user_course_lesson ucl
  JOIN lesson l   ON l.id = ucl.lesson_id AND l.status = 'ACTIVE'
  JOIN chapter ch ON ch.id = l.chapter_id AND ch.status = 'ACTIVE'
                 AND ch.course_id = ucl.course_id   -- blocks drifted course_id
  WHERE ucl.status = 'DONE'
  GROUP BY ucl.user_id, ucl.course_id
)
SELECT uc.user_id, uc.course_id,
       ROUND(100.0 * COALESCE(d.done, 0) / NULLIF(cs.total, 0), 2) AS percent_done
FROM user_course uc
LEFT JOIN course_size cs ON cs.course_id = uc.course_id
LEFT JOIN done d ON d.user_id = uc.user_id AND d.course_id = uc.course_id;
```

Notice that both sides filter on `ACTIVE`. If you hide a few lessons and only the denominator has this filter, everyone who had already finished goes past 100%. `NULLIF` covers a course with no lessons yet, `100.0` stops PostgreSQL from doing integer division, and the two `LEFT JOIN`s keep students who enrolled but haven't started, with a 0.

## A wrong course_id pushes the completion rate above 100%

The dashboard shows 112% because its query is almost the same as the one above but lacks the line `AND ch.course_id = ucl.course_id`. Whoever wrote it thought the line was redundant, since the progress table already has a `course_id`.

But which course a lesson belongs to is decided by the path `lesson → chapter → course`. The `course_id` in the progress table is only a copy, and copies are sometimes wrong. The script that imported the old data had written progress for another course's lessons under the SQL course's id. The denominator counts only lessons of the SQL course, the numerator counts the other course's lessons too. It's quick to reproduce: a course with 10 lessons, a student who finished all 10, plus 2 progress rows from another course. Without the check you get 120.00, with it 100.00.

Stop the import first, add the condition to the report, then count the drifted rows so you can clean them up:

```sql
SELECT COUNT(*) AS drifted
FROM user_course_lesson ucl
JOIN lesson  l  ON l.id  = ucl.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
WHERE ch.course_id <> ucl.course_id;
```

## MySQL 8.4 ignores REFERENCES written right after a column

The migration says `lesson_id BIGINT NOT NULL REFERENCES lesson(id)`, yet `SHOW CREATE TABLE user_course_lesson` has no `FOREIGN KEY` line at all. MySQL 8.4 parses that form and then ignores it. MySQL 9.7 does create the key. Writing `FOREIGN KEY (...)` on its own line at the end of the table works on every version.

For this particular bug, a foreign key to `lesson` still wouldn't be enough, because a lesson from another course is a real lesson too. To make the database refuse it, add `course_id` to `lesson`, declare `UNIQUE (id, course_id)`, and point the pair `(lesson_id, course_id)` at that. Now `lesson` carries a copied column as well, which in turn has to be tied to `chapter`. If the data only comes in through one service, I would settle for running the drift query above every night.

## Exercises

### Exercise 1: Completion percentage in one query without a CTE

The AI sends this version and says "shorter than the CTE version, same result". A student who finished 2 of 10 lessons shows 100%, and one who hasn't started shows NULL. Where is the bug, what is the smallest data that proves it, and how do you fix it?

```sql
SELECT uc.user_id, uc.course_id,
       ROUND(100.0 * SUM(ucl.status = 'DONE') / COUNT(l.id), 2) AS percent_done
FROM user_course uc
JOIN chapter ch ON ch.course_id = uc.course_id AND ch.status = 'ACTIVE'
JOIN lesson  l  ON l.chapter_id = ch.id        AND l.status  = 'ACTIVE'
LEFT JOIN user_course_lesson ucl
       ON ucl.user_id = uc.user_id AND ucl.course_id = uc.course_id
GROUP BY uc.user_id, uc.course_id;
```

::::deep[Solution 1]
The last `ON` lacks `ucl.lesson_id = l.id`, so every lesson pairs with every progress row of that student. The data that proves it: one course with 10 lessons and one student with 2 `DONE` rows. The join gives 20 rows, `SUM` is 20 and `COUNT(l.id)` is also 20, so the result is 100.00 when it should be 20.00.

For someone who hasn't started, `ucl.status` is NULL on every row, and the `SUM` of nothing but NULLs is NULL.

To fix it, add `AND ucl.lesson_id = l.id AND ucl.status = 'DONE'` to the `ON` and compute `100.0 * COUNT(ucl.lesson_id) / NULLIF(COUNT(l.id), 0)`. One bug remains: `JOIN chapter` is an inner join, so a course with no open chapter loses its enrollments altogether. The two-CTE version keeps those rows.
::::

### Exercise 2: Merge user, teacher and admin into one account table

The schema has three tables, `user`, `teacher` and `admin`, with the same login columns. The AI suggests merging them into one `account` table with a `role` column. Soon teachers will be able to buy courses. Which side do you take, and what would change your mind?

::::deep[Solution 2]
I would merge them into one `account` table. With three tables, a person who both teaches and learns needs two accounts, `username` is only unique within each table, and every login has to look in three places.

Merging does cost something. `course.teacher_id` used to point at `teacher`, so it was certainly a teacher; a foreign key to `account` can't check the role. Make up for it with a `teacher_profile(account_id, bio)` table and point `course.teacher_id` at that. If one person can have several roles, add an `account_role` table.

I would keep separate tables when the two kinds of user really have nothing to do with each other, for example when admins are internal staff who log in through SSO.
::::

## Useful phrases for interviews

- "The rating is an attribute of the relationship, so it belongs on the enrolment table, not on the course."
- "I aggregate each level in its own CTE first and join afterwards, so the counts don't fan out."
- "That condition has to go in the ON clause, otherwise the LEFT JOIN quietly becomes an inner join."
- "`updated_date` tells you when the row last changed, not when the lesson was completed, so I'd add a `completed_at` column."
- "The redundant `course_id` can drift from the lesson's real course; a composite foreign key would let the database enforce it."
- "I'd rather have one account table with roles than three tables that duplicate the login columns."
- "`LIMIT 5` cuts through ties; if ties matter, I use `DENSE_RANK` and filter on the rank."
- "The requirement is ambiguous, so let me state my interpretation before I write the query."
- "In MySQL I always declare foreign keys at table level, because MySQL 8.4 silently ignores inline `REFERENCES`."
