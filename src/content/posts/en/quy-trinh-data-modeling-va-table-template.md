---
title: "The data modeling process: access patterns, table types, foreign keys and table templates"
description: "Design a schema from its queries, not from boxes on a diagram: four kinds of tables, when to denormalize, whether to keep foreign keys (with parent-row locking measured on PostgreSQL 16 and MySQL 8.4), where the reference column goes, and a table template with technical columns."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [data-modeling, access-patterns, foreign-key, denormalization, audit-columns]
---

> **Data modeling** series: **1. The data modeling process** · [2. JSON columns, online DDL, data types and views](/en/posts/json-ddl-online-kieu-du-lieu-va-view) · [3. Case studies: translations, ordering, calendars and reports](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich)

The schema is the hardest thing to change in a backend system. Bad code is a ten-minute redeploy; a bad schema is a migration of hundreds of millions of rows while the system keeps serving traffic. This post walks through the first half of the process I use to arrive at a schema: start from the queries, classify the tables, decide how far to normalize, keep or drop foreign keys, place reference columns, and apply a shared table template. [Part 2](/en/posts/json-ddl-online-kieu-du-lieu-va-view) covers JSON columns, zero-downtime schema changes, data types and views; [part 3](/en/posts/data-modeling-case-study-da-ngon-ngu-sap-xep-lich) applies all of it to six concrete problems. Every number here was measured on PostgreSQL 16 and MySQL 8.4 (Docker on an Apple Silicon laptop), so read them as ratios, not benchmarks.

Read first: [normalization, 1NF to 5NF](/en/posts/database-phan-2) for the theory of normal forms and [indexes and EXPLAIN](/en/posts/database-phan-3) for composite indexes.

## 1. The process: start from access patterns, not from tables

The process has three phases, and the order matters:

1. **Analysis**: clear requirements, a **list of queries (access patterns)** with their frequency and latency targets, the current schema (if you are changing an existing system), and a preliminary field list.
2. **Modeling**: group fields into tables, assign each field to a table, refine, choose keys and relationships.
3. **Data integrity**: review, then decide how far to normalize and where to denormalize.

The classic mistake is jumping straight to step 2: open a diagram tool and drag out ten boxes. The result looks reasonable, but nobody knows whether it can answer the product's most important question quickly.

### Example: a multi-author blogging platform

Before drawing any table, write down the queries:

| # | Query | Frequency | Target |
| --- | --- | --- | --- |
| Q1 | Feed: 20 newest posts by authors from one country | 300 req/s | p95 < 50 ms |
| Q2 | Post detail with its comment count | 1,000 req/s | p95 < 20 ms |
| Q3 | Author dashboard: my posts, newest first | 20 req/s | p95 < 200 ms |
| W1 | Publish a post | 5 req/s | p95 < 300 ms |
| W2 | Add a comment | 50 req/s | p95 < 100 ms |

The preliminary field list then falls into groups on its own (author, post, comment), and the tables emerge from those groups. The query list also reveals two things early that an ER diagram never shows: Q1 filters on an attribute of the **author** but sorts on an attribute of the **post**, a sign that you will want to denormalize (section 3 has the numbers); and Q2 is read 20 times more often than W2 writes, so a comment count column pays for itself. The latency targets tell you when "good enough" has been reached.

:::pitfall[Drawing the ER diagram before listing the queries gives a schema that is only formally correct]{level=mid}
A clean 3NF ER diagram can still fail the product's most important query. A feed of "newest posts by authors in country X" filters on the author table but sorts on the post table, so no single index serves it. Before drawing tables, write down the main queries and writes, each with a frequency and a latency target (for example 300 req/s, p95 < 50 ms). That list becomes the acceptance criteria for the schema and the input for choosing indexes.
:::

## 2. Entities, ER diagrams and four kinds of tables

An **entity** has an **identity** (an id that never changes) and a **lifecycle** (usually expressed as a `status` column). A post is an entity: it gets drafted, published, hidden, deleted. A country in a lookup list has no meaningful lifecycle; it is configuration data.

