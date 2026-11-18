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

This part solves the 9 SQL questions from the second practice session on **the pet project's own database**: the online-course (E-Learning) platform with teachers, courses, chapters, lessons, and learners who enrol, rate courses and progress lesson by lesson. The blog used to answer them on a schema I made up, because the slide only shows the diagram as an image; this post redoes everything on the **real schema** from the slide, and the answers change quite a bit: teachers and admins are separate tables rather than roles, ratings sit on the enrolment table, and progress uses `START/PROCESSING/DONE` statuses.

Read first: the review of joins, GROUP BY/HAVING and evaluation order in [part 5](/en/posts/bai-tap-sql-join-group-by). How to use it: write each query yourself before comparing with the solution. The post ends with a senior-style review of the schema and the design I would propose instead.

## 1. The pet project's E-Learning schema

The slide only has an image of the physical diagram, so I transcribed it, switched table names to snake_case and kept every column. The step-by-step ERD design for this system is in [Databases: ERD, joins, GROUP BY — Exercise 1](/en/posts/database-erd-join-group-by), and the ORM/JPA side of the same schema is in the [ORM and JPA](/en/posts/orm-va-jpa) series. This post sticks to SQL.

```sql
-- Learners (the User table on the slide). Teachers and admins are SEPARATE tables, not roles.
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

-- Enrolment: also where a learner's rating and review of the course live
user_course(user_id FK, course_id FK, rating, review, status, created_date, updated_date,
            PK(user_id, course_id))
-- Per-lesson progress within one enrolment
user_course_lesson(user_id, course_id, lesson_id FK, status, created_date, updated_date,
                   PK(user_id, course_id, lesson_id), FK(user_id, course_id) -> user_course)
```

Value conventions (from the notes on the diagram):

| Column | Values |
| --- | --- |
| `user_course.status`, `user_course_lesson.status` | `START`, `PROCESSING`, `DONE` (progress) |
| `status` on the "config" tables: user, admin, teacher, course, lesson | `ACTIVE`, `INACTIVE` |
| `lesson.type` | `VIDEO`, `PDF`, `DOCX`, `SLIDE` |

So the words in the questions translate to columns like this: a "completed lesson" is `user_course_lesson.status = 'DONE'`; a "course rating" is `user_course.rating`; a "locked account" is `user.status = 'INACTIVE'`; a course "currently taught" is `course.status = 'ACTIVE'`.

