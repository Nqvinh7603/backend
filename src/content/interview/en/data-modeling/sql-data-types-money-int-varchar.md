---
title: "How do you choose column types: money, INT(11), VARCHAR or TEXT?"
level: junior
access: free
order: 1000
tags: [data-types, schema]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, timestamp-vs-datetime-timestamptz]
---

## Short answer

Store money as `DECIMAL(p, s)` in the database and `BigDecimal` in Java (or an integer in the smallest unit), never `FLOAT`/`DOUBLE`. `INT(1)` and `INT(11)` are identical 4-byte integers; the number is only a display width. In PostgreSQL `varchar(n)` and `text` are stored the same way and `n` is just a length check; in MySQL `TEXT` has real limitations.

## Deep dive

### Money and floating point

`FLOAT`/`DOUBLE` follow IEEE 754 and store the nearest binary value, so 0.1 is not exact: adding `0.10` ten times as a `double` gives `0.9999999999999999`. The error is tiny, but over millions of transactions reconciliation drifts. Use `DECIMAL(19, 4)` (or whatever the business requires), and in Java create `BigDecimal` from a string or `BigDecimal.valueOf`, never `new BigDecimal(0.1)`. A common alternative in payment systems is a `BIGINT` in minor units (cents) plus a currency code column.

```java
new BigDecimal(0.1);          // 0.1000000000000000055511151231257827...
BigDecimal.valueOf(0.1);      // 0.1
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

### Integers

The type defines the range: `TINYINT` 1 byte, `INT` 4 bytes (±2.1 billion), `BIGINT` 8 bytes. MySQL 8 deprecated display width, so `INT(11)` shows up as plain `INT`. Primary keys of tables that can grow should be `BIGINT` from day one, because changing the type of a key column on a table with hundreds of millions of rows is very expensive.

### Strings

| | PostgreSQL | MySQL (InnoDB) |
|---|---|---|
| `varchar(n)` | = `text` + length CHECK | stored inline, fully indexable (up to the 3072-byte limit) |
| `text` | compressed and moved to TOAST automatically | may live off-page, prefix-only indexes, sorting uses on-disk temp tables |

## Tips & follow-ups

- Follow-up: "Which rounding rule for money?" — mention `RoundingMode.HALF_EVEN` (banker's rounding) and rounding at the final step, not at every step.
- Senior point: a column type is a long-term contract; changing it later needs an online migration, so pick a sufficiently wide type up front.
- In PostgreSQL a length limit is a business rule; `text` + `CHECK` lets you change the limit without rewriting the table.
- **Common misconception:** `INT(11)` holds 11-digit numbers, or `varchar(255)` is "faster" than `text` in PostgreSQL.