Treat `status` as a **state machine**, not a free-form string:

```mermaid
stateDiagram-v2
  [*] --> DRAFT
  DRAFT --> PUBLISHED: publish
  PUBLISHED --> HIDDEN: moderator hides
  HIDDEN --> PUBLISHED: restore
  DRAFT --> DELETED: delete
  PUBLISHED --> DELETED: delete
  DELETED --> [*]
```

The database can enforce the set of valid values (`CHECK (status IN (...))` or an enum, see [enums in the database and the API](/en/posts/enum-trong-database-va-api)); which transitions are legal is usually checked in the domain layer, plus a guard in the statement itself, `UPDATE ... WHERE status = 'DRAFT'`, so two concurrent requests can't both make the same transition.

An ER diagram shows entities and their relationships. The slides use Chen notation (boxes, diamonds, ovals) with students N–M classes and classes N–1 teachers; in practice crow's foot notation (Mermaid `erDiagram`) is more compact and closer to actual tables.

Once the entities are clear, every table in a schema falls into one of four kinds:

| Kind | Role | Examples | Traits |
| --- | --- | --- | --- |
| Entity | Business object with a lifecycle | `author`, `post`, `booking` | Has `status`, `version`, audit columns |
| Relation | Implements an N–M relationship | `post_tag (post_id, tag_id)` | Composite primary key, usually no surrogate id |
| Support | Secondary data of one entity, split out because it is 1–N or large | `post_revision`, `author_address` | Foreign key to the parent entity |
| Config | Rarely changing lookup data | `country`, `currency`, `system_config` | Read-heavy, cacheable, often a natural key |

The classification helps when you set conventions: entity tables get the full template (section 5), relation tables only need `created_at`, config tables suit natural keys (`country_code char(2)`) and application-level caching.

## 3. Normalize or denormalize: a decision framework

The theory of normal forms is in the [normalization post](/en/posts/database-phan-2). Here we only need its two sides:

- **Normalization** splits big tables into smaller related ones: less duplication, better integrity. In exchange the schema gets more complex, you need JOINs, and some queries **cannot be fully served by any index**.
- **Denormalization** merges tables or adds redundant data: faster reads, and you can index combinations of columns that used to live in two tables. In exchange it costs space and you must keep the copies consistent yourself.

"No index can fully serve it" is the part people overlook. Take Q1 from section 1 with 100,000 authors and 2 million posts, where the country `SG` covers only 0.1% of authors:

```sql
-- Normalized: filter on author, sort on post
SELECT p.post_id, p.title
FROM post p JOIN author a USING (author_id)
WHERE a.country = 'SG'
ORDER BY p.created_at DESC LIMIT 20;
```

PostgreSQL walks the `post (created_at)` index backwards and checks each author. For `VN` (60% of authors) it needs only 32 posts to find 20 matches: **0.2 ms**. For `SG` it has to read about 41,000 posts and 125,000 buffers to collect 20 rows: **63 ms**. Same SQL, and the latency depends on the parameter value.

Add a redundant `author_country` column to `post` and an index on `(author_country, created_at)`:

```sql
SELECT post_id, title FROM post
WHERE author_country = 'SG'
ORDER BY created_at DESC LIMIT 20;
-- Index Scan Backward using post_country_created_idx
-- Buffers: 23, Execution Time: 0.074 ms
```

From 125,000 buffers down to 23. The price: when an author changes country, every one of their posts must be updated.

