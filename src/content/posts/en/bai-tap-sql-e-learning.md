---
title: "SQL exercises on the E-Learning database: ratings, lesson progress and a schema review"
description: "Nine SQL queries on the real schema of the online-course pet project (separate Teacher/Admin tables, ratings on the enrolment, START/PROCESSING/DONE progress), with the fan-out and LEFT JOIN traps and a PR-style schema review."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [e-learning-schema, left-join, fan-out, window-functions, schema-review, check-constraint]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · **6. SQL on the E-Learning database**

This post solves 9 SQL questions on the **real schema** of the E-Learning pet project (teachers, courses, chapters, lessons, learners who enrol, rate and progress lesson by lesson), then reviews that schema like a pull request. The real schema shapes the answers: teachers and admins are separate tables, ratings sit on the enrolment table, and progress uses `START/PROCESSING/DONE`. Review joins, GROUP BY/HAVING and evaluation order in [part 5](/en/posts/bai-tap-sql-join-group-by) first, and write each query yourself before opening the solution.

:::summary
- A rating belongs to the enrolment `user_course`, not to `course`; lesson progress lives in `user_course_lesson`.
- Fan-out: joining down to children repeats parent rows; use `COUNT(DISTINCT)` or one CTE per level.
- Filter the right-hand table of a LEFT JOIN in `ON`; in `WHERE` it becomes an INNER JOIN.
- Percentages: same filter on numerator and denominator, `NULLIF` against divide-by-zero, `100.0` against integer division.
- `LIMIT 5` cuts through ties; to keep them, use `DENSE_RANK`.
- Trap #1: the redundant `course_id` in `user_course_lesson` can drift from `lesson → chapter → course`.
- Review: one `account` + role, statuses as `ENUM`/`CHECK`, MySQL ignores inline `REFERENCES`.

**Picture it:** `user_course` is an enrolment slip: rating and progress go on each learner's slip, not on the course's cover page.
:::

**At a glance:**

```mermaid
flowchart LR
  U[user] --> UC["user_course: rating"]
  C[course] --> UC
  UC --> UCL["user_course_lesson: progress"]
  Q[Writing queries] --> F["Fan-out: COUNT DISTINCT / CTE"]
  Q --> LJ["Filter LEFT JOIN in ON"]
  Q --> P["Ratios: NULLIF, 100.0"]
  Q --> RK["Keep ties: DENSE_RANK"]
```

::::sheet
### Where the data lives
**Rating** belongs to the enrolment `user_course`, not to `course`. Per-lesson progress lives in `user_course_lesson`; a lesson belongs to a course through its chapter.

```mermaid
flowchart TD
  U["user"] --> UC["user_course: rating, review"]
  C["course"] --> UC
  UC --> UCL["user_course_lesson: progress"]
  C --> CH["chapter"]
  CH --> L["lesson"]
  L --> UCL
```

### Fan-out when joining children
Joining `course → chapter → lesson` **repeats** each chapter once per lesson, so `COUNT(ch.id)` counts lessons, not chapters.

```sql
SELECT c.name,
  COUNT(DISTINCT ch.id) AS chapters,
  COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id
LEFT JOIN lesson l   ON l.chapter_id = ch.id
GROUP BY c.id, c.name;
```

### LEFT JOIN: filter in ON
Conditions on the right-hand table go in **`ON`**. Put them in `WHERE` and the NULL rows drop out, turning it into an INNER JOIN.

| Put `status = 'DONE'` in | Result |
| --- | --- |
| `ON` | Students with no progress still show, count 0 |
| `WHERE` | Students with no progress vanish |

### Percentages and ranking
Compute total lessons and DONE lessons in **two separate CTEs** (no fan-out), both counting only `ACTIVE` lessons, then join.

- `100.0 * done / NULLIF(total, 0)`: no integer division, no divide by 0
- Numerator and denominator filtered differently: over 100%
- `LIMIT 5` cuts through ties; keep them with `DENSE_RANK`
- Ranking by average rating needs a minimum review count

### Review the schema like a PR
The schema is fine for learning JOINs, but as a real PR it needs changes.

