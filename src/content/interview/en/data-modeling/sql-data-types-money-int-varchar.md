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

Money uses `DECIMAL` with `BigDecimal`, or an integer in the smallest unit; don't use `FLOAT`/`DOUBLE`. `INT(1)` and `INT(11)` hold the same range. In PostgreSQL, `varchar(n)` and `text` are stored the same way.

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

## 1. Store money as `DECIMAL`, not `DOUBLE`

The first line here ends up at 0.9999999999999999:

```java
double s = 0; for (int i = 0; i < 10; i++) s += 0.10;   // 0.9999999999999999
BigDecimal.valueOf(0.1);   // 0.1 (don't use new BigDecimal(0.1))
new BigDecimal("19.99").setScale(2, RoundingMode.HALF_EVEN);
```

`double` stores numbers in binary, where 0.1 never ends, so it gets cut off. Each addition is slightly wrong, and over millions of transactions the books no longer reconcile. Rounding on display only hides it; the total in the DB is still wrong.

In the DB, declare `DECIMAL(19, 4)`. The alternative is a `BIGINT` counting cents, with a currency-code column next to it.

## 2. What the 11 in `INT(11)` means

That is display width, deprecated since MySQL 8.0.17. `INT` always takes 4 bytes and tops out at about 2.1 billion. If a table may grow large, make its primary key `BIGINT` the day you create it, because changing the key's type at a hundred million rows is very costly.

## 3. `VARCHAR` and `TEXT` in PostgreSQL and MySQL

In PostgreSQL, `varchar(n)` is `text` with a length limit, at the same speed. Use `varchar(n)` when you want the limit enforced, otherwise `text`.

MySQL is different: a `TEXT` column can only be indexed by prefix and takes no literal `DEFAULT`. For short strings in MySQL, stay with `VARCHAR`.

## Follow-up questions

- **Which rounding rule for money?** Usually `RoundingMode.HALF_EVEN`, applied once at the last step.
- **Why take care over column types early?** Changing them later needs an online migration on a live table.
- **Trap:** Thinking `INT(11)` holds 11-digit numbers. Inserts fail once the id reaches about 2.1 billion, whatever the brackets say.
