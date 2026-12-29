---
title: "The data modeling process: access patterns, table types, foreign keys and table templates"
description: "The schema is textbook clean, yet the page with the 20 latest posts by authors in Singapore misses its target whatever index you add. We start over from the list of queries, get to where a column is worth copying, whether to keep foreign keys, and which columns every table should start with."
date: 2026-11-18
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [data-modeling, access-patterns, foreign-key, denormalization, audit-columns]
---

> **Data modeling** series: **1. The data modeling process** · [2. JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view) · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

:::summary
Before drawing tables, write down the queries with how often they run and how long they may take, because an index can only serve a whole query when the filter column and the sort column are in the same table. Normalize and keep foreign keys, and copy a column only where you have measured. On MySQL, remember that inserting a child row locks its parent row until the commit.
:::

::::sheet
### List access patterns before drawing tables
An **access pattern** is how the application reads and writes data: the filter columns, the sort columns and the calls per second. Write this list before drawing tables, then use it to check the schema.

```mermaid
flowchart TD
  A["Analyse: queries, frequency, p95"] --> B["Model: group fields into tables"]
  B --> C["Integrity: how far to normalize"]
  C --> D{"Index serves each hot query?"}
  D -->|"Yes"| E["Stay normalized"]
  D -->|"No"| F["Denormalize on purpose"]
```

### Four kinds of tables: entity, relation, support, config
An **entity** has its own identity and lifecycle, which shows as a `status` column. Once you know a table's kind, you know which columns it needs.

| Kind | Example | Traits |
| --- | --- | --- |
| Entity | `post`, `booking` | `status`, `version`, audit columns |
| Relation | `post_tag` | Composite primary key, N–M |
| Support | `post_revision` | 1–N, foreign key to parent |
| Config | `country`, `currency` | Natural key, cacheable |

### When to denormalize
Normalize by default. Copy a column only when a frequent query filters on one table and sorts on another, because an index covers a single table.

| `SG` author feed, 2M posts | Buffers | Time |
| --- | --- | --- |
| JOIN `post`–`author` | 125,000 | 63 ms |
| `post.author_country` + index | 23 | 0.074 ms |

### When to keep or drop a foreign key
Keep foreign keys by default within one database and service. In InnoDB, inserting a child row holds an `S` lock on the parent row, so every `UPDATE` of that parent has to wait.

- PostgreSQL only takes `FOR KEY SHARE`, so ordinary UPDATEs still run.
- Drop foreign keys across shards or services, or when using gh-ost.
- Without one, you need `SELECT ... FOR SHARE` or a job that finds orphan rows.
- In a 1–1 relation, the table created later holds the reference.

### Technical columns for entity tables
Each technical column does one job, and a table that doesn't need the job drops the column. Append-only ledgers don't need `updated_*` or `version`.

```sql
version    int NOT NULL DEFAULT 0,  -- optimistic lock
created_at timestamptz NOT NULL,    -- keyset, partition
created_by text NOT NULL,           -- who created it
updated_at timestamptz NOT NULL,    -- CDC sync
updated_by text NOT NULL
```

### Remember
- Write the query list with frequency and p95 before the ERD.
- `status` may only move between the states you defined.
- Increase a counter in one statement: `SET n = n + 1`.
- NoSQL design also has to start from access patterns.
### Interview points
- How do you start a schema design? → List the queries, their frequency and latency targets.
- Where does a 1–1 reference go? → In the table created later, such as `payment_txn.order_id` with `UNIQUE`.
- Do you drop foreign keys? → Keep them by default; drop them only across shards or services.
### Common mistakes
- Drawing the ERD before there is a list of queries.
- Reading a counter into Java, adding one and writing it back, which loses updates.
- Running `SELECT` on the parent without a lock before the `INSERT`, which leaves orphan rows.
::::

A blog with many authors, a proper 3NF schema, drawn in one afternoon. Then a request comes in: a page with the 20 latest posts by authors in Singapore, 300 requests a second, p95 under 50 ms. The query takes 63 ms. You try an index on `author`, then one on `post`, and nothing changes.

It filters by country, and that column is in `author`. It sorts by publication date, and that one is in `post`. An index lives on a single table, so no index can do both. Nobody saw this while drawing, because nobody had written the query down yet.

## List access patterns before designing tables

```mermaid
flowchart LR
  Q["Query list<br/>frequency, p95"] --> T["Group fields into tables"]
  T --> K["Keys, relations, FKs"]
  K --> N["Normalise, denormalise where measured"]
  N --> C["Table template"]
```

Take a sheet of paper and list what every screen reads and writes, how many times a second, and how slow it may be. These are called access patterns. When the schema is drawn, go down the list and ask which index serves each line. A line without an answer needs more thought, and at this point changing things is still cheap.

When grouping fields into tables, ask whether the thing has a life of its own. A post or an order has a status that moves from one step to the next, so it needs `status`, `version` and the columns that say who changed it. A join table like `post_tag` only needs a primary key made of its two columns. A post's edit history follows the post. Lists of countries or currencies hardly change, so use their existing codes as keys and let the application cache them.

## Denormalize: add an author_country column to post

On 100,000 authors and 2 million posts (PostgreSQL 16), the query with `VN` takes only 0.2 ms. The database walks back from the newest post and checks where each author is; 60% of authors are in Vietnam, so 32 posts are enough to find 20. With `SG`, only 0.1% of authors, it has to read about 41,000 posts. Whoever wrote the query tried it with `VN` and saw nothing wrong.