| Problem | Proposal |
| --- | --- |
| Three tables user, teacher, admin | One `account` + role |
| Free-text `status varchar` | `ENUM` or `CHECK` |
| No `completed_at` | Add it, written once |
| Column named `order` (keyword) | Rename to `position` |

### Remember
- Counting parents after joining children: `COUNT(DISTINCT)` or CTEs.
- With `SUM`, `DISTINCT` can't help: aggregate before joining.
- `updated_date` is the last edit, not the completion time.
- In MySQL, verify foreign keys with `SHOW CREATE TABLE`.
### Interview points
- Why is rating on `user_course`? → It's an attribute of the student–course N–M link.
- How to compute % completed? → Two counting CTEs, LEFT JOIN, `NULLIF`, `100.0`.
- Redundant `course_id` in the progress table? → Can drift; check it or use a composite FK.
### Common mistakes
- `course_id` in `user_course_lesson` drifts from `lesson → chapter → course`, no constraint catches it.
- Inline `REFERENCES` in MySQL: silently ignored, no foreign key.
- Filtering the LEFT JOIN's right table in `WHERE`, losing rows.
::::

## 1. The pet project's E-Learning schema

**Key idea:** three separate account tables; the rating is on `user_course`, progress on `user_course_lesson`, and a lesson belongs to a course through its chapter.

The schema follows the physical diagram, with snake_case table names and every column kept; `lesson` has no `course_id`. The step-by-step ERD is in [Databases: ERD, joins, GROUP BY — Exercise 1](/en/posts/database-erd-join-group-by), the JPA side in the [ORM and JPA](/en/posts/orm-va-jpa) series.

```sql
-- Learners (the User table in the diagram). Teachers and admins are SEPARATE tables, not roles.
user(id PK, username UNIQUE, password, status, nickname, created_date, updated_date)
full_name(id PK, first_name, mid_name, last_name, status, created_date, updated_date,
          user_id FK -> user)                          -- 1-1 with user
address(id PK, country, city, district, street, address_detail)
user_address(user_id FK, address_id FK, PK(user_id, address_id))   -- N-M

admin(id PK, username UNIQUE, password, status, created_date, updated_date)
teacher(id PK, username UNIQUE, password, status, name, created_date, updated_date)

course(id PK, name, description, status, teacher_id FK -> teacher, created_date, updated_date)  -- teacher 1-N course
chapter(id PK, name, description, status, `order`, course_id FK, created_date, updated_date)
lesson(id PK, name, description, status, type, url, `order`, chapter_id FK, created_date, updated_date)

-- Enrolment: also where a learner's rating and review of the course are stored
user_course(user_id FK, course_id FK, rating, review, status, created_date, updated_date,
            PK(user_id, course_id))
-- Per-lesson progress of one enrolment
user_course_lesson(user_id, course_id, lesson_id FK, status, created_date, updated_date,
                   PK(user_id, course_id, lesson_id), FK(user_id, course_id) -> user_course)
```

Value conventions (from the notes on the diagram):

| Column | Values |
| --- | --- |
| `user_course.status`, `user_course_lesson.status` | `START`, `PROCESSING`, `DONE` (progress) |
| `status` on the "config" tables: user, admin, teacher, course, lesson | `ACTIVE`, `INACTIVE` |
| `lesson.type` | `VIDEO`, `PDF`, `DOCX`, `SLIDE` |

| The question says | Column |
| --- | --- |
| "Completed lesson" | `user_course_lesson.status = 'DONE'` |
| "Course rating" | `user_course.rating` |
| "Locked account" | `user.status = 'INACTIVE'` |
| "Course currently taught" | `course.status = 'ACTIVE'` |

:::pitfall[A common diagram has typos and contradicts itself on Teacher–Course]{level=junior}
It says `Tearcher`, `tearcher_id`, `User_Course_Lession`, `SLICE`; they should be `Teacher`, `teacher_id`, `User_Course_Lesson`, `SLIDE`. The Chen diagram draws Course–Teacher as **N–M**, the physical one has `course.teacher_id`, which is **1–N**; several instructors per course need a `course_teacher` join table.
:::

