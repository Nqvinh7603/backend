---
title: "SQL on the E-Learning database: reviewing AI-written queries for ratings, lesson progress and the schema"
description: "Why a course dashboard reports 37 chapters for a 4-chapter course and 112% completion: fan-out when joining down to child tables, a numerator and denominator that disagree, a redundant course_id. How to review AI-written SQL and schema on the E-Learning database, with 9 hands-on queries."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [e-learning-schema, left-join, fan-out, window-functions, schema-review, check-constraint]
---

> **Backend practice** series: [1. Requirements and data design](/en/posts/pet-project-thuc-hanh) · [2. APIs and overbooking](/en/posts/pet-project-api-va-trien-khai) · [3. Interview review](/en/posts/pet-project-thuc-hanh-phan-2) · [4. Recursion and sorting](/en/posts/bai-tap-de-quy-va-sap-xep) · [5. SQL exercises](/en/posts/bai-tap-sql-join-group-by) · **6. SQL on the E-Learning database**

:::summary
```mermaid
flowchart LR
  C["course"] --> CH["chapter"] --> L["lesson"]
  U["user"] --> UC["user_course: rating"]
  C --> UC
  UC --> UCL["user_course_lesson: progress"]
  L --> UCL
```

- Joining down to a child table repeats each parent row (fan-out): count parents with `COUNT(DISTINCT)` or aggregate per level in a CTE.
- The rating belongs to the enrolment `user_course` and can be NULL; ranking by average needs a minimum number of ratings.
- Percentages: numerator and denominator share one filter, `NULLIF` stops division by zero, `100.0` avoids integer division; anything above 100% is a bug.
- The redundant `course_id` in `user_course_lesson` can drift from `lesson → chapter → course`; block it with a check join or a composite foreign key.
- Schema review: one `account` + role, statuses as `ENUM`/`CHECK`, and MySQL 8.4 ignores inline `REFERENCES`.

**Read on if:** you are about to review an AI-written report or migration on a schema with several parent–child levels.
:::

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

## 1. The real problem

An AI-written dashboard for an online course platform: the course "SQL basics" has 4 chapters and 37 lessons, yet the "chapters" column says 37. The completion table shows 40 learners at 112%. No query raised an error.

## 2. Why the numbers multiply while the query still runs

**Key idea:** each join down to a child table repeats the parent row once per child; an aggregate on a parent column counts those copies too.

```mermaid
flowchart LR
  C["1 course"] --> CH["4 chapters"] --> L["37 lessons"]
  L --> R["37 rows after the JOIN: COUNT(ch.id) = 37"]
```

Not just SQL: JPA `JOIN FETCH` on two collections at once, or pandas `merge` followed by `sum`, multiplies rows the same way.

| Trap | Symptom | Root cause |
| --- | --- | --- |
| `COUNT(ch.id)` after joining lessons | 4 chapters reported as 37 | each chapter repeats once per lesson |
| `SUM` on a parent column after joining children | total multiplied N times | `DISTINCT` merges equal values by mistake |
| Numerator and denominator filtered differently | percentage above 100% | the denominator drops hidden lessons, the numerator still counts them |
| Redundant `course_id` drifts | a Java lesson counted in the SQL course | no FK forces the lesson to belong to that course |
| `updated_date` used as "completed at" | "most recent" is wrong after a data-fix job | the column records the last edit, not the move to DONE |

LEFT JOIN and NULL traps: [the library SQL exercises](/en/posts/bai-tap-sql-join-group-by).

## 3. Mental model

**Key idea:** aggregate at the level you count, then join upwards. Before writing, ask: what is one result row, and how many times does each JOIN multiply rows.

| Tool | Use when | Don't use when |
| --- | --- | --- |
| `COUNT(DISTINCT ch.id)` | counting parents after one join down | you need `SUM`/`AVG` of a parent column |
| A CTE per level | percentages, totals, or joins across several levels | a single table, no joins |
| `HAVING COUNT(uc.rating) >= 10` | ranking by average rating, dropping courses with few ratings | the product chose a weighted average |
| `DENSE_RANK` | top N that keeps ties | a fixed number of slots, exactly N rows |
| A `completed_at` column written once | a business event needs its time | you only need the last edit time |
| A composite foreign key | a redundant column must match the source path | you can drop the redundant column |

## 4. In SQL: MySQL and PostgreSQL

