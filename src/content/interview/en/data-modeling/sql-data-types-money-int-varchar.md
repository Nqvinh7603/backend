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
  wrong:
    - "Rounding on display cannot fix a sum that already drifted; the error lives in the stored and computed values."
    - "The issue is error, not speed: `0.1 + 0.2` in `double` does not give exactly `0.3`."
    - "`DOUBLE` stores negative numbers fine; what it cannot do is represent decimal fractions exactly."
---

## Short answer

**Money** uses `DECIMAL` + `BigDecimal` (or **an integer in the smallest unit**), **never `FLOAT`/`DOUBLE`**. **`INT(1)` and `INT(11)` are identical**; in PostgreSQL `varchar(n)` and `text` are stored the same way.

```mermaid
flowchart TD
  C{"What does the column hold?"} -->|"money"| M["DECIMAL + BigDecimal<br/>or BIGINT minor units"]
  C -->|"primary key"| K["BIGINT from day one"]
  C -->|"integer"| I["INT: n in INT(n)<br/>is display width only"]
  C -->|"string, PostgreSQL"| S["text or varchar(n)<br/>same thing"]
```

**3 points to say:**

1. Never use floating point for money.
2. `INT(n)`: n is only for display.
3. Primary keys use `BIGINT` from day one.

## 1. Why not floating point for money?

Like writing 1/3 as 0.333: however many digits you write, it's a little short. Computers store floating point in binary, so 0.1 is also a "never-ending" number.

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
BigDecimal.valueOf(0.1);   // 0.1 (don't use new BigDecimal(0.1))
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

The error is tiny, but across millions of transactions **reconciliation drifts**; rounding for display can't fix a wrong total. The DB uses `DECIMAL(19, 4)`, or `BIGINT` in cents with a currency-code column.

## 2. What does the number in `INT(11)` mean?

**Only display width**, it doesn't change the range: `INT` is always 4 bytes, max about 2.1 billion. MySQL 8.0.17 deprecated it. If a table's primary key may grow large, use **`BIGINT` from day one**; changing a key's type on a hundred-million-row table is very costly.

## 3. `varchar` or `text`?

- **PostgreSQL**: `varchar(n)` is just `text` with a length limit, no faster.
- **MySQL**: `TEXT` has real limits: only a prefix can be indexed, and it takes no literal `DEFAULT`; use `VARCHAR` for short strings.

## Follow-up questions

- **Which rounding rule for money?** `RoundingMode.HALF_EVEN`, rounding at the last step, not every step.
- **Why choose column types carefully?** Changing them later needs an online migration, so pick wide enough from the start.
- **Trap:** "`INT(11)` holds 11-digit numbers" or "`varchar(255)` is faster than `text` in PostgreSQL." Both are wrong.