::::deep[Why name typos and relationship mismatches are worth fixing early]
- Once a misspelled name is in production, renaming means a migration with downtime or a period of supporting both names.
- The two levels of design (Chen and physical) must agree; 1–N means one teacher per course.
- The value conventions in the table above come from the notes on the diagram.
::::

## Exercises

### Exercise 1: nine queries

All nine queries ran on MySQL 8.4 against sample data (a locked learner, an INACTIVE course, hidden chapters and lessons, an empty course), with results checked by hand.

**Q1. Top 5 highest-rated courses.**

The crux: the rating sits on `user_course` and can be NULL; you need a minimum number of ratings so a course with a single 5-star rating doesn't top the list.

::::deep[Solution to Q1]
```sql
SELECT c.id, c.name,
       ROUND(AVG(uc.rating), 2) AS avg_rating,
       COUNT(uc.rating)         AS ratings

FROM course c
JOIN user_course uc ON uc.course_id = c.id
WHERE c.status = 'ACTIVE'
  AND uc.rating IS NOT NULL
GROUP BY c.id, c.name
HAVING COUNT(uc.rating) >= 10        -- stop a course with a single 5-star rating from topping the list
ORDER BY avg_rating DESC, ratings DESC
LIMIT 5;
```

A learner can enrol without rating, so the rating is nullable. `AVG` and `COUNT(uc.rating)` already skip NULLs; `WHERE uc.rating IS NOT NULL` just makes the intent explicit and shrinks the rows to group.
::::

:::tradeoff[Ranking by average rating: a minimum count or a weighted average]{level=mid}
A minimum count (`HAVING COUNT(uc.rating) >= 10`) is a product decision. Real platforms often use a weighted (Bayesian) average, which pulls the score of a course with few ratings towards the overall mean.
:::

**Q2. Top 5 learners enrolled in the most courses.**

The crux: every row in `user` is a learner, so no role filter; the name is in a 1-1 table, hence `LEFT JOIN`; for ties, use `DENSE_RANK`.

::::deep[Solution to Q2]
```sql
SELECT u.id, u.username,
       CONCAT_WS(' ', f.last_name, f.mid_name, f.first_name) AS full_name,
       COUNT(*) AS courses
FROM user u
JOIN user_course uc   ON uc.user_id = u.id
LEFT JOIN full_name f ON f.user_id = u.id
GROUP BY u.id, u.username, f.last_name, f.mid_name, f.first_name
ORDER BY courses DESC, u.id
LIMIT 5;
```

- Teachers live in their own `teacher` table, so there is no role filter as in a merged schema.
- `LEFT JOIN full_name` keeps users without a name record. `CONCAT_WS` skips NULL parts, so there is no stray double space when there is no middle name.
- `u.id` in `ORDER BY` keeps the output stable on ties.

`LIMIT 5` still cuts through a tie between 5th and 6th place. To keep everyone who ties, use a window function (a function computed over a "window" of rows without collapsing them):

```sql
SELECT id, username, courses
FROM (
  SELECT u.id, u.username, COUNT(*) AS courses,
         DENSE_RANK() OVER (ORDER BY COUNT(*) DESC) AS rnk
  FROM user u
  JOIN user_course uc ON uc.user_id = u.id
  GROUP BY u.id, u.username
) t
WHERE rnk <= 5;
```
::::

**Q3. Top 5 courses with the most chapters and lessons.**

The crux: count chapters with `COUNT(DISTINCT ch.id)` because of fan-out; filter chapter/lesson `status` in `ON` so an empty course still shows up with zeros.

::::deep[Solution to Q3]
```sql
SELECT c.id, c.name,
       COUNT(DISTINCT ch.id) AS chapters,
       COUNT(l.id)           AS lessons
FROM course c
LEFT JOIN chapter ch ON ch.course_id = c.id  AND ch.status = 'ACTIVE'
LEFT JOIN lesson  l  ON l.chapter_id = ch.id AND l.status  = 'ACTIVE'
WHERE c.status = 'ACTIVE'
GROUP BY c.id, c.name
ORDER BY lessons DESC, chapters DESC
LIMIT 5;
```

