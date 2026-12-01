---
title: "How do you choose column types: money, INT(11), VARCHAR or TEXT?"
level: junior
access: free
order: 120
subtopic: schema-basics
tags: [data-types, schema]
posts: [json-ddl-online-kieu-du-lieu-va-view]
related: [json-column-vs-relational-columns, timestamp-vs-datetime-timestamptz]
quiz:
  question: "A price column is declared `DOUBLE` and Java uses `double`. What is the problem?"
  options:
    - "Nothing, as long as you round to 2 decimals when displaying"
    - "Binary floating point cannot represent 0.1 exactly, so sums drift off"
    - "It is only slower than `DECIMAL`; results stay exact"
    - "`DOUBLE` cannot store negatives, so refunds are impossible"
  answer: 1
  why: "`DOUBLE` is binary floating point; many decimals like 0.1 are only approximated and the error accumulates. Rounding on display cannot fix a wrong total; use `DECIMAL` + `BigDecimal`."
---

## Short answer

**Money** uses `DECIMAL(p, s)` + `BigDecimal` (or an **integer in the smallest unit**), **never `FLOAT`/`DOUBLE`**. **`INT(1)` and `INT(11)` are identical**; in PostgreSQL **`varchar(n)` and `text` are stored the same way**.

```mermaid
flowchart TD
  C{"What does the column hold?"} -->|"money"| M["DECIMAL + BigDecimal<br/>or BIGINT minor units"]
  C -->|"primary key"| K["BIGINT from day one"]
  C -->|"integer"| I["INT: n in INT(n)<br/>is display width only"]
  C -->|"string, PostgreSQL"| S["text or varchar(n)<br/>same thing"]
```

**3 points to say:**

1. Money: **`DECIMAL` + `BigDecimal`** or `BIGINT` minor units; build `BigDecimal` **from a string or `valueOf`**, never from a `double`.
2. **`INT(n)`**: n is only display width, always 4 bytes; use **`BIGINT` PKs from the start**.
3. PostgreSQL: **`varchar(n)` is no faster than `text`**; MySQL `TEXT` has real limitations.

## 1. Why not floating point for money?

`FLOAT`/`DOUBLE` (IEEE 754) store **the nearest binary value**, so 0.1 isn't exact:

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
new BigDecimal(0.1);       // 0.1000000000000000055511151231257827...
BigDecimal.valueOf(0.1);   // 0.1
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

The error is tiny, but summed over millions of transactions **reconciliation fails**.

- DB: `DECIMAL(19, 4)` or whatever the business requires.
- Payment systems: `BIGINT` in the smallest unit (cents, dong) with a **currency code** column.

## 2. What does the number in `INT(11)` mean?

**Only a display width**; it doesn't change the range. MySQL 8 deprecated it; `INT(11)` shows up as `INT`.

| Type | Size | Range |
|---|---|---|
| `TINYINT` | 1 byte | -128..127 |
| `INT` | 4 bytes | ±2.1 billion |
| `BIGINT` | 8 bytes | ±9.2 × 10¹⁸ |

Primary keys can grow: use **`BIGINT` from day one**; changing a key column's type on a table of hundreds of millions of rows is very expensive.

## 3. How do `varchar` and `text` differ?

| Aspect | PostgreSQL | MySQL (InnoDB) |
|---|---|---|
| `varchar(n)` | = `text` + a length constraint | Stored inline, fully indexable (up to the 3072-byte limit) |
| `text` | Compressed and moved to TOAST automatically | May live off-page, prefix-only indexes, sorts use on-disk temp tables |

In PostgreSQL you can use `text` + `CHECK` to **change the length limit without rewriting the table**.

## Follow-up questions

- **Which rounding rule for money?** `RoundingMode.HALF_EVEN` (banker's rounding), applied at the last step, not at every step.
- **What long-term thinking goes into column types?** A column type is a long-lived contract; changing it later needs an online migration, so pick just wide enough from the start.
- **Trap:** "`INT(11)` holds 11-digit numbers" or "`varchar(255)` is faster than `text` in PostgreSQL." Both are wrong.