Add an `author_country` column to `post` with an index on `(author_country, created_at)`, and the pages it has to read drop from 125,000 to 23, and the time to 0.074 ms.

A copied column has to stay in step with its source. When an author moves abroad, some code must update their old posts, and a reconciliation job must look for rows that no longer match. I only copy a column after measuring that the query is slow, and when the source rarely changes.

## Foreign keys: inserting a child row locks the parent row

Some people advise dropping all foreign keys to make writes faster. I keep them by default, because they stop even the scripts someone runs by hand. Do index the column; PostgreSQL won't do it for you.

The cost that matters most is the lock on the parent row. When you insert a child, the database has to keep the parent from disappearing before the commit. PostgreSQL takes a very light lock that only blocks deleting the row or changing its key. InnoDB holds a read lock on the whole parent row, so every `UPDATE` to it has to wait, even one that touches an unrelated column. Exercise 1 is such a case.

Drop one only when the two tables live in different databases or services, or when lock contention has been measured and can't be avoided another way. After that, don't assume that a `SELECT` for the parent followed by an `INSERT` is enough; the parent can still be deleted between the two. You need a job that looks for orphan rows.

## Table template: version, created_at and other technical columns

For a table with a life of its own, begin with this frame and take things away:

```sql
CREATE TABLE app_user (
  -- business
  user_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email      text        NOT NULL UNIQUE,
  birth_date date,                                  -- don't store age: it changes every year
  status     text        NOT NULL DEFAULT 'ACTIVE'
             CHECK (status IN ('ACTIVE', 'LOCKED', 'CLOSED')),
  data       jsonb       NOT NULL DEFAULT '{}',     -- rarely queried extra attributes
  -- technical
  version    int         NOT NULL DEFAULT 0,        -- optimistic locking
  created_at timestamptz NOT NULL DEFAULT now(),    -- sorting, keyset paging, partitioning
  created_by text        NOT NULL,                  -- user, admin, service, job
  updated_at timestamptz NOT NULL DEFAULT now(),    -- incremental sync to other systems
  updated_by text        NOT NULL
);
-- Append-only tables (ledgers, event logs): drop updated_*, version; a trigger blocks UPDATE/DELETE
```

Spring Data can fill in the last four columns, but it needs `@EnableJpaAuditing`, the `AuditingEntityListener` on the entity, and an `AuditorAware` bean for the name. Miss one piece and the column isn't filled, without any error; here `NOT NULL` helps you notice early. A hand-written `UPDATE` goes around the mechanism too.

When two tables are linked 1-1, the one that comes into being later holds the foreign key: `payment_txn` points at `order`, with a `UNIQUE`. A new kind of payment then never touches the orders table.

## Exercises

### Exercise 1: A job updating merchant gets error 1205

MySQL 8.4. A big merchant receives 2,000 orders a minute; each one inserts an `order` row with a foreign key to `merchant`, in a transaction of about 300 ms. A job that updates `merchant.last_order_at` keeps getting error 1205 (waited too long for a lock), and now and then a deadlock. The AI suggests raising `innodb_lock_wait_timeout` to 120. What do you say?

::::deep[Solution to Exercise 1]
Each transaction that inserts an order holds a read lock on the `merchant` row until it commits. 2,000 orders a minute is about 33 a second, each holding it for 0.3 seconds, so at any moment some 10 transactions have it. The job needs a write lock and can't get in. A longer timeout only makes it hang longer.

Move `last_order_at` to a `merchant_stats` table, which no foreign key points to. Shorten the ordering transaction by moving outside calls out of it. Then measure again, and only if there is still contention think about dropping the foreign key, together with a job that finds orphan orders. On PostgreSQL this doesn't happen, because updating an ordinary column doesn't conflict with the lock the child rows hold.
::::

### Exercise 2: Counting comments with a trigger

The AI adds a trigger: for each new comment, `post.comment_count = comment_count + 1`, "perfectly consistent". A hot post gets 200 comments a second. Is there a problem?

::::deep[Solution to Exercise 2]
The number is right, but every comment on the hot post has to wait at that one `post` row. The trigger is also out of sight, so someone reading the Java code doesn't know it runs, and if comments are soft deleted it doesn't subtract.

For most posts I would write that increment in the transaction that adds the comment, where everyone can see it. For a hot post, send an event and add the counts up every few seconds, accepting a number that is a few seconds behind. Either way you need a job that compares it with `count(*)`.
::::

## Useful phrases for interviews

- "Before I draw a single table, I list the access patterns with their frequency and latency targets."
- "This query filters on one table and sorts on another, so no index can serve it end to end; that's where I'd denormalize one column."
- "I treat the status column as a state machine and guard each transition in the UPDATE's WHERE clause."
- "By default I keep foreign keys inside one service's database; I only drop them across shards or services, and then I add an orphan check."
- "On MySQL, a child insert takes a shared lock on the parent row, so a hot parent becomes a contention point."
- "The entity created later holds the reference, so new kinds of children never force a change to the original table."
- "Every entity table gets audit columns and a version column for optimistic locking; append-only tables don't need updated_at."
- "With NoSQL there's no ad hoc query to fall back on, so the access pattern list effectively is the schema."