Putting the chapter and lesson `status = 'ACTIVE'` filters in `WHERE` would drop the NULL rows the LEFT JOIN produces, turning it into an INNER JOIN and losing courses with no chapters yet.
::::

:::pitfall[Fan-out from joining down to a child table inflates COUNT]{level=mid}
*Fan-out* (parent rows multiplied when you join down to a child table): `COUNT(ch.id)` gives lessons, not chapters. Use `COUNT(DISTINCT ch.id)`, or count each level in its own subquery/CTE and join the results.
:::

**Q4. The 5 lessons a learner completed most recently.**

The crux: the schema has no `completed_at`, so all you have is the `updated_date` of DONE rows, and that isn't quite the completion time.

::::deep[Solution to Q4]
```sql
SELECT l.id, l.name AS lesson, c.name AS course, ucl.updated_date AS completed_at
FROM user_course_lesson ucl
JOIN lesson l ON l.id = ucl.lesson_id
JOIN course c ON c.id = ucl.course_id
WHERE ucl.user_id = :userId
  AND ucl.status  = 'DONE'
ORDER BY ucl.updated_date DESC
LIMIT 5;
-- Suggested index: (user_id, status, updated_date), so the whole history isn't sorted
```
::::

:::pitfall[updated_date is not the completion time]{level=mid}
`updated_date` is when the row was **last modified**, not when it became DONE: one data-fix job and the "most recent" order is silently wrong. A business event that matters deserves its own `completed_at` column, written once.
:::

::::deep[More on updated_date]
- A new column (say, seconds watched) being updated also changes `updated_date`.
- The column is nullable, and MySQL sorts NULLs last under `ORDER BY ... DESC`.
- `completed_at` is written only when the status flips to DONE.
::::

**Q5. For one course, how many lessons each learner has completed in each chapter** (learner name, course name, chapter name, lessons done in that chapter).

The crux: start from the enrolment, go through **every chapter** of the course, and only then LEFT JOIN down to progress, with `ucl.status = 'DONE'` inside `ON`.

::::deep[Solution to Q5]
```sql
SELECT u.username,
       CONCAT_WS(' ', f.last_name, f.mid_name, f.first_name) AS full_name,
       c.name  AS course,
       ch.name AS chapter,
       COUNT(ucl.lesson_id) AS done_lessons
FROM user_course uc
JOIN user u           ON u.id = uc.user_id
LEFT JOIN full_name f ON f.user_id = u.id
JOIN course c         ON c.id = uc.course_id
JOIN chapter ch       ON ch.course_id = c.id AND ch.status = 'ACTIVE'
LEFT JOIN lesson l    ON l.chapter_id = ch.id AND l.status = 'ACTIVE'
LEFT JOIN user_course_lesson ucl
       ON ucl.user_id   = uc.user_id
      AND ucl.course_id = uc.course_id
      AND ucl.lesson_id = l.id
      AND ucl.status    = 'DONE'
WHERE uc.course_id = :courseId
GROUP BY u.id, u.username, f.last_name, f.mid_name, f.first_name,
         c.name, ch.id, ch.name, ch.`order`
ORDER BY u.username, ch.`order`;
```

Because every chapter is joined first, a learner who hasn't touched a chapter still gets a row with 0. With `ucl.status = 'DONE'` in `WHERE`, chapters with no finished lesson would vanish from the result.

:::pitfall[`order` is a reserved word, so a column named order has to be quoted]{level=junior}
The `chapter` and `lesson` tables have a column called `order`, which clashes with `ORDER BY`. After a dot (`ch.order`) MySQL still reads it as a column name, but unqualified it is a syntax error: `CREATE TABLE ... (order INT)`, `INSERT INTO chapter(order, ...)` and `ORDER BY order` all fail.

You must quote it: `` `order` `` in MySQL, `"order"` in PostgreSQL. An ORM that generates unquoted SQL breaks too (in JPA you declare a quoted column name or turn on global quoting). Calling the column `position` or `sort_order` from day one avoids the whole mess.
:::
::::

