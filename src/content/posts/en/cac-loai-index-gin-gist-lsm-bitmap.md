---
title: "Index types beyond the B-tree: hash, GIN, GiST, bitmap and LSM trees"
description: "When a B-tree isn't enough: hash and the adaptive hash index, GIN for arrays, jsonb and full-text, GiST for time ranges, coordinates and exclusion constraints against double booking, bitmap indexes vs bitmap scans, and LSM trees for write-heavy systems. Measured on PostgreSQL 16 and MySQL 8.4."
date: 2026-11-18
area: database
level: senior
kind: concept
series: backend-advanced
tags: [gin-index, gist-index, lsm-tree, bitmap-index, full-text-search, exclusion-constraint]
---

> **Indexes in depth** series: [1. Inside an index](/en/posts/index-ben-trong-b-tree-clustered-heap) · **2. Index types beyond the B-tree**

A B-tree is great at three kinds of questions: "equal to this value", "within this range" and "sorted by this column". Backends keep running into questions with a different shape: posts that **contain** the tag `kafka`, JSON documents that **have** `featured = true`, titles that **match** some keywords, two room bookings that **overlap**, the homestay **nearest** to a point, or a system taking hundreds of thousands of writes per second. The course slides classify indexes by data structure (B+tree, hash, inverted, LSM tree, R-tree, bitmap). This post goes through each one: how it is built, which queries it serves, what it costs on writes, and where people get burned.

The numbers come from PostgreSQL 16 and MySQL 8.4 running in Docker on a laptop; remember the ratios between options rather than the absolute values. Read [Inside an index](/en/posts/index-ben-trong-b-tree-clustered-heap) and the [PostgreSQL index lab](/en/posts/explain-analyze-postgres-thuc-hanh) first; the lab already measured hash and BRIN indexes.

## 1. Hash indexes: the missing pieces

The lab showed that on PostgreSQL a hash index only edges out a B-tree for `=`, and can't serve ranges, sorting, `UNIQUE` or multiple columns. The root cause: a hash function deliberately **destroys ordering**. Two neighbouring keys land in arbitrary buckets, so there is no way to "step to the next key". Two different keys can also share a bucket (a collision), so the index only returns candidates and the database has to compare the real values again.

On the MySQL side, the MEMORY engine uses hash indexes by default (and loses its data on restart). InnoDB has the **adaptive hash index (AHI)**: you never create it; InnoDB builds an in-memory hash table for B-tree pages that keep getting equality lookups. The slide's claim that "an InnoDB clustered index cannot be a hash" is right about the on-disk structure, but AHI is still a hash layer sitting on top of it.