:::tradeoff[Stay normalized or add a redundant column for one hot query]{level=senior}
- **Stay normalized** when the query isn't hot, when the filter and the sort live in the same table, or when the source data changes often.
- **Add a redundant column** when a hot query filters on table A but sorts on table B: only when both columns live in the same table can one composite index serve the whole query. Measured on PostgreSQL 16 with 2 million posts, the feed for a rare country went from 63 ms (125,000 buffers) to 0.07 ms (23 buffers).
- Denormalization is safe when the source data rarely changes (an author's country), there is exactly one synchronization mechanism (same transaction, trigger or event), and a periodic reconciliation job checks the copies.
- The slides get the conclusion right: it is not "normalization or denormalization" but normalization as the baseline plus deliberate denormalization in a few measured places.
:::

### Keeping a counter column consistent

Q2 needs the comment count. There are three ways to maintain `comment_count` on the post table:

| Approach | Consistency | Cost |
| --- | --- | --- |
| Same transaction: `SET comment_count = comment_count + 1` | Strong | Every write path must remember it; hot rows see lock contention |
| Database trigger | Strong | Hidden logic, harder to debug (exercise 2) |
| Asynchronous event (outbox, Kafka) | Eventual | Lag; needs idempotency and reconciliation |

:::pitfall[Reading the count into Java, adding one and saving it back loses updates]{level=mid}
Code like `post.setCommentCount(post.getCommentCount() + 1); repository.save(post)` is a read-modify-write: two concurrent requests both read 10 and both write 11, so one increment is lost. Do the increment atomically in SQL (`SET comment_count = comment_count + 1`) so the database locks the row, or use `@Version` so one request fails and retries.
:::

## 4. Foreign keys: keep them or drop them

The slides present the author's personal opinion: **drop foreign key constraints and enforce them in the application**, because the database must check the parent on every child write, the schema gets more complex, the application has to inspect exceptions to find out what went wrong, and backup/restore must follow table order. The slides also make a correct point: **a foreign key (the constraint) is not the reference column**; drop the constraint and the `customer_id` column is still there and still needs an index.

That opinion is common at companies running sharded MySQL, but it shouldn't be a default. The existence check is one lookup in the parent's primary key index, which is usually already in memory; Spring already translates the error into a `DataIntegrityViolationException` that carries the constraint name; `pg_dump` and `mysqldump` already handle table order. The real cost lies in **locks on the parent row**.

### Parent-row locks: PostgreSQL and InnoDB differ

Experiment: session A opens a transaction, inserts an order for customer 1 and doesn't commit. Session B tries several operations on customer 1 with a 1-second lock timeout.

| Session B | PostgreSQL 16 | MySQL 8.4 (InnoDB) |
| --- | --- | --- |
| `UPDATE customer SET name = ...` (key unchanged) | Runs immediately (0.7 ms) | **Blocked**, error 1205 after 1 second |
| `DELETE FROM customer WHERE id = 1` | Blocked | Blocked |
| `UPDATE customer SET id = 10` | Blocked | Blocked |

PostgreSQL locks the parent row in `FOR KEY SHARE` mode, which only conflicts with changing or deleting the key. InnoDB places an `S,REC_NOT_GAP` lock on the parent record (clearly visible in `performance_schema.data_locks`), which conflicts with **every** `UPDATE` of that row.

:::pitfall[In InnoDB, inserting a child row blocks even unrelated UPDATEs of the parent row]{level=senior}
When you insert or update a child row with a foreign key, InnoDB places a shared lock (`S,REC_NOT_GAP`) on the parent record until the transaction ends, so every `UPDATE` of the parent row, even of an unrelated column like `last_login_at`, has to wait (on MySQL 8.4 it fails with error 1205 after `innodb_lock_wait_timeout`). With a hot parent row, say a merchant receiving thousands of orders per minute, this is a source of lock waits and deadlocks. PostgreSQL only takes `FOR KEY SHARE`, which doesn't block updates of ordinary columns.
:::

### Application-level checks have a race condition

Dropping the FK and "checking in the app" usually means a `SELECT` to see whether the customer exists, then an `INSERT`. Experiment on PostgreSQL with an orders table without an FK: session A runs `BEGIN`, sees customer 2, sleeps 2 seconds; meanwhile session B deletes customer 2 and commits; session A inserts an order for customer 2 and commits successfully. The result is an orphaned order. Repeat it with the FK in place: session B can still delete (A hasn't inserted yet), but A's insert is rejected with `violates foreign key constraint`. To check correctly in the application you have to lock the parent row (`SELECT ... FOR SHARE`), which means rewriting exactly what the FK already does.

:::tradeoff[Keep the foreign key constraint or check in the application]{level=senior}
- **Keep the FK** when the tables live in the same database and are owned by the same service: the database guarantees there are no orphans even with bugs, manual scripts or race conditions. Index the foreign key column (PostgreSQL doesn't do it for you).
- **Drop the FK** when parent and child live on different shards, databases or services (an FK is impossible there), when a very large table needs an online migration tool such as gh-ost (which doesn't support tables with FKs), or when InnoDB's parent-row locks cause measurable contention.
- If you drop it, compensate: check with a lock (`SELECT ... FOR SHARE`), or accept orphans and clean them up with a periodic job that also alerts when the orphan count isn't zero.
- Be careful with `ON DELETE CASCADE`: one delete can drag millions of rows into a single transaction. For large data, prefer soft delete or batched deletes as in [deleting old data safely](/en/posts/xoa-du-lieu-cu-an-toan).
:::

### Which table holds the reference column

The problem from the slides: the **order** use case creates an order and then a payment transaction; the **donation** use case creates only a transaction, with no order. Order and transaction are 1–1. Where does the reference column go?

Answer: put `order_id` in the transaction table. The general rule: **the entity created later references the entity created earlier**.

```sql
CREATE TABLE orders (
  order_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    bigint NOT NULL,
  total      bigint NOT NULL,
  status     text   NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payment_txn (
  txn_id      bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  purpose     text   NOT NULL CHECK (purpose IN ('ORDER', 'DONATION')),
  order_id    bigint REFERENCES orders,          -- NULL for donations
  campaign_id bigint,                             -- donations only
  amount      bigint NOT NULL CHECK (amount > 0),
  created_at  timestamptz NOT NULL DEFAULT now(),
  CHECK ((purpose = 'ORDER') = (order_id IS NOT NULL)),
  UNIQUE (order_id)                               -- keeps the relationship 1–1
);
```

Why:

- When the order is created, the transaction doesn't exist yet; putting `txn_id` on `orders` forces you to insert with an empty column and update it later.
- New kinds of transactions (wallet top-ups, refunds) don't touch the `orders` table: the older table stays stable and the newer one grows. That is what the slides mean by "better scalability".
- `UNIQUE (order_id)` keeps it 1–1; drop it and the relationship becomes 1–N (several payments per order) without changing any column.

## 5. A table template: business columns and technical columns

The slides suggest that every entity table has two groups of columns:

- **Business**: the id, its own columns (grouped by meaning), `status`, and a `data` JSON column for secondary attributes.
- **Technical**: `version`, `created_at`, `created_by`, `updated_at`, `updated_by`.

A PostgreSQL version of the template:

```sql
CREATE TABLE app_user (
  user_id    bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  -- business
  name       varchar(100) NOT NULL,
  birth_date date,
  status     text NOT NULL DEFAULT 'ACTIVE'
             CHECK (status IN ('ACTIVE', 'LOCKED', 'CLOSED')),
  data       jsonb NOT NULL DEFAULT '{}',
  -- technical
  version    int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text NOT NULL
);
```

Each technical column has a specific job:

| Column | What it is for |
| --- | --- |
| `version` | Optimistic locking: `WHERE id = ? AND version = ?`, zero rows means someone else changed it first |
| `created_at` | Sorting, keyset pagination, time-based partitioning |
| `created_by`, `updated_by` | Who (user, admin, service, job) created or changed the row |
| `updated_at` | Incremental sync to other systems (CDC, search index) |

The slides' example stores `age SMALLINT`; `birth_date` is better because age changes every year. MySQL has `ON UPDATE CURRENT_TIMESTAMP(3)` to maintain `updated_at` automatically; PostgreSQL doesn't, so you need a `BEFORE UPDATE` trigger (exercise 1 has the code) or let the ORM do it.

On the Spring Boot 3 side, JPA and Spring Data take care of most technical columns:

```java
@MappedSuperclass
@EntityListeners(AuditingEntityListener.class)
public abstract class AuditableEntity {

    @Version
    private int version;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private Instant createdAt;

    @CreatedBy
    @Column(nullable = false, updatable = false)
    private String createdBy;

    @LastModifiedDate
    @Column(nullable = false)
    private Instant updatedAt;

    @LastModifiedBy
    @Column(nullable = false)
    private String updatedBy;
}

@Configuration
@EnableJpaAuditing
class AuditConfig {
    @Bean
    AuditorAware<String> auditorAware() {
        // the logged-in user, or the service/job name for background work
        return () -> Optional.ofNullable(SecurityContextHolder.getContext().getAuthentication())
                .map(Authentication::getName)
                .or(() -> Optional.of("system"));
    }
}
```

:::til[Spring Data auditing needs both @EnableJpaAuditing and an AuditorAware]{level=mid}
`@CreatedDate` and `@LastModifiedDate` are only filled in when the entity has `@EntityListeners(AuditingEntityListener.class)` and the application enables `@EnableJpaAuditing`; `@CreatedBy` and `@LastModifiedBy` also need an `AuditorAware<T>` bean. Miss any piece and the columns silently stay `null` until a `NOT NULL` constraint in the database catches it. Auditing only runs through the `EntityManager`: a hand-written `UPDATE` via `@Modifying @Query` or plain JDBC won't touch `updated_at`, so a database trigger is a good safety net.
:::

Don't apply the template mechanically to every table. Append-only tables (ledgers, event logs) need neither `updated_at` nor `version`; relation tables only need `created_at`. The `data` JSON column has limits of its own, covered in [part 2](/en/posts/json-ddl-online-kieu-du-lieu-va-view). Soft delete (`deleted_at`) is a separate decision with costs for unique indexes and every query, see [soft delete](/en/posts/database-phan-3).

## 6. Beyond relational: NoSQL modeling also starts from access patterns

This section isn't in the slides; I added it for contrast. With a relational database you can normalize first and add indexes and denormalization later, because SQL can answer arbitrary queries. With key-value or document stores (DynamoDB, Cassandra, MongoDB), **a query you didn't design for is often practically unanswerable**:

- Cassandra and DynamoDB: each main query usually gets its own table (or index) with a partition key and sort key chosen for it, and data is duplicated across those tables. DynamoDB's "single-table design" puts several entity types into one table, told apart by key prefixes (`AUTHOR#42`, `POST#2026-11-18#981`), so one read fetches a whole cluster of related items.
- MongoDB: embed data that is always read together and is bounded in size (a user's addresses); reference data that grows without bound (the comments on a viral post).

So the access pattern table from section 1 is not a formality: for NoSQL it *is* the schema.

## Exercises

### Exercise 1: Apply the table template to the flight booking schema

**Task (paraphrased):** the slides' homework is to design a flight booking schema using the table template. The full schema already exists in [the flight booking database design](/en/posts/thiet-ke-database-dat-ve-may-bay) and [bookings and the ledger](/en/posts/dat-ve-may-bay-booking-ledger-lich-su), so this exercise does the missing part: apply the template to three tables, `flight`, `booking` and `entry`, and justify which technical columns fit and which don't.

**Solution** (run on PostgreSQL 16):

```sql
CREATE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE FUNCTION forbid_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only, % is not allowed', TG_TABLE_NAME, TG_OP;
END $$;

-- booking: aggregate root, data jsonb for sales-channel extras
CREATE TABLE booking (
  booking_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  booking_code char(6)     NOT NULL UNIQUE,
  user_id      bigint      NOT NULL,
  status       text        NOT NULL DEFAULT 'PENDING_PAYMENT',
  total_amount bigint      NOT NULL CHECK (total_amount >= 0),
  currency     char(3)     NOT NULL DEFAULT 'VND',
  data         jsonb       NOT NULL DEFAULT '{}',
  version      int         NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  created_by   text        NOT NULL,
  updated_at   timestamptz NOT NULL DEFAULT now(),
  updated_by   text        NOT NULL
);
CREATE TRIGGER booking_touch BEFORE UPDATE ON booking
  FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

-- entry: ledger postings, append-only
CREATE TABLE entry (
  entry_id   bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  txn_id     bigint      NOT NULL,
  account_id bigint      NOT NULL,
  amount     bigint      NOT NULL CHECK (amount <> 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by text        NOT NULL
);
CREATE TRIGGER entry_append_only BEFORE UPDATE OR DELETE ON entry
  FOR EACH ROW EXECUTE FUNCTION forbid_change();
```

Verification: create a booking with `version = 0`; the payment service runs `UPDATE ... SET status = 'PAID', version = version + 1 ... WHERE booking_id = 1 AND version = 0` and gets 1 row; a stale request with the same `version = 0` condition gets **0 rows** (the lost update is detected); `updated_at` is now later than `created_at` thanks to the trigger. `UPDATE entry` is rejected with `entry is append-only, UPDATE is not allowed`.

The reasoning, table by table:

- `flight` (same DDL as the original plus `version`, `created_*`, `updated_*` and the `touch_updated_at` trigger, not repeated here): the full set of technical columns, because departure times are changed by operations staff and by the schedule sync job, and `updated_by` answers "who moved flight VN213". No `data` column: flight attributes are stable and all of them get filtered on.
- `booking`: the full set, and `data jsonb` makes sense for sales-channel details (agent code, UTM tags, device) that are sparse and never filtered on. `version` is mandatory because several parties modify a booking (the customer, the payment service, the expiry job). `created_by` looks redundant with `user_id` but isn't: a call-center agent may create a booking on the customer's behalf.
- `entry`: only `created_at` and `created_by`. A ledger is never edited; mistakes are fixed by a reversing entry. `updated_*` and `version` would imply that edits are allowed; the trigger blocking `UPDATE` and `DELETE` turns the convention into a constraint. In production also `REVOKE UPDATE, DELETE` from the application's role.

### Exercise 2: A comment counter maintained by a trigger

**Task:** keep `article.comment_count` equal to the real number of comments, even with concurrent writers and someone inserting rows by hand in SQL.

**Solution** (run on PostgreSQL 16):

```sql
CREATE TABLE article (
  article_id    bigint PRIMARY KEY,
  title         text NOT NULL,
  comment_count int  NOT NULL DEFAULT 0 CHECK (comment_count >= 0)
);
CREATE TABLE comment (
  comment_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  article_id bigint NOT NULL REFERENCES article,
  body       text   NOT NULL
);
CREATE INDEX ON comment (article_id);

CREATE FUNCTION sync_comment_count() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE article SET comment_count = comment_count + 1 WHERE article_id = NEW.article_id;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE article SET comment_count = comment_count - 1 WHERE article_id = OLD.article_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER comment_count_sync AFTER INSERT OR DELETE ON comment
  FOR EACH ROW EXECUTE FUNCTION sync_comment_count();
```

Result: 5 inserts and 1 delete give `comment_count = 4`, matching `count(*)`. Then 8 parallel sessions with 25 inserts each: 204 matches 204, because `UPDATE ... + 1` locks the article row and serializes the increments.

On the first run the function had no `SET search_path` while the tables lived in a separate schema, and every insert from another session failed with `relation "article" does not exist`: unqualified names are resolved through the **calling session's** `search_path`. Always pin `search_path` in trigger functions. Also, every comment on one article locks the same `article` row; a viral post needs slotted counters or an event-driven batch increment, plus a reconciliation job comparing `count(*)` with the counter.

## Interview questions

### Junior

:::interview[How does an entity differ from a config table?]{level=junior}
An entity has an identity and a lifecycle, usually a `status` that changes over time (orders, posts). A config table is a rarely changing lookup list with no meaningful lifecycle (countries, currencies); it suits natural keys and application-level caching.
:::

:::interview[How does a foreign key differ from a reference column?]{level=junior}
The reference column (`customer_id`) is data: it stores the parent row's id. The foreign key is a database constraint on that column guaranteeing that the value always points to an existing parent row. Drop the constraint and the column is still there and still needs an index if queries follow it.
:::

:::interview[What primary key does a relation table for an N–M relationship usually have?]{level=junior}
A composite key made of the two foreign keys, for example `post_tag (post_id, tag_id)`, which prevents duplicate pairs and serves lookups by the first column. Add an index on `(tag_id, post_id)` if you also query in the other direction. It usually only needs `created_at`, not the full table template.
:::

### Mid

:::interview[How do you start designing the schema for a new feature?]{level=mid}
List the main queries and writes first, each with a frequency and a latency target. Group the field list into entities, classify the tables (entity, relation, support, config), normalize as the baseline, then check every hot query against the indexes you can build; where none fits, consider deliberate denormalization.
:::

:::interview[In a 1–1 relationship between an order and its payment transaction, which table holds the reference column?]{level=mid}
The one created later: `payment_txn.order_id`, with `UNIQUE` to keep it 1–1. The transaction doesn't exist when the order is created, so there is no insert-then-update, and new kinds of transactions (donations without an order) don't require changes to the `orders` table.
:::

:::interview[Why is read-modify-write of a counter column in Java wrong?]{level=mid}
Two requests read the same value, both add one and both write it back, so one increment is lost (a lost update). Fix it with an atomic `SET count = count + 1` in SQL, or with optimistic locking via `@Version` so one side fails and retries.
:::

:::interview[When do you add a redundant column to a normalized table?]{level=mid}
When a hot query filters on one table but sorts on another, so no composite index can serve it. For a feed of posts by the author's country, adding `author_country` to `post` with an index on `(author_country, created_at)` took it from 125,000 buffers to 23. Conditions: the source rarely changes, there is one synchronization mechanism, and a reconciliation job.
:::

### Senior

:::interview[Would you drop foreign key constraints?]{level=senior}
By default I keep them when the tables share one database and one owning service: the check is a single index lookup, and in return there are never orphans. I drop them when parent and child live on different shards or services, when we need a migration tool like gh-ost, or when InnoDB's shared lock on parent rows causes measurable contention. If dropped, I add locked checks or an orphan-detection job; a plain `SELECT` then `INSERT` has a race condition.
:::

:::interview[What does inserting a child row with a foreign key do to the parent row?]{level=senior}
InnoDB holds a shared lock on the parent record until the transaction ends, so every `UPDATE` of the parent row, even of unrelated columns, has to wait. PostgreSQL only takes `FOR KEY SHARE`, which blocks deletes and key changes but not updates of ordinary columns. On MySQL, a hot parent row turns this into lock waits and deadlocks.
:::

:::interview[Should a ledger table get the full table template?]{level=senior}
No. A ledger is append-only: mistakes are corrected with reversing entries, never edits. It only needs `created_at` and `created_by`; `updated_*` and `version` imply that edits are allowed. Turn the convention into a constraint with a trigger that rejects `UPDATE` and `DELETE`, and revoke those privileges from the application role.
:::

## Useful phrases for interviews

- "Before I draw a single table, I list the access patterns with their frequency and latency targets."
- "This query filters on one table and sorts on another, so no index can serve it end to end; that's where I'd denormalize one column."
- "I treat the status column as a state machine and guard each transition in the UPDATE's WHERE clause."
- "By default I keep foreign keys inside one service's database; I only drop them across shards or services, and then I add an orphan check."
- "On MySQL, a child insert takes a shared lock on the parent row, so a hot parent becomes a contention point."
- "The entity created later holds the reference, so new kinds of children never force a change to the original table."
- "Every entity table gets audit columns and a version column for optimistic locking; append-only tables don't need updated_at."
- "With NoSQL there's no ad hoc query to fall back on, so the access pattern list effectively is the schema."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
