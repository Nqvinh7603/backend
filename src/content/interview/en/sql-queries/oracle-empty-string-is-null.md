---
title: "Why does `WHERE note = ''` never return a row in Oracle?"
level: junior
access: pro
order: 710
subtopic: oracle
tags: [oracle, null, sql-basics]
posts: [database, database-phan-2]
related: [sql-null-pitfalls-not-in-avg, oracle-varchar2-byte-vs-char, oracle-rownum-order-by-paging]
quiz:
  question: "In Oracle, `INSERT INTO customer (id, note) VALUES (1, '')` succeeds. Which query finds that row?"
  options:
    - "`SELECT * FROM customer WHERE note = ''`"
    - "`SELECT * FROM customer WHERE note IS NULL`"
    - "`SELECT * FROM customer WHERE LENGTH(note) = 0`"
    - "`SELECT * FROM customer WHERE NVL(note, '') = ''`"
  answer: 1
  why: "Oracle stores an empty string as NULL, so only `IS NULL` finds it. The other three compare with NULL: the result is UNKNOWN and `WHERE` drops the row."
  wrong:
    - "`''` is NULL too. `note = NULL` gives UNKNOWN, so no row passes `WHERE`."
    - "`LENGTH(NULL)` is NULL, not 0. The condition is UNKNOWN."
    - "`NVL(note, '')` turns NULL into `''`, which is NULL again, so this still compares with NULL."
---

## Short answer

Oracle stores an empty string as NULL. So `note = ''` is really `note = NULL`: the result is UNKNOWN and no row passes `WHERE`. Search with `IS NULL`.

| You write | Oracle | PostgreSQL |
|---|---|---|
| Store `''` | Becomes NULL | Stays `''` |
| `note = ''` | No rows | The empty rows |
| `LENGTH('')` | NULL | 0 |

**3 points to say:**

1. `''` is NULL.
2. Search with `IS NULL`.
3. Java reads back `null`, not `""`.

## 1. Oracle stores `''` as NULL, so `=` never matches

The `INSERT` below succeeds, yet the `SELECT` right after it returns 0 rows.

```sql
INSERT INTO customer (id, note) VALUES (1, '');
SELECT * FROM customer WHERE note = '';       -- 0 rows
SELECT * FROM customer WHERE note IS NULL;    -- finds row 1
SELECT * FROM customer WHERE note <> 'VIP';   -- misses row 1 too
```

The value became NULL when it was stored, and the `''` written in `WHERE` is NULL as well. Comparing anything with NULL gives UNKNOWN, and `WHERE` keeps only rows that are TRUE. The last query misses customer 1 for the same reason; add `OR note IS NULL` to get everyone.

## 2. Java writes `""` and reads back `null`

```java
customer.setNote("");                   // request 1 saves it to Oracle
String note = found.getNote();          // request 2 reads it back: note == null
note.isBlank();                         // NullPointerException
```

No code ever set `null`, and request 2 still throws a `NullPointerException`. On a `NOT NULL` column the error comes sooner, at save time: `ORA-01400: cannot insert NULL`.

For a required field, validate with `@NotBlank` when the request arrives. For an optional one, turn `""` into `null` before saving, so Java and the database hold the same value.

## 3. PostgreSQL keeps `''` and NULL apart

Data moved over from Oracle only has NULL. From that day on the app writes `""`, PostgreSQL keeps it as `''`, and the filter `note IS NULL` starts to miss the new rows.

Joining strings differs too: `'a' || NULL` is `a` in Oracle and NULL in PostgreSQL.

## Follow-up questions

- **Can `IS NULL` use an index?** An Oracle B-tree index skips a row when every indexed column is NULL. Add a column that is never NULL to the index, such as `(note, id)`.
- **Does `NVL(note, '')` help?** No, it still returns NULL. Use a value that is not empty, such as `NVL(note, '-')`.
- **Trap:** `UNIQUE` won't limit you to one empty row. In Oracle they are all NULL, and a `UNIQUE` column accepts any number of NULL rows.