:::pitfall[InnoDB's adaptive hash index can become a bottleneck]{level=senior}
The adaptive hash index (AHI) is an in-memory hash table that InnoDB builds by itself for B-tree pages that see repeated equality lookups. It speeds up repeated point lookups, but every change to those pages must also update the AHI, which is guarded by latches partitioned by `innodb_adaptive_hash_index_parts`. Under heavy concurrent writes, big `JOIN`s or `LIKE` scans touching many pages, waiting on AHI latches can become the bottleneck, and dropping a large table has to purge its AHI entries. Since MySQL 8.4 `innodb_adaptive_hash_index` defaults to `OFF` (confirmed in the lab on 8.4.11); on 5.7 and 8.0 it defaults to `ON`. Only turn it on when you can measure a benefit under real load.
:::

## 2. GIN: an inverted index for "contains an element"

### 2.1. How it is built

A B-tree on a `tags text[]` column treats **the whole array** as one value, so it can only answer "the array equals exactly this array". GIN (Generalized Inverted Index) flips the relationship: it splits every value into elements and, for each element, stores the list of rows that contain it, the **posting list**. That is also the heart of [Elasticsearch](/en/posts/elasticsearch-indexing-co-ban).

```mermaid
flowchart LR
  R1["id 1: {kafka, java}"] --> K2["kafka → [1, 3]"]
  R1 --> K1["java → [1]"]
  R2["id 2: {redis}"] --> K3["redis → [2, 3]"]
  R3["id 3: {kafka, redis}"] --> K2
  R3 --> K3
```

Internally, GIN is a B-tree **over the elements**, and each leaf points to a compressed posting list (a very long one becomes a posting tree). `tags @> ARRAY['kafka','redis']` looks up two elements and intersects the two lists. GIN returns a set of rows in no particular order, which is why it almost always comes with a **Bitmap Heap Scan**.

### 2.2. Tag arrays

Each post has 1–4 tags out of 50, with a skewed distribution (`tag0` appears in 92,065 posts, `tag49` in 7,386). The GIN index on `tags` is only 1.6 MB for a 64 MB table.

| Query | No index | With GIN |
| --- | --- | --- |
| `tags @> ARRAY['tag49']` | Parallel Seq Scan 20.8 ms | 3.6 ms |
| `tags @> ARRAY['tag49','tag48']` (156 rows) | Seq Scan | 0.43 ms |
| `tags && ARRAY['tag49','tag48']` (either one) | Seq Scan | 5.0 ms |
| `'tag49' = ANY(tags)` | Seq Scan 18 ms | **still Seq Scan, 18 ms** |

:::pitfall[`'x' = ANY(tags)` cannot use a GIN index on an array]{level=mid}
GIN only serves the **operators** in its operator class; for arrays those are `@>`, `<@`, `&&` and `=`. The expression `'tag49' = ANY(tags)` returns the same rows as `tags @> ARRAY['tag49']`, but the planner won't rewrite it: on a 300,000-row table with a GIN index, `= ANY` still does an 18 ms Seq Scan while `@>` takes 3.6 ms. With JPA/Hibernate or jOOQ, check the generated SQL; if the ORM can't produce the operator, use a native query with `tags @> CAST(:tags AS text[])`.
:::

### 2.3. jsonb: two operator classes

For `attrs jsonb` shaped like `{"lang": "vi", "author_id": 42, "featured": false}`:

| Operator class | What gets indexed | Operators | Size |
| --- | --- | --- | --- |
| `jsonb_ops` (default) | Every key and every value separately | `@>`, `?`, `?|`, `?&`, `@?`, `@@` | 3.7 MB |
| `jsonb_path_ops` | A hash of the whole path to each value | `@>`, `@?`, `@@` | 2.7 MB |

`attrs @> '{"author_id": 42}'` runs in 0.07 ms. `attrs ? 'promo'` (does the key exist) can only use `jsonb_ops`. And `attrs->>'author_id' = '42'` uses **no** GIN index at all (33 ms Seq Scan), because `->>` plus text `=` is not in the operator class. The fix is a B-tree expression index on exactly that expression: `CREATE INDEX ON post (((attrs->>'author_id')::int))`, after which `WHERE (attrs->>'author_id')::int = 42` takes 0.08 ms.

:::tradeoff[GIN on the whole jsonb column vs an expression index on one key]{level=senior}
- **GIN `jsonb_path_ops` on the whole column**: one index serves `@>` for every key, including keys added later. The price: containment only (no ranges, no sorting), slower writes, and fairly rough selectivity estimates for `@>`.
- **Expression B-tree on one key**: small, cheap to write, supports `=`, ranges and `ORDER BY`, with good estimates. The price: one index per key, and queries must use **exactly the indexed expression**, cast included.
- In practice: keys with hot queries, ranges or sorting become real columns (generated columns) or expression indexes; GIN is for the flexible attributes users filter on in arbitrary combinations.
:::

### 2.4. Full-text search

`title ILIKE '%kafka%production%'` scans the whole table: 180 ms. PostgreSQL full-text search turns text into **lexemes** (`tsvector`) and the search string into a `tsquery`, and indexes the `tsvector` with GIN:

```sql
ALTER TABLE post ADD COLUMN tsv tsvector
  GENERATED ALWAYS AS (to_tsvector('simple', title)) STORED;
CREATE INDEX post_tsv_gin ON post USING gin (tsv);

SELECT id, title, ts_rank(tsv, q) AS rank
FROM post, websearch_to_tsquery('simple', 'kafka production') q
WHERE tsv @@ q
ORDER BY rank DESC LIMIT 10;
```

5,981 posts match; the whole query (ranking each row, then sorting) takes 22 ms, of which the Bitmap Index Scan is 1.9 ms. `websearch_to_tsquery` understands Google-style syntax (`"phrase"`, `-exclude`, `or`) and is safer than `to_tsquery` for whatever users type.

For Vietnamese: PostgreSQL ships no Vietnamese configuration, so use `'simple'` (no stemming) together with `unaccent` for accent-insensitive search (`'Tối ưu Kafka'` becomes `'toi' 'uu' 'kafka'`). `unaccent()` isn't `IMMUTABLE`, so putting it straight into a generated column fails with `generation expression is not immutable`; wrap it in an `IMMUTABLE` function that calls `unaccent` with an explicit dictionary. If you need word segmentation, synonyms or suggestions, move search to Elasticsearch/OpenSearch.

:::pitfall[One unique token per row bloats a full-text GIN index]{level=senior}
GIN stores each distinct lexeme once. If the indexed text contains something nearly unique per row (an order code, a sequence number, a UUID, a URL), every row adds a new key with a one-element posting list. In the lab, titles with a `#<id>` suffix produced a **19 MB** GIN index on the `tsvector` of 300,000 rows; without the suffix the same data needed **2.5 MB**, and index build time dropped from 0.8 s to 0.28 s. Only put text people actually search for into the `tsvector`; keep identifiers in their own column with a B-tree.
:::

**MySQL** has `FULLTEXT` indexes on InnoDB (`MATCH ... AGAINST`). In the lab on 100,000 Vietnamese titles, `+kafka +production` returns 2,078 rows, exactly what `LIKE` returns; `+toi` without accents still matches "tối" thanks to the `utf8mb4_0900_ai_ci` collation; but `+ưu` returns **0 rows**, because the default parser drops tokens shorter than `innodb_ft_min_token_size = 3` characters, and many Vietnamese syllables are two characters long. The `ngram` parser (2-character chunks, designed for Chinese, Japanese and Korean) does find "ưu", at the cost of a bigger index and more false matches. The first load in the lab also hit another trap: the `mysql` client defaulted to `latin1`, UTF-8 strings were double-encoded, and `MATCH` returned 0 rows for every accented word; always set `--default-character-set=utf8mb4` or `SET NAMES utf8mb4`.

### 2.5. The write cost: the pending list

A row with 4 tags and 3 JSON keys means GIN has to insert into 7 posting lists in 7 places. To soften that, GIN has `fastupdate` on by default: new rows go into an unsorted **pending list**, which is merged into the main structure only when it grows past `gin_pending_list_limit` (4 MB by default), when autovacuum runs, or when you call `gin_clean_pending_list()`. Inserting 300,000 rows into a table with two GIN indexes (`tags`, `attrs`): no index 0.29 s; `fastupdate = on` 1.07 s; `fastupdate = off` 4.5 s.

:::tradeoff[GIN fastupdate on or off]{level=senior}
- **On** (default): much faster writes (lab: 1.07 s vs 4.5 s for 300,000 rows with two GIN indexes), but every query also scans the pending list, and **whichever `INSERT` pushes the list past the limit pays for merging all of it**, which shows up as big p99 spikes even when the average looks fine.
- **Off**: every write pays the full cost; latency is steady but higher, and reads never scan a pending list.
- Batch-loaded or moderately written tables: leave it on and let autovacuum clean up regularly. OLTP tables sensitive to p99: lower `gin_pending_list_limit` for that index or turn `fastupdate` off, then measure. For a large initial load, build the GIN index **after** loading (lab: 0.14 s for 300,000 rows).
:::

## 3. GiST and SP-GiST: ranges, coordinates and "nearest"

### 3.1. The R-tree idea

GiST (Generalized Search Tree) is a framework for building balanced trees over any data type that can define a "bounding box" and an "overlaps" test. The R-tree idea from the slides: every inner node stores a **bounding rectangle** that contains everything below it; to find "what overlaps this area" you only descend into branches whose box intersects that area. Unlike a B-tree, boxes **may overlap**, so one query can follow several branches, and index results need a recheck. For `tstzrange`, the "box" is the smallest time interval covering the sub-intervals. SP-GiST (space-partitioned) splits space into **non-overlapping** regions (quadtree, k-d tree) and is usually smaller for evenly spread points: 8.9 MB versus 13 MB for GiST on 200,000 points.

### 3.2. Exclusion constraints: no double-booked rooms

"A room never has two bookings whose times overlap" can't be expressed with `UNIQUE`, and checking it in code (`SELECT`, then `INSERT`) races between two transactions (see [transactions and isolation levels](/en/posts/transaction-isolation-locking)). PostgreSQL has **exclusion constraints**, a generalisation of `UNIQUE` to "no two rows for which all the listed operators are true".

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;  -- allows = on bigint inside GiST

CREATE TABLE room_booking (
  id      bigserial PRIMARY KEY,
  room_id bigint    NOT NULL,
  during  tstzrange NOT NULL,
  EXCLUDE USING gist (room_id WITH =, during WITH &&)
);

INSERT INTO room_booking (room_id, during) VALUES
  (1, tstzrange('2026-12-01 14:00+07', '2026-12-03 12:00+07', '[)')),
  (1, tstzrange('2026-12-03 12:00+07', '2026-12-05 12:00+07', '[)')), -- back to back: OK
  (2, tstzrange('2026-12-01 14:00+07', '2026-12-03 12:00+07', '[)')); -- another room: OK

INSERT INTO room_booking (room_id, during)
VALUES (1, tstzrange('2026-12-02 14:00+07', '2026-12-04 12:00+07', '[)'));
-- ERROR: conflicting key value violates exclusion constraint (SQLSTATE 23P01)
```

The `[)` bounds mean a guest checking out at 12:00 and another checking in at 12:00 don't count as overlapping. The concurrency test: session A inserts room 7 for the 10th–12th and holds its transaction for 2 seconds; session B inserts room 7 for the 11th–13th and **blocks** for about 1.5 seconds, then gets `23P01` once A commits. The constraint holds under parallel transactions with no application-level locking. The constraint's GiST index is also used by the planner for ordinary queries such as "which rooms are busy on 1 March".

:::pitfall[A btree_gist index on a bigint column is skipped when compared with an int literal]{level=senior}
The `btree_gist` extension only defines same-type operators (`int8 = int8`), not the cross-type ones a regular B-tree has (`int8 = int4`). On the 200,000-row `room_booking` table with the exclusion constraint `(room_id WITH =, during WITH &&)`, `WHERE room_id = 500 AND during && ...` (the literal `500` is an `int4`) puts only `during` into the Index Cond and filters `room_id` afterwards: 6.4 ms, 1,999 rows removed. Writing `room_id = 500::bigint` puts both columns into the Index Cond and turns it into a 0.65 ms Index Only Scan. Through JDBC a `Long` parameter is sent as `bigint`, so you usually don't hit this; you do in hand-written SQL, or when an entity maps a `bigint` column as `Integer`.
:::

### 3.3. Nearest-neighbour search (KNN)

GiST and SP-GiST can **order by distance** inside the index with the `<->` operator:

```sql
CREATE INDEX homestay_loc_gist ON homestay USING gist (loc);  -- loc is a point
SELECT id, name FROM homestay ORDER BY loc <-> point(105.85, 21.03) LIMIT 5;
```

On 200,000 points: SP-GiST 0.03 ms, GiST 0.08 ms, and without an index a Parallel Seq Scan plus top-N sort takes 30 ms. The index walks "closest box first" and stops after 5 results. `point` is a flat coordinate; real distances on latitude/longitude need PostGIS with the `geography` type, which still uses GiST underneath. MySQL has `SPATIAL INDEX` (an R-tree) for geometry types, but no index-driven KNN like `<->`.

## 4. Bitmap indexes and bitmap scans are different things

The slides suggest a bitmap index for "count the orders in PROCESSING". Two concepts need separating:

- **A stored bitmap index** (Oracle, columnar warehouses): one bit string per column value, where bit i is 1 if row i has that value, and it compresses extremely well. `status = 'PROCESSING' AND region = 'HN'` is an AND of two bit strings, and counting is counting 1-bits.
- **A bitmap scan at run time** (PostgreSQL): there is no bitmap index on disk. The executor uses a B-tree/GIN/GiST index to build a bitmap **in memory** (`Bitmap Index Scan`), can AND/OR several of them (`BitmapAnd`, `BitmapOr`), then reads the heap in physical order. MySQL has neither; the closest thing is **index merge** (`Using union(idx_author, idx_lang)` for `author_id = 42 OR lang = 'ja'` in the lab).

:::pitfall[Stored bitmap indexes are not for OLTP tables]{level=senior}
In an Oracle-style bitmap index one bit maps to one row, but an update locks a whole bitmap segment covering many rows. Two transactions changing the `status` of two different orders can fight over the same segment, causing lock waits and deadlocks, and every update has to decompress and recompress. Bitmap indexes only fit batch-loaded warehouses. For an `orders` table that is written continuously, use a partial index on PostgreSQL, a summary counter table, or push reporting to a separate warehouse.
:::

On a 1-million-row `orders` table with 5,105 orders in PROCESSING: without an index, `count(*)` is a 43 ms Parallel Seq Scan; a B-tree on `(status)` takes 6.9 MB and gives a 0.37 ms Index Only Scan; a **partial index** on `(id) WHERE status = 'PROCESSING'` takes only **128 KB** and gives a 0.69 ms Index Only Scan. Orders moving to COMPLETED leave the partial index on their own. `count(*) WHERE status = 'COMPLETED'` (90% of the table) gets no help from any index: still a 90 ms Seq Scan, exactly the slide's point about not indexing low-cardinality columns for common values.

## 5. LSM trees: when writes dominate

A B-tree updates **in place**: find the page, change it, write the page to disk. Under very heavy writes, random writes into many pages become the limit. An LSM tree (Log-Structured Merge tree) **never updates in place**:

```mermaid
flowchart TB
  W["Write (put/delete)"] --> WAL["WAL on disk"]
  W --> M["Memtable in RAM"]
  M -->|"full: flush"| L0["L0: immutable SSTables"]
  L0 -->|"compaction"| L1["L1"]
  L1 -->|"compaction"| L2["L2: about 10x L1"]
  R["Read a key"] --> M
  R --> BF["Bloom filter per SSTable"]
  BF --> L0
  BF --> L1
  BF --> L2
```

- **Writes** go into the memtable (a sorted structure in RAM) and are appended to the WAL. A full memtable is flushed as an **SSTable**, an immutable file sorted by key. A delete writes a **tombstone**.
- **Reads** check the memtable, then SSTables from newest to oldest; each file's **bloom filter** answers "this key is definitely not here" so the file can be skipped.
- **Compaction** is a background process that merges SSTables and drops old versions and tombstones. **Size-tiered** merges files of similar size (cheap writes, more space, reads touch more files; Cassandra's long-time default). **Leveled** keeps each level about 10 times larger than the previous one, with no overlapping keys inside a level (better reads and space, more rewriting; RocksDB's default).

:::tradeoff[B-tree or LSM tree: the three amplifications]{level=senior}
- **Write amplification**: a B-tree writes a whole 8–16 KB page for a small change, plus the WAL; an LSM tree writes sequentially, but every byte is rewritten several times as it moves down the compaction levels (leveled can reach 10–30x). On SSDs, LSM trees usually still win on write throughput thanks to sequential I/O and good compression.
- **Read amplification**: a B-tree reads one root-to-leaf path (3–4 pages); an LSM tree may check the memtable and several SSTables, and bloom filters only help point lookups, not range scans.
- **Space amplification**: B-trees have partly empty pages (fill factor, bloat); LSM trees keep old versions and tombstones until compaction catches up.
- Pick an LSM engine (RocksDB, Cassandra/ScyllaDB, MyRocks, TiKV, CockroachDB) when writes dominate: events, logs, time series, counters. Keep B-trees (InnoDB, PostgreSQL) for read-heavy OLTP, range scans and ad-hoc queries that need steady read latency. The classic LSM incident is compaction falling behind: read latency creeps up and the disk fills.
:::

This section has no lab; the amplification figures are typical ranges from the RocksDB documentation and should be re-measured with your own workload.

## 6. Picking an index type by query shape

| Query shape | Example | PostgreSQL | MySQL |
| --- | --- | --- | --- |
| Equality, range, sort | `created_at >= ? ORDER BY created_at` | B-tree | B-tree |
| Element in an array | `tags @> '{kafka}'` | GIN | N–M table, or a multi-valued index on JSON (8.0.17+) |
| Containment in JSON | `attrs @> '{"featured": true}'` | GIN `jsonb_path_ops` | Multi-valued index / generated column |
| Keywords in text | "kafka production" | GIN on `tsvector` | `FULLTEXT` |
| Arbitrary substring | `LIKE '%abc%'` | GIN `pg_trgm` | A search engine |
| Overlapping ranges, no double booking | `during && ?` | GiST + exclusion constraint | Locking + checks |
| Nearest | `ORDER BY loc <-> ?` | GiST / SP-GiST / PostGIS | `SPATIAL` filtering by area |
| A rare value in a low-cardinality column | `status = 'PROCESSING'` | Partial index | Regular index |

## 7. Case study: searching posts by tag, keywords and date

**The problem.** A blog admin page: pick a tag, type keywords, choose "last 30 days", show the 20 newest posts. The `post` table has 300,000 rows and grows by about 2,000 posts a day. There is also a "latest posts for a tag" page without keywords.

```sql
SELECT id, title, created_at FROM post
WHERE tags @> ARRAY['tag12']
  AND tsv @@ websearch_to_tsquery('simple', 'kafka production')
  AND created_at >= now() - interval '30 days'
ORDER BY created_at DESC
LIMIT 20;
```

**Options.** (1) Three separate indexes: GIN on `tags`, GIN on `tsv`, B-tree on `created_at`, and let the planner choose. (2) One multi-column GIN with `btree_gin`: a single index takes all three conditions, but GIN returns rows unordered so a sort remains, and writes get more expensive. (3) Move search to Elasticsearch, synced through CDC: the best ranking and Vietnamese handling, but one more system and data that lags by a few seconds.

**Measuring option 1.** The planner doesn't use `BitmapAnd`. It starts from the condition it believes is most selective (`tsv`, 5,981 rows), filters `tags` and `created_at` on each heap row, ends with 34 rows and sorts them: 4.9 ms with warm cache, 176 ms with cold cache (4,444 pages read from disk). For the tag-only page the plan changes completely: `Index Scan Backward` on the `created_at` B-tree, filtering the tag row by row and stopping after 20 posts: 0.13 ms for `tag49`, 0.02 ms for `tag0`.

**Decision.** Option 1: three small indexes, each serving several screens, fast enough at 300,000 rows. Move to option 3 when Vietnamese ranking matters or search starts eating most of the primary database's CPU.

:::pitfall[ORDER BY ... LIMIT over a time B-tree can scan most of the index when the filter is very rare]{level=senior}
For `WHERE tags @> '{x}' ORDER BY created_at DESC LIMIT 20`, the planner likes to walk the `created_at` B-tree backwards and filter the tag row by row, because it assumes matching rows are spread evenly over time. In the lab a common tag read 67 rows (0.02 ms) and `tag49` (2.5% of the table) read 487 rows (0.13 ms). If the tag is very rare, or all its posts sit far in the past, this plan walks most of the index before it collects 20 rows, and latency jumps from microseconds to hundreds of milliseconds for **the same SQL statement**. Watch max time in `pg_stat_statements` or use `auto_explain`; for rare filters, rewrite the query so the planner starts from GIN and sorts a small set.
:::

## Exercises

### Exercise 1: Stop double bookings in the database

**Task (paraphrased).** Two guests clicking "book" on the same room at the same moment sometimes both succeed. Block it in the database and return HTTP 409 to whoever comes second.

**Solution.** The exclusion constraint from section 3.2, with `[)` bounds. In Spring Boot, error `23P01` comes out of Hibernate as a `DataIntegrityViolationException`; catch it and turn it into a 409:

```java
@Transactional
public Booking book(long roomId, OffsetDateTime checkIn, OffsetDateTime checkOut) {
    try {
        return repo.saveAndFlush(new Booking(roomId, checkIn, checkOut)); // flush so the error surfaces here
    } catch (DataIntegrityViolationException e) {
        if (e.getMostSpecificCause() instanceof SQLException sql
                && "23P01".equals(sql.getSQLState())) {      // exclusion_violation
            throw new RoomAlreadyBookedException(roomId);    // @ResponseStatus(CONFLICT)
        }
        throw e;
    }
}
```

If you'd rather not map `tstzrange` in JPA, store `check_in` and `check_out` and put the constraint on an expression: `EXCLUDE USING gist (room_id WITH =, tstzrange(check_in, check_out, '[)') WITH &&)`. The SQL part ran on PG16, including the two-session concurrency test; the Java snippet was not run.

### Exercise 2: Why don't these three queries use an index?

**Task.** There is a GIN index on `tags`, a GIN `jsonb_path_ops` index on `attrs`, and a GiST exclusion constraint `(room_id WITH =, during WITH &&)` with `room_id bigint`. Explain and fix:

```sql
SELECT id FROM post WHERE 'tag49' = ANY(tags);
SELECT id FROM post WHERE attrs->>'author_id' = '42';
SELECT 1 FROM room_booking WHERE room_id = 500 AND during && tstzrange('2027-03-01','2027-03-02');
```

**Solution (run).** (1) `= ANY` isn't in the GIN array operator class; write `tags @> ARRAY['tag49']` (18 ms down to 3.6 ms). (2) `->>` plus text `=` isn't a GIN operator; write `attrs @> '{"author_id": 42}'` (0.07 ms), or create an expression index and use exactly that expression (0.08 ms). (3) `500` is an `int4` and `btree_gist` has no `int8 = int4`; write `500::bigint` (6.4 ms down to 0.65 ms). The lesson: indexes are matched by **operator and type**, not by column name; read `Index Cond` and `Filter` in the plan.

## Interview questions

### Junior

:::interview[Why can't a hash index serve range queries or ORDER BY?]{level=junior}
A hash function deliberately scatters neighbouring keys into arbitrary buckets, so the index keeps no order and you can't move from one key to the next. A hash index only answers "equal to this value", and because of collisions the database still compares the real values.
:::

:::interview[What is an inverted index?]{level=junior}
A structure that stores, for each element (a word, a tag, a JSON key), the list of rows that contain it, like the index at the back of a book. "Contains X" is a lookup of X; "contains X and Y" is an intersection of two lists. PostgreSQL's GIN and Elasticsearch both follow this idea.
:::

### Mid

:::interview[How do jsonb_ops and jsonb_path_ops differ?]{level=mid}
`jsonb_ops` indexes each key and value and supports `@>` plus the key-existence operators `?`, `?|`, `?&`. `jsonb_path_ops` indexes a hash of the whole path, so it's smaller and usually faster for `@>`, but it doesn't support `?`. Neither serves `attrs->>'k' = 'v'`; that needs an expression index.
:::

:::interview[How does full-text search work in PostgreSQL?]{level=mid}
Text becomes a `tsvector` (normalised lexemes with positions) under a language configuration, the search string becomes a `tsquery`, `@@` tests for a match, a GIN index on the `tsvector` makes it fast, and `ts_rank` ranks results. The `tsvector` usually lives in a generated column. For Vietnamese, use the `simple` configuration plus `unaccent`.
:::

:::interview[What does an exclusion constraint solve that UNIQUE can't?]{level=mid}
`UNIQUE` only forbids two equal rows. An exclusion constraint forbids two rows for which all listed operators are true; for example `room_id WITH =, during WITH &&` forbids two bookings of the same room with overlapping times. It is enforced with a GiST index and holds under concurrent transactions: the later one waits, then gets `23P01`.
:::

:::interview[How does GIN fastupdate affect latency?]{level=mid}
With it on, new rows go into an unsorted pending list, so writes are much cheaper, but reads also scan that list, and whichever write pushes it past `gin_pending_list_limit` has to merge all of it, which shows up as p99 spikes. With it off, write latency is steady but higher.
:::

### Senior

:::interview[How is a bitmap index different from PostgreSQL's bitmap heap scan?]{level=senior}
A bitmap index (Oracle, warehouses) is stored on disk, one bit string per value; it's excellent for low-cardinality columns but locks whole bitmap segments, so it's bad for concurrent OLTP writes. PostgreSQL has no such index; it builds bitmaps in memory at run time from B-tree/GIN/GiST indexes, can AND/OR them, then reads the heap in physical order. "Count the PROCESSING orders" on PostgreSQL is solved with a partial index.
:::

:::interview[When would you choose an LSM-tree storage engine over a B-tree?]{level=senior}
When writes are heavy and dominant (events, logs, time series, counters), access is by key, and compression matters. You accept read amplification (bloom filters only help point lookups), write amplification from compaction, temporary space overhead, and the risk of compaction falling behind. Read-heavy OLTP, range scans and ad-hoc queries still suit a B-tree better.
:::

:::interview[How do size-tiered and leveled compaction differ?]{level=senior}
Size-tiered merges SSTables of similar size: little rewriting, so writes are cheap, but a key can live in many files and merges need lots of free space. Leveled keeps each level about 10 times the previous one with non-overlapping keys inside a level: better reads and space usage, but each byte is rewritten more times.
:::

:::interview[How would you index a search screen filtering by tag, keywords and date, newest first?]{level=senior}
Start with single indexes that serve many screens: GIN on `tags`, GIN on the `tsvector`, B-tree on `created_at`. Measure plans on real data: the planner usually starts from the most selective condition and filters the rest, or walks the time B-tree backwards when there's a `LIMIT`. Watch max latency, because an `ORDER BY ... LIMIT` plan degrades with rare filters. When ranking and Vietnamese handling matter, move search to Elasticsearch synced via CDC.
:::

## Useful phrases for interviews

- "GIN is an inverted index, so it answers containment queries, not range or sort queries."
- "The index wasn't used because that operator isn't in the index's operator class; I rewrote the predicate to use `@>`."
- "For one hot JSON key with range filters I'd rather add an expression index than rely on a GIN index over the whole document."
- "An exclusion constraint guarantees no overlapping bookings at the database level, even with concurrent transactions."
- "PostgreSQL doesn't have stored bitmap indexes; it builds bitmaps at query time, so for a rare status I'd use a partial index."
- "With `fastupdate` on, writes are cheaper, but one unlucky insert pays for flushing the pending list, so I'd watch p99."
- "LSM trees trade read and space amplification for sequential writes; I'd pick one for write-dominated, key-based workloads."
- "If compaction falls behind, read latency creeps up and the disk fills, so compaction lag is the first thing I'd monitor."

---

*Notes based on the Advanced Backend course (Ronin Engineer), rewritten in my own words.*