**Key idea:** a correct completion rate is two CTEs with the same filter, LEFT JOINed to the enrolment (the syntax runs on MySQL 8.4 and PostgreSQL).

```sql
WITH course_size AS (            -- denominator: ACTIVE lessons per course
  SELECT ch.course_id, COUNT(*) AS total
  FROM chapter ch JOIN lesson l ON l.chapter_id = ch.id
  WHERE ch.status = 'ACTIVE' AND l.status = 'ACTIVE'
  GROUP BY ch.course_id
),
done AS (                        -- numerator: same filter as the denominator
  SELECT ucl.user_id, ucl.course_id, COUNT(*) AS done
  FROM user_course_lesson ucl
  JOIN lesson l   ON l.id = ucl.lesson_id AND l.status = 'ACTIVE'
  JOIN chapter ch ON ch.id = l.chapter_id AND ch.status = 'ACTIVE'
                 AND ch.course_id = ucl.course_id   -- block a drifted course_id
  WHERE ucl.status = 'DONE'
  GROUP BY ucl.user_id, ucl.course_id
)
SELECT uc.user_id, uc.course_id,
       ROUND(100.0 * COALESCE(d.done, 0) / NULLIF(cs.total, 0), 2) AS percent_done
FROM user_course uc
LEFT JOIN course_size cs ON cs.course_id = uc.course_id
LEFT JOIN done d ON d.user_id = uc.user_id AND d.course_id = uc.course_id;
```

Other stacks: JPA, Prisma and the Django ORM fan out when counting through a collection too; use `count(distinct …)` and read the generated SQL in the log.

::::deep[The full E-Learning schema and value conventions]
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

**Why name typos and relationship mismatches are worth fixing early**

- Once a misspelled name is in production, renaming means a migration with downtime or a period of supporting both names.
- The two levels of design (Chen and physical) must agree; 1–N means one teacher per course.
- The value conventions in the table above come from the notes on the diagram.
::::

::::deep[Where MySQL and PostgreSQL differ on this schema]
| Topic | MySQL 8.4 LTS | PostgreSQL |
| --- | --- | --- |
| A column named `order` | quote `` `order` `` | quote `"order"` |
| Concatenate strings per group | `GROUP_CONCAT(u.username SEPARATOR ', ')` | `string_agg(u.username, ', ')` |
| `REFERENCES` written inline on a column | 8.4 parses and ignores it; enforced from 9.0 (including 9.7 LTS) | enforced |
| NULL under `ORDER BY … DESC` | NULL sorts lowest, so it goes last | `NULLS FIRST` by default, so it goes first |
| `SUM(ucl.status = 'DONE')` | works (a boolean is 0/1) | error; write `COUNT(*) FILTER (WHERE …)` |
| `CHECK` | enforced since 8.0.16 | enforced |

`CONCAT_WS` exists in both. The hands-on solutions below are written for MySQL 8.4.
::::

## 5. Working with AI

**Key idea:** an AI writes multi-level joins with correct syntax; it goes wrong on how often rows multiply, on the numerator and denominator filters, and on constraints the schema doesn't actually have.

**Hand to the AI:** a draft from the task and the DDL, sample data with edge cases (an empty course, hidden lessons, progress written under the wrong course).

**Check in AI-written code:**

- [ ] Every join down to a child table: `COUNT` on the parent uses `DISTINCT`, or was aggregated in a CTE first.
- [ ] No `SUM`/`AVG` on a parent column after joining down to children.
- [ ] Percentages: numerator and denominator share `status = 'ACTIVE'`, with `NULLIF(…, 0)` and `100.0`; no sample row comes out above 100%.
- [ ] Joins to `user_course_lesson` use all three key columns: `user_id`, `course_id`, `lesson_id`.
- [ ] Every `status` carries a table alias (`u.status` is the account, `uc.status` is progress).
- [ ] DDL for MySQL 8.4 declares foreign keys at table level; verify with `SHOW CREATE TABLE`.

**Sample prompt:**

```text
Here is the DDL of the E-Learning database (MySQL 8.4) and a report task.
Write the SQL, then before giving it to me:
1. Say what one result row is, and for each JOIN, how many times it multiplies rows.
2. For each COUNT/SUM/AVG, show that it does not count copies created by fan-out.
3. For any percentage: list the numerator's and the denominator's filters side by side.
4. Generate sample data: an empty course, an INACTIVE lesson, a learner with no progress, one progress row with the wrong course_id; include the expected result worked out by hand.
5. Point out anything the query assumes that the schema does not enforce.
```