**Q6. Courses that have learners with locked accounts, and who those learners are.**

The crux: the wording is vague and overlaps with Q8, so I read this one as the **per-course** version (one row per course, with the count and list of locked learners); Q8 is the detailed one-row-per-pair version.

::::deep[Solution to Q6]
```sql
SELECT c.id AS course_id, c.name AS course,
       COUNT(*) AS locked_students,
       GROUP_CONCAT(u.username ORDER BY u.username SEPARATOR ', ') AS usernames
FROM user_course uc
JOIN user   u ON u.id = uc.user_id AND u.status = 'INACTIVE'
JOIN course c ON c.id = uc.course_id
GROUP BY c.id, c.name;
```

If the intent was "list the locked courses and the locked learners separately" (both tables have a `status`), those are two independent queries, which you can stitch together with `UNION ALL`:

```sql
SELECT 'COURSE' AS kind, id, name AS label FROM course WHERE status = 'INACTIVE'
UNION ALL
SELECT 'USER', id, username FROM user WHERE status = 'INACTIVE';
```

On a real team, ask whoever wrote the requirement and write down the interpretation you agreed on.
::::

**Q7. Top 5 teachers currently teaching the most courses.**

The crux: "currently teaching" = `ACTIVE` courses of an `ACTIVE` teacher; that is a business assumption, so state it in the code review or a comment.

::::deep[Solution to Q7]
```sql
SELECT t.id, t.name, COUNT(*) AS active_courses
FROM teacher t
JOIN course c ON c.teacher_id = t.id AND c.status = 'ACTIVE'
WHERE t.status = 'ACTIVE'
GROUP BY t.id, t.name
ORDER BY active_courses DESC, t.id
LIMIT 5;
```

Retired (`INACTIVE`) courses don't count. I also filter `t.status = 'ACTIVE'`, because a locked teacher is no longer "teaching" even if their courses haven't been switched off yet.
::::

**Q8. Locked learners who are enrolled in courses: username and course name.**

The crux: two `status` columns with different meanings sit side by side (`user.status` is the account, ACTIVE/INACTIVE; `user_course.status` is progress, START/PROCESSING/DONE), so always qualify with the table alias.

::::deep[Solution to Q8]
```sql
SELECT u.username, c.name AS course, uc.status AS enrollment_status
FROM user u
JOIN user_course uc ON uc.user_id = u.id
JOIN course c       ON c.id = uc.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.name;
```
::::

**Q9. Each learner's completion percentage in each course.**

The crux: compute the lesson total and the DONE count in two separate CTEs (no fan-out), both counting only `ACTIVE` lessons, then LEFT JOIN them onto the enrolment.

::::deep[Solution to Q9]
```sql
WITH course_size AS (
  SELECT ch.course_id, COUNT(*) AS total_lessons
  FROM chapter ch
  JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
),
done AS (
  SELECT ucl.user_id, ucl.course_id, COUNT(*) AS done_lessons
  FROM user_course_lesson ucl
  JOIN lesson  l  ON l.id  = ucl.lesson_id AND l.status = 'ACTIVE'
  JOIN chapter ch ON ch.id = l.chapter_id  AND ch.status = 'ACTIVE'
                 AND ch.course_id = ucl.course_id      -- the lesson must really belong to this course
  WHERE ucl.status = 'DONE'
  GROUP BY ucl.user_id, ucl.course_id
)
SELECT u.username, c.name AS course,
       COALESCE(d.done_lessons, 0)  AS done_lessons,
       COALESCE(cs.total_lessons, 0) AS total_lessons,
       ROUND(100.0 * COALESCE(d.done_lessons, 0) / NULLIF(cs.total_lessons, 0), 2) AS percent_done
FROM user_course uc
JOIN user   u ON u.id = uc.user_id
JOIN course c ON c.id = uc.course_id
LEFT JOIN course_size cs ON cs.course_id = uc.course_id
LEFT JOIN done d         ON d.user_id = uc.user_id AND d.course_id = uc.course_id
ORDER BY c.name, percent_done DESC;
```

