---
title: "The 10 newest orders in Oracle: why is `ROWNUM <= 10` with `ORDER BY` wrong, and how do you page?"
level: junior
access: pro
order: 720
subtopic: oracle
tags: [oracle, pagination, sql-basics]
posts: [database-phan-2, database]
related: [offset-vs-keyset-pagination, sql-logical-query-processing-order, oracle-empty-string-is-null]
quiz:
  question: "What does `SELECT * FROM orders WHERE ROWNUM <= 10 ORDER BY created_at DESC` return in Oracle?"
  options:
    - "The 10 newest orders, newest first"
    - "Some 10 orders, then those 10 sorted newest first"
    - "The 10 oldest orders, newest first"
    - "An error, because `ROWNUM` cannot be used with `ORDER BY`"
  answer: 1
  why: "`ROWNUM` is assigned as each row comes out, before `ORDER BY`. The query picks the first 10 rows it meets and only then sorts them. Sort in a subquery, or use `FETCH FIRST 10 ROWS ONLY`."
  wrong:
    - "That needs sorting first and cutting second. Here `WHERE ROWNUM <= 10` runs before `ORDER BY`."
    - "Nothing makes them the oldest. The database takes the first 10 rows it meets in whatever way it reads."
    - "The query is valid and runs quietly, which is how the bug reaches production."
---

## Short answer

`ROWNUM` numbers rows as they come out, before `ORDER BY`, so the query above takes some 10 rows and then sorts them. Since Oracle 12c, write `ORDER BY … FETCH FIRST 10 ROWS ONLY`.

| | `ROWNUM` in the same query | `FETCH FIRST` |
|---|---|---|
| Step 1 | Take the first 10 rows it meets | Sort |
| Step 2 | Sort those 10 | Take the first 10 |
| Result | Some 10 orders | The 10 newest |

**3 points to say:**

1. `ROWNUM` runs before `ORDER BY`.
2. Sort in a subquery, cut outside.
3. From 12c: `OFFSET … FETCH NEXT`.

## 1. `ROWNUM > 10` always returns 0 rows

Even with a million orders in the table, this query finds nothing:

```sql
SELECT * FROM orders WHERE ROWNUM > 10;   -- always 0 rows
```

Oracle numbers each row as it comes out. The first row gets number 1, fails `> 10` and is dropped, and the next row gets number 1 again. No row ever reaches 11.

The same numbering is what breaks `ROWNUM <= 10` with `ORDER BY`: Oracle stops after the first 10 rows it meets, and only then sorts those 10.

## 2. Paging with `OFFSET … FETCH` or a subquery

```sql
-- 12c and later: page 3, 10 rows a page
SELECT * FROM orders
ORDER BY created_at DESC, id DESC
OFFSET 20 ROWS FETCH NEXT 10 ROWS ONLY;

-- Older versions
SELECT * FROM (
  SELECT t.*, ROWNUM AS rn
  FROM (SELECT * FROM orders ORDER BY created_at DESC, id DESC) t
  WHERE ROWNUM <= 30
) WHERE rn > 20;
```

On older versions the innermost subquery sorts first, so the `ROWNUM` outside it numbers rows in the right order. Add `id` to `ORDER BY` so two orders with the same time don't swap between pages.

## 3. Hibernate writes the paging, hand-written SQL doesn't

Pass a `Pageable` to a Spring Data JPA repository and Hibernate generates `offset ? rows fetch next ? rows only`. In MyBatis, views and hand-written reports it is up to you, so search for `ROWNUM` there first.

## Follow-up questions

- **Page 5,000 is slow?** `OFFSET` still walks every row it skips. Switch to [keyset](https://steelreed.com/en/interview/sql-queries/offset-vs-keyset-pagination/): remember `created_at` and `id` of the last row.
- **Keep the orders that tie with the 10th?** `FETCH FIRST 10 ROWS WITH TIES`, and it needs an `ORDER BY`.
- **Trap:** Combine `OFFSET` with `FOR UPDATE` to split work between workers and Oracle raises an error. Use `FOR UPDATE SKIP LOCKED`.