:::pitfall[The slide's E-Learning diagram has typos and contradicts itself on Teacher–Course]{level=junior}
The physical diagram for the E-Learning practice names the table `Tearcher` and the column `tearcher_id`, has a note about `User_Course_Lession`, and lists a lesson type `SLICE`. They should be `Teacher`, `teacher_id`, `User_Course_Lesson` and `SLIDE`. Typos in table and column names are not harmless: once they reach production, renaming means a migration with downtime or a period of supporting both names. On top of that, the Chen diagram in the review section draws Course–Teacher as **N–M**, while the physical diagram has `course.teacher_id`, which is **1–N** (one teacher per course). The two levels of design have to agree; if a course can have several instructors, you need a `course_teacher` join table.
:::

## Exercises

### Exercise 1: nine queries

**Q1. Top 5 highest-rated courses.**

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

The rating sits on `user_course` and is nullable (a learner can enrol without rating). `AVG` and `COUNT(uc.rating)` already skip NULLs; the `WHERE uc.rating IS NOT NULL` just makes the intent explicit and shrinks the rows to group.

:::tradeoff[Ranking by average rating: a minimum count or a weighted average]{level=mid}
Ranking courses by average rating puts a course with a single 5-star rating on top. A minimum number of ratings (`HAVING COUNT(uc.rating) >= 10`) is a product decision; real platforms often use a weighted (Bayesian) average to balance score against volume.
:::

**Q2. Top 5 learners enrolled in the most courses.**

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

Because teachers live in their own `teacher` table, every row in `user` is a learner, so there is no role filter as there would be in a merged schema. The name sits in the 1-1 `full_name` table, hence the `LEFT JOIN`, so users without a name record still show up; `CONCAT_WS` skips the NULL parts (no stray double space when there is no middle name). `u.id` in `ORDER BY` keeps the output stable on ties. `LIMIT 5` still cuts through a tie between 5th and 6th place; to keep everyone who ties, use a window function:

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

The `status = 'ACTIVE'` filters for chapter and lesson go in `ON`, not `WHERE`, so a course with no chapters yet still shows up with zeros (putting them in `WHERE` would turn the LEFT JOIN into an INNER JOIN).

:::pitfall[Fan-out from joining down to a child table inflates COUNT]{level=mid}
The *fan-out* trap: when you join `course → chapter → lesson`, each chapter repeats once per lesson, so `COUNT(ch.id)` gives you the number of lessons, not chapters. To count a parent after joining down to its children, use `COUNT(DISTINCT ch.id)`, or count each level in its own subquery/CTE and join the results.
:::

**Q4. The 5 lessons a learner completed most recently.**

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
The slide's E-Learning schema has no `completed_at` column, so "completed most recently" can only use `user_course_lesson.updated_date` on rows with `status = 'DONE'`. That is the time the row was **last modified**, not the time it became DONE: if a data-fix job touches the row later, or you add a column (say, seconds watched) and update it, the "most recent" order silently goes wrong. The column is also nullable, and MySQL sorts NULLs last under `ORDER BY ... DESC`. A business event that matters deserves its own column: `completed_at`, written once when the status flips to DONE.
:::

**Q5. For one course, how many lessons each learner has completed in each chapter** (learner name, course name, chapter name, lessons done in that chapter).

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

Start from `user_course` (the enrolment), go through **every chapter** of the course, and only then LEFT JOIN down to progress, so a learner who hasn't touched a chapter still gets a row with 0. The `ucl.status = 'DONE'` condition has to live in `ON`: in `WHERE`, chapters with no finished lesson would vanish from the result.

:::pitfall[`order` is a reserved word, so a column named order has to be quoted]{level=junior}
The `chapter` and `lesson` tables in the E-Learning schema have a column called `order`, which clashes with `ORDER BY`. After a dot (`ch.order`) MySQL still reads it as a column name, but anywhere unqualified it is a syntax error: `CREATE TABLE ... (order INT)`, `INSERT INTO chapter(order, ...)` and `ORDER BY order` all fail. You must quote it: `` `order` `` in MySQL, `"order"` in PostgreSQL. An ORM that generates unquoted SQL breaks too (in JPA you have to declare a quoted column name or turn on global quoting). Calling the column `position` or `sort_order` from day one avoids the whole mess.
:::

**Q6. Courses that have learners with locked accounts, and who those learners are.**

```sql
SELECT c.id AS course_id, c.name AS course,
       COUNT(*) AS locked_students,
       GROUP_CONCAT(u.username ORDER BY u.username SEPARATOR ', ') AS usernames
FROM user_course uc
JOIN user   u ON u.id = uc.user_id AND u.status = 'INACTIVE'
JOIN course c ON c.id = uc.course_id
GROUP BY c.id, c.name;
```

The wording is vague and overlaps with Q8, so I read this one as the **per-course** version (one row per course, with the number of locked learners and their usernames), and Q8 as the detailed one row per pair. If the intent was "list the locked courses and the locked learners separately" (both tables have a `status`), those are two independent queries, which you can stitch together with `UNION ALL`:

```sql
SELECT 'COURSE' AS kind, id, name AS label FROM course WHERE status = 'INACTIVE'
UNION ALL
SELECT 'USER', id, username FROM user WHERE status = 'INACTIVE';
```

On a real team, ask whoever wrote the requirement and write down the interpretation you agreed on.

**Q7. Top 5 teachers currently teaching the most courses.**

```sql
SELECT t.id, t.name, COUNT(*) AS active_courses
FROM teacher t
JOIN course c ON c.teacher_id = t.id AND c.status = 'ACTIVE'
WHERE t.status = 'ACTIVE'
GROUP BY t.id, t.name
ORDER BY active_courses DESC, t.id
LIMIT 5;
```

I take "currently teaching" to mean courses with `status = 'ACTIVE'`; retired (`INACTIVE`) courses don't count. I also filter `t.status = 'ACTIVE'`, because a locked teacher is no longer "teaching" even if their courses haven't been switched off yet. These are business assumptions, so state them in the code review or a comment.

**Q8. Locked learners who are enrolled in courses: username and course name.**

```sql
SELECT u.username, c.name AS course, uc.status AS enrollment_status
FROM user u
JOIN user_course uc ON uc.user_id = u.id
JOIN course c       ON c.id = uc.course_id
WHERE u.status = 'INACTIVE'
ORDER BY u.username, c.name;
```

Two `status` columns with different meanings sit side by side here: `user.status` is the account state (ACTIVE/INACTIVE), `user_course.status` is learning progress (START/PROCESSING/DONE). Always qualify `status` with the table alias.

**Q9. Each learner's completion percentage in each course.**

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

The lesson total goes through `chapter → lesson` (a lesson belongs to a course via its chapter; `lesson` has no `course_id`). Computing the total and the done count in separate CTEs and joining afterwards avoids fan-out. Both numerator and denominator count only `ACTIVE` lessons: if the denominator drops hidden lessons but the numerator still counts them, the percentage can exceed 100%. `NULLIF(..., 0)` guards against dividing by zero for a course with no lessons; `100.0` forces decimal division. I ran all nine queries on MySQL 8.4 against sample data (a locked learner, an INACTIVE course, hidden chapters and lessons, an empty course) and checked the results by hand.

:::pitfall[The redundant course_id in user_course_lesson can disagree with lesson → chapter → course]{level=senior}
In the E-Learning schema, `user_course_lesson(user_id, course_id, lesson_id)` has a foreign key `(user_id, course_id) → user_course` and `lesson_id → lesson`, but **nothing** guarantees that `lesson_id` actually belongs to that `course_id` (a lesson belongs to a course through `lesson.chapter_id → chapter.course_id`). One application bug can record progress on a Java lesson against a SQL enrolment, and every report that trusts `ucl.course_id` will be quietly wrong. Options: join back through `lesson → chapter` and check `ch.course_id = ucl.course_id` when computing (as in Q9); validate in the service before writing; or add `course_id` to `lesson` with a UNIQUE `(id, course_id)` so a composite foreign key `(lesson_id, course_id) → lesson(id, course_id)` can enforce it.
:::

### Exercise 2 (my own): review the schema like a pull request

**Task (my own):** read the E-Learning schema from section 1 as if it were a design PR, list the problems and propose something better.

The schema is good enough for practising joins, but if it came in as a real design PR, I would comment:

1. **Three duplicated account tables.** `user`, `teacher` and `admin` all carry `username`, `password` and `status`. As a result, someone who both learns and teaches needs two accounts, `username` is only unique within each table, and login has to look in three places.
2. **`full_name` as a separate 1-1 table** is over-normalisation: every screen that shows a name pays an extra join, with no benefit (names aren't shared between users). Fold the name columns into the account table.
3. **Status stored as free-form `varchar(50)`**: nothing stops `'DONEE'` or `'active'` from getting in. Use `ENUM`, a `CHECK` (enforced by MySQL since 8.0.16) or a lookup table with a foreign key.
4. **`rating` has no domain constraint** (`CHECK (rating BETWEEN 1 AND 5)`), **`password`** should be `password_hash`, and there is **no `completed_at`** for the single most important event in a learning system.
5. **`order` is a keyword**, and there should be a `UNIQUE (chapter_id, position)` so two lessons can't share a slot.
6. **`course.name varchar(50)`** is too short for real course titles.

:::tradeoff[E-Learning accounts: separate user/teacher/admin tables or one account table with roles]{level=senior}
**Three separate tables** (as on the slide): each type gets its own columns without NULL-filled ones, and the foreign key `course.teacher_id → teacher` guarantees the instructor really is a teacher. The cost: duplicated login columns, one person can't both learn and teach with one account, usernames can collide across tables, and login has to check several places. **One `account` table plus a `role`** (or an `account_role` table if a person can hold several roles): login, authorisation and account locking live in one place, which maps neatly onto Spring Security. The cost: a foreign key can no longer check "teacher_id must have the TEACHER role", so you check it in the service, or add a per-role profile table such as `teacher_profile(account_id PK/FK, bio, ...)` for the foreign key to point at. Real systems usually go with the second option plus role-specific profile tables.
:::

What I would propose instead (trimmed; I ran it on MySQL 8.4, and both the `CHECK` constraints and the foreign keys reject bad data):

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

:::pitfall[MySQL ignores REFERENCES written inline in a column definition]{level=senior}
If you write `teacher_id BIGINT NOT NULL REFERENCES account(id)` (an inline foreign key, as the SQL standard allows), MySQL 8.x, including 8.4 LTS, **parses it and throws it away**: no error, no constraint, and inserting a non-existent `teacher_id = 999` succeeds. I hit exactly this while test-running the E-Learning schema. PostgreSQL enforces inline REFERENCES normally, so a script ported from Postgres can lose its foreign keys without anyone noticing. In MySQL always declare them at table level: `FOREIGN KEY (teacher_id) REFERENCES account(id)`, then verify with `SHOW CREATE TABLE` or `information_schema.REFERENTIAL_CONSTRAINTS`.
:::

## Interview questions

### Junior

:::interview[In the E-Learning schema, why does the course rating live on user_course rather than on course?]{level=junior}
A rating is **one learner's** opinion of **one course**, so it is an attribute of the N–M relationship between user and course and belongs on the join table (the enrolment). The `course` table can only hold an aggregate (average score, number of ratings) as denormalised data for fast reads, and that number has to be recomputed from `user_course` whenever a new rating arrives.
:::

:::interview[Why is naming a column order asking for trouble?]{level=junior}
`ORDER` is a reserved SQL keyword. Unquoted, it breaks `CREATE TABLE`, the column list of an `INSERT` and `ORDER BY order`, so you have to quote it (`` `order` `` in MySQL, `"order"` in PostgreSQL) everywhere, including in ORM-generated SQL. Name it `position` or `sort_order` and you never have to remember.
:::

### Mid

:::interview[How would you compute each learner's completion percentage in a course, and which traps do you avoid?]{level=mid}
Compute the course's lesson total (through `chapter → lesson`) and each enrolment's DONE count in two separate subqueries/CTEs, then LEFT JOIN both onto the enrolment table. The traps: joining everything and then counting causes fan-out; putting `status = 'DONE'` in `WHERE` after a LEFT JOIN drops learners who haven't started; integer division returns 0; dividing by zero for a course with no lessons (use `NULLIF`); filtering hidden lessons differently in numerator and denominator pushes the ratio past 100%.
:::

:::interview[Would you store statuses (ACTIVE/INACTIVE, START/PROCESSING/DONE) as varchar, ENUM, CHECK or a lookup table?]{level=mid}
Free-form `varchar` lets bad values in. MySQL `ENUM` is compact and rejects bad values, but adding a value means an `ALTER TABLE`, and it sorts by declaration order rather than alphabetically. `varchar` plus `CHECK (status IN (...))` is readable and portable (MySQL enforces it since 8.0.16). A lookup table with a foreign key suits lists that change often or need extra attributes (display name, ordering). On the Java side, map it with `@Enumerated(EnumType.STRING)`, never `ORDINAL`.
:::

:::interview[You count chapters and lessons per course in one query and COUNT(ch.id) comes out wrong. Why?]{level=mid}
Joining `course → chapter → lesson` produces one row per lesson, so each chapter repeats once per lesson, and `COUNT(ch.id)` actually counts lessons. Use `COUNT(DISTINCT ch.id)` for chapters and `COUNT(l.id)` for lessons, or count each level in its own subquery. That is the fan-out trap; for `SUM` there is no `DISTINCT` to rescue you, so aggregating before joining is the safe habit.
:::

### Senior

:::interview[The progress table user_course_lesson stores both course_id and lesson_id. What is the risk, and how do you handle it?]{level=senior}
`course_id` is redundant, since it can be derived via `lesson → chapter → course`, and nothing forces the two paths to agree. An application bug can record progress on a course-A lesson against a course-B enrolment, and every report that trusts `course_id` will be silently wrong. Fixes: validate in the service before writing, join back to cross-check when computing, or put `course_id` on `lesson` with a UNIQUE `(id, course_id)` so a composite foreign key `(lesson_id, course_id)` is enforced by the database itself. The reason to keep `course_id` here at all is the foreign key to the enrolment `(user_id, course_id)`, which guarantees progress is only recorded for enrolled learners.
:::

:::interview[Would you split user, teacher and admin into three tables as the slide's E-Learning schema does?]{level=senior}
Usually not. Three tables duplicate the login columns, one person can't both learn and teach with one account, usernames can collide across tables, and the login flow has to look in several places. I'd use one `account` table with a role (or an `account_role` table) so authentication and authorisation live in one place, plus role-specific profile tables like `teacher_profile` when teachers have their own data. The cost is that a foreign key pointing straight at `account` can't check "the instructor has the TEACHER role", so either point it at `teacher_profile` or check it in the service.
:::

:::interview[A "my courses" page shows progress for every course. Do you compute it with SQL on every request or store it?]{level=senior}
Computing it is always correct, but every page view recounts all progress, and the cost grows with lessons and learners. Storing it (`done_lessons` and `total_lessons` on the enrolment, updated in the same transaction when a lesson flips to DONE) gives O(1) reads, but you must handle a course adding or hiding lessons (the denominator changes for every learner) and run a periodic reconciliation job to fix drift. For a read-heavy platform I'd store it, and keep the computing query as the source of truth for reconciliation.
:::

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

---

*Notes based on the Fundamentals of Backend course (Ronin Engineer), rewritten in my own words.*