- The lesson total goes through `chapter → lesson`, because `lesson` has no `course_id`.
- If the denominator drops hidden lessons but the numerator still counts them, the percentage can exceed 100%.
- `NULLIF(..., 0)` guards against dividing by zero for a course with no lessons; `100.0` forces decimal division.
- The `ch.course_id = ucl.course_id` check in the `done` CTE blocks the trap described below.
::::

:::pitfall[The redundant course_id in user_course_lesson can disagree with lesson → chapter → course]{level=senior}
The only foreign keys are `(user_id, course_id) → user_course` and `lesson_id → lesson`; **nothing** guarantees that `lesson_id` belongs to that `course_id` (a lesson belongs to a course through `lesson.chapter_id → chapter.course_id`). One bug can record progress on a Java lesson against a SQL enrolment, and every report that trusts `ucl.course_id` is quietly wrong.

| How to block it | Where |
| --- | --- |
| Join back through `lesson → chapter`, check `ch.course_id = ucl.course_id` (as in Q9) | At query time |
| Validate before writing | Service |
| Add `course_id` to `lesson` with a UNIQUE `(id, course_id)`, use a composite foreign key `(lesson_id, course_id) → lesson(id, course_id)` | Database |
:::

### Exercise 2: review the schema like a pull request

**Task:** read the E-Learning schema from section 1 as if it were a design PR, list the problems and propose something better.

::::deep[Solution to Exercise 2: the review comments]
The schema is fine for practising joins, but as a real PR I would comment:

1. **Three duplicated account tables.** `user`, `teacher` and `admin` all carry `username`, `password` and `status`. As a result, someone who both learns and teaches needs two accounts, `username` is only unique within each table, and login has to look in three places.
2. **`full_name` as a separate 1-1 table** is over-normalisation: every screen that shows a name pays an extra join for nothing (names aren't shared between users). Fold the name columns into the account table.
3. **Status as free-form `varchar(50)`**: nothing stops `'DONEE'` or `'active'`. Use `ENUM`, a `CHECK` (enforced by MySQL since 8.0.16) or a lookup table with a foreign key.
4. **`rating` has no domain constraint** (`CHECK (rating BETWEEN 1 AND 5)`), **`password`** should be `password_hash`, and there is **no `completed_at`** for the single most important event in a learning system.
5. **`order` is a keyword**, and there should be a `UNIQUE (chapter_id, position)` so two lessons can't share a slot.
6. **`course.name varchar(50)`** is too short for real course titles.
::::

:::tradeoff[E-Learning accounts: separate user/teacher/admin tables or one account table with roles]{level=senior}
| | Three separate tables (as above) | One `account` table + `role` |
| --- | --- | --- |
| Gain | Own columns per type, no NULL-filled ones; FK `course.teacher_id → teacher` guarantees the instructor is a teacher | Login, authorisation and account locking in one place, maps onto Spring Security |
| Cost | Duplicated login columns, one person can't both learn and teach with one account, usernames collide across tables, login checks several places | A foreign key can't check "teacher_id must have the TEACHER role": check in the service or use a profile table |

Real systems usually go with the second option plus role-specific profile tables such as `teacher_profile(account_id PK/FK, bio, ...)` for the foreign key to point at; for several roles per person, use an `account_role` table.
:::

::::deep[Solution: the proposed schema (MySQL 8.4 DDL)]
Trimmed; I ran it on MySQL 8.4, and both the `CHECK` constraints and the foreign keys reject bad data.

```sql
CREATE TABLE account (
  id            BIGINT PRIMARY KEY AUTO_INCREMENT,
  username      VARCHAR(255) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          ENUM('STUDENT','TEACHER','ADMIN') NOT NULL,
  status        ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  first_name VARCHAR(100), middle_name VARCHAR(100), last_name VARCHAR(100),
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE lesson (
  id         BIGINT PRIMARY KEY AUTO_INCREMENT,
  chapter_id BIGINT NOT NULL,
  name       VARCHAR(255) NOT NULL,
  type       ENUM('VIDEO','PDF','DOCX','SLIDE') NOT NULL,
  url        VARCHAR(1024) NOT NULL,
  position   INT NOT NULL,
  status     ENUM('ACTIVE','INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  UNIQUE (chapter_id, position),
  FOREIGN KEY (chapter_id) REFERENCES chapter(id)
);

CREATE TABLE enrollment (                 -- user_course
  student_id  BIGINT NOT NULL,
  course_id   BIGINT NOT NULL,
  status      ENUM('START','PROCESSING','DONE') NOT NULL DEFAULT 'START',
  rating      TINYINT NULL CHECK (rating BETWEEN 1 AND 5),
  review      VARCHAR(2000) NULL,
  enrolled_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (student_id, course_id),
  FOREIGN KEY (student_id) REFERENCES account(id),
  FOREIGN KEY (course_id)  REFERENCES course(id)
);

CREATE TABLE lesson_progress (            -- user_course_lesson
  student_id   BIGINT NOT NULL,
  course_id    BIGINT NOT NULL,
  lesson_id    BIGINT NOT NULL,
  status       ENUM('START','PROCESSING','DONE') NOT NULL DEFAULT 'START',
  completed_at TIMESTAMP NULL,
  PRIMARY KEY (student_id, course_id, lesson_id),
  FOREIGN KEY (student_id, course_id) REFERENCES enrollment(student_id, course_id),
  FOREIGN KEY (lesson_id) REFERENCES lesson(id),
  INDEX idx_recent_done (student_id, status, completed_at),
  CHECK ((status = 'DONE') = (completed_at IS NOT NULL))  -- DONE must have a completed_at
);
```
::::

:::pitfall[MySQL ignores REFERENCES written inline in a column definition]{level=senior}
MySQL 8.x, including 8.4 LTS, **parses and throws away** `teacher_id BIGINT NOT NULL REFERENCES account(id)`: no error, no constraint, and inserting a non-existent `teacher_id = 999` succeeds. Always declare it at table level, `FOREIGN KEY (teacher_id) REFERENCES account(id)`, then verify with `SHOW CREATE TABLE` or `information_schema.REFERENTIAL_CONSTRAINTS`.
:::

::::deep[Inline REFERENCES: MySQL versus PostgreSQL]
- An inline foreign key is standard SQL syntax; PostgreSQL enforces it normally.
- So a script ported from Postgres to MySQL can lose its foreign keys without anyone noticing.
- This showed up while test-running the E-Learning schema itself.
::::

## Remember

- [ ] The rating is on `user_course`: an attribute of the learner–course N–M link.
- [ ] "Completed most recently" needs `completed_at`, not `updated_date`.
- [ ] Counting parents after joining children: `COUNT(DISTINCT)` or CTEs; with `SUM`, `DISTINCT` can't save you.
- [ ] LEFT JOIN filters on the right table go in `ON`; percentages never exceed 100%, with `NULLIF` and `100.0`.
- [ ] The redundant `course_id` can drift: block it in the query, the service or with a composite FK.
- [ ] Schema review: `account` + role, `ENUM`/`CHECK`, rename the `order` column, table-level FKs in MySQL.

## Useful phrases for interviews

- "The rating is an attribute of the relationship, so it belongs on the enrolment table, not on the course."
- "I aggregate each level in its own CTE first and join afterwards, so the counts don't fan out."
- "That condition has to go in the ON clause, otherwise the LEFT JOIN quietly becomes an inner join."
- "`updated_date` tells you when the row last changed, not when the lesson was completed, so I'd add a `completed_at` column."
- "The redundant `course_id` can drift from the lesson's real course; a composite foreign key would let the database enforce it."
- "I'd rather have one account table with roles than three tables that duplicate the login columns."
- "`LIMIT 5` cuts through ties; if ties matter, I use `DENSE_RANK` and filter on the rank."
- "The requirement is ambiguous, so let me state my interpretation before I write the query."
- "In MySQL I always declare foreign keys at table level, because inline `REFERENCES` is silently ignored."