## 6. Exercises for the AI era

**Key idea:** find how often rows multiply and what the schema fails to protect before trusting a number.

### Exercise 1: Review "completion rate in one query, no CTE needed"

The AI wrote the query below (MySQL 8.4) and described it as "shorter than the CTE version, same result". A learner who finished 2/10 lessons shows 100%; a learner with no progress shows NULL instead of 0. Find the bug, give the minimal data that proves it, fix it.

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

::::deep[Solution to Exercise 1]
- **Bug:** the `ON` for `user_course_lesson` is missing `ucl.lesson_id = l.id`. Every lesson pairs with **every** progress row of the enrolment: a Cartesian-style fan-out.
- **Proof data:** one course, one chapter, 10 ACTIVE lessons; learner A has 2 progress rows, both DONE. The join yields 10 × 2 = 20 rows, `SUM` = 20, `COUNT(l.id)` = 20, giving 100.00. Expected 20.00.
- **The NULL case:** learner B has no progress: 10 rows with a NULL `ucl`, `ucl.status = 'DONE'` is NULL, and `SUM` over all NULLs is NULL.
- **Quick fix:** add `AND ucl.lesson_id = l.id AND ucl.status = 'DONE'` to the `ON` (each lesson matches at most one row thanks to the primary key), then compute `100.0 * COUNT(ucl.lesson_id) / NULLIF(COUNT(l.id), 0)`.
- **Still left:** `JOIN chapter` is an INNER join, so a course with no ACTIVE chapter drops the enrolment entirely. The two-CTE version in section 4 keeps every enrolment and is easier to check.
::::

### Exercise 2: Choose between two account designs

The AI proposes two versions: (A) keep the three tables `user`, `teacher`, `admin` as in the current schema; (B) one `account` table with a `role`. Soon teachers will be able to buy other people's courses. Choose, give your reasons and when the choice would change.

::::deep[Solution to Exercise 2: review comments and the trade-off]
**Task:** read the E-Learning schema (the "full E-Learning schema" fold in section 4) as if it were a design PR, list the problems and propose something better.

The schema is fine for practising joins, but as a real PR I would comment:

1. **Three duplicated account tables.** `user`, `teacher` and `admin` all carry `username`, `password` and `status`. As a result, someone who both learns and teaches needs two accounts, `username` is only unique within each table, and login has to look in three places.
2. **`full_name` as a separate 1-1 table** is over-normalisation: every screen that shows a name pays an extra join for nothing (names aren't shared between users). Fold the name columns into the account table.
3. **Status as free-form `varchar(50)`**: nothing stops `'DONEE'` or `'active'`. Use `ENUM`, a `CHECK` (enforced by MySQL since 8.0.16) or a lookup table with a foreign key.
4. **`rating` has no domain constraint** (`CHECK (rating BETWEEN 1 AND 5)`), **`password`** should be `password_hash`, and there is **no `completed_at`** for the single most important event in a learning system.
5. **`order` is a keyword**, and there should be a `UNIQUE (chapter_id, position)` so two lessons can't share a slot.
6. **`course.name varchar(50)`** is too short for real course titles.

:::tradeoff[E-Learning accounts: separate user/teacher/admin tables or one account table with roles]{level=senior}
| | Three separate tables (as above) | One `account` table + `role` |
| --- | --- | --- |
| Gain | Own columns per type, no NULL-filled ones; FK `course.teacher_id → teacher` guarantees the instructor is a teacher | Login, authorisation and account locking in one place, maps onto Spring Security |
| Cost | Duplicated login columns, one person can't both learn and teach with one account, usernames collide across tables, login checks several places | A foreign key can't check "teacher_id must have the TEACHER role": check in the service or use a profile table |

Real systems usually go with the second option plus role-specific profile tables such as `teacher_profile(account_id PK/FK, bio, ...)` for the foreign key to point at; for several roles per person, use an `account_role` table.
:::

With "teachers are learners too", choose (B): version (A) forces one person to hold two accounts. Keep (A) only when the three kinds of user really are separate (for example internal admins signing in through their own SSO).
::::

::::deep[The proposed schema (MySQL 8.4 DDL)]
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

### Exercise 3: Read an incident

After importing data from the old system, 40 learners in "SQL basics" sit at 112%. The completion query is missing the line `AND ch.course_id = ucl.course_id`. `SHOW CREATE TABLE user_course_lesson` shows no `FOREIGN KEY` at all, although the AI-written migration has `lesson_id BIGINT NOT NULL REFERENCES lesson(id)`. Diagnose it, say what to do in 15 minutes, and fix the root cause.

::::deep[Solution to Exercise 3]
- **Diagnosis:** the import script wrote progress for another course's lessons under the SQL course's `course_id`. The denominator counts only the SQL course's lessons, the numerator counts the foreign ones too, so the rate passes 100%. Nothing stopped it because the migration wrote `REFERENCES` inline, and MySQL 8.4 ignores it.
- **15 minutes:** count the drifted rows, add the check condition to the report, tell the data team to stop the script.

```sql
SELECT COUNT(*) AS drifted
FROM user_course_lesson ucl
JOIN lesson  l  ON l.id  = ucl.lesson_id
JOIN chapter ch ON ch.id = l.chapter_id
WHERE ch.course_id <> ucl.course_id;
```

- **Root fix:** clean up the drifted rows, declare foreign keys at table level, consider a composite foreign key (table below), and add a CI step that compares `information_schema.REFERENTIAL_CONSTRAINTS` with the expected list of foreign keys.

:::pitfall[The redundant course_id in user_course_lesson can disagree with lesson → chapter → course]{level=senior}
The only foreign keys are `(user_id, course_id) → user_course` and `lesson_id → lesson`; **nothing** guarantees that `lesson_id` belongs to that `course_id` (a lesson belongs to a course through `lesson.chapter_id → chapter.course_id`). One bug can record progress on a Java lesson against a SQL enrolment, and every report that trusts `ucl.course_id` is quietly wrong.

| How to block it | Where |
| --- | --- |
| Join back through `lesson → chapter`, check `ch.course_id = ucl.course_id` (as in Q9) | At query time |
| Validate before writing | Service |
| Add `course_id` to `lesson` with a UNIQUE `(id, course_id)`, use a composite foreign key `(lesson_id, course_id) → lesson(id, course_id)` | Database |
:::

:::pitfall[MySQL ignores REFERENCES written inline in a column definition]{level=senior}
MySQL 8.x, including 8.4 LTS, **parses and throws away** `teacher_id BIGINT NOT NULL REFERENCES account(id)`: no error, no constraint, and inserting a non-existent `teacher_id = 999` succeeds. Always declare it at table level, `FOREIGN KEY (teacher_id) REFERENCES account(id)`, then verify with `SHOW CREATE TABLE` or `information_schema.REFERENTIAL_CONSTRAINTS`.
:::

**Inline REFERENCES: MySQL versus PostgreSQL**

- An inline foreign key is standard SQL syntax; PostgreSQL enforces it normally.
- So a script ported from Postgres to MySQL can lose its foreign keys without anyone noticing.
- This showed up while test-running the E-Learning schema itself.
- From MySQL 9.0 (including 9.7 LTS), inline `REFERENCES` is enforced as a real foreign key. A script that must run on both 8.4 and 9.x should still write `FOREIGN KEY (...)` at table level.
::::

### Hands-on: 9 queries on the E-Learning database

All nine queries ran on MySQL 8.4 against sample data (a locked learner, an INACTIVE course, hidden chapters and lessons, an empty course), with results checked by hand.

Write them yourself or have an AI write them, then review against the checklist in section 5.

::::deep[Q1–Q3: ratings, most active learners, counting chapters and lessons]
**Q1. Top 5 highest-rated courses.**

The crux: the rating sits on `user_course` and can be NULL; you need a minimum number of ratings so a course with a single 5-star rating doesn't top the list.

*Solution to Q1*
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

:::tradeoff[Ranking by average rating: a minimum count or a weighted average]{level=mid}
A minimum count (`HAVING COUNT(uc.rating) >= 10`) is a product decision. Real platforms often use a weighted (Bayesian) average, which pulls the score of a course with few ratings towards the overall mean.
:::

**Q2. Top 5 learners enrolled in the most courses.**

The crux: every row in `user` is a learner, so no role filter; the name is in a 1-1 table, hence `LEFT JOIN`; for ties, use `DENSE_RANK`.

*Solution to Q2*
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

**Q3. Top 5 courses with the most chapters and lessons.**

The crux: count chapters with `COUNT(DISTINCT ch.id)` because of fan-out; filter chapter/lesson `status` in `ON` so an empty course still shows up with zeros.

*Solution to Q3*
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

:::pitfall[Fan-out from joining down to a child table inflates COUNT]{level=mid}
*Fan-out* (parent rows multiplied when you join down to a child table): `COUNT(ch.id)` gives lessons, not chapters. Use `COUNT(DISTINCT ch.id)`, or count each level in its own subquery/CTE and join the results.
:::
::::

::::deep[Q4–Q6: most recently completed, progress per chapter, locked learners]
**Q4. The 5 lessons a learner completed most recently.**

The crux: the schema has no `completed_at`, so all you have is the `updated_date` of DONE rows, and that isn't quite the completion time.

*Solution to Q4*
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

:::pitfall[updated_date is not the completion time]{level=mid}
`updated_date` is when the row was **last modified**, not when it became DONE: one data-fix job and the "most recent" order is silently wrong. A business event that matters deserves its own `completed_at` column, written once.
:::

**More on updated_date**

- A new column (say, seconds watched) being updated also changes `updated_date`.
- The column is nullable, and MySQL sorts NULLs last under `ORDER BY ... DESC`.
- `completed_at` is written only when the status flips to DONE.

**Q5. For one course, how many lessons each learner has completed in each chapter** (learner name, course name, chapter name, lessons done in that chapter).

The crux: start from the enrolment, go through **every chapter** of the course, and only then LEFT JOIN down to progress, with `ucl.status = 'DONE'` inside `ON`.

*Solution to Q5*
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

**Q6. Courses that have learners with locked accounts, and who those learners are.**

The crux: the wording is vague and overlaps with Q8, so I read this one as the **per-course** version (one row per course, with the count and list of locked learners); Q8 is the detailed one-row-per-pair version.

*Solution to Q6*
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

::::deep[Q7–Q9: teachers currently teaching, locked accounts, completion rate]
**Q7. Top 5 teachers currently teaching the most courses.**

The crux: "currently teaching" = `ACTIVE` courses of an `ACTIVE` teacher; that is a business assumption, so state it in the code review or a comment.

*Solution to Q7*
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

**Q8. Locked learners who are enrolled in courses: username and course name.**

The crux: two `status` columns with different meanings sit side by side (`user.status` is the account, ACTIVE/INACTIVE; `user_course.status` is progress, START/PROCESSING/DONE), so always qualify with the table alias.

*Solution to Q8*
```sql
SELECT u.username, c.name AS course, uc.status AS enrollment_status
FROM user u
JOIN user_course uc ON uc.user_id = u.id
JOIN course c       ON c.id = uc.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.name;
```

**Q9. Each learner's completion percentage in each course.**

The crux: compute the lesson total and the DONE count in two separate CTEs (no fan-out), both counting only `ACTIVE` lessons, then LEFT JOIN them onto the enrolment.

*Solution to Q9*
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

## Remember

- [ ] The rating is on `user_course`: an attribute of the learner–course N–M link.
- [ ] Counting parents after joining children: `COUNT(DISTINCT)` or CTEs; with `SUM`, `DISTINCT` can't save you.
- [ ] Percentages never exceed 100%: numerator and denominator share one filter, with `NULLIF` and `100.0`.
- [ ] "Completed most recently" needs `completed_at`, not `updated_date`.
- [ ] The redundant `course_id` can drift: block it in the query, the service or with a composite FK.
- [ ] Schema review: `account` + role, `ENUM`/`CHECK`, rename the `order` column, table-level FKs in MySQL 8.4.
- [ ] Review AI-written SQL with edge-case sample data and hand-computed results, not its claim of "same result".

References (checked November 2026): [MySQL 8.4: CREATE TABLE](https://dev.mysql.com/doc/refman/8.4/en/create-table.html), [MySQL 9.7: foreign keys](https://dev.mysql.com/doc/refman/9.7/en/create-table-foreign-keys.html), [MySQL: LTS and Innovation](https://dev.mysql.com/doc/refman/9.7/en/mysql-releases.html), [PostgreSQL: ORDER BY](https://www.postgresql.org/docs/current/queries-order.html), [PostgreSQL: FILTER](https://www.postgresql.org/docs/current/sql-expressions.html#SYNTAX-AGGREGATES).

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

