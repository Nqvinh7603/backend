---
title: "Which anomalies does each isolation level prevent: dirty, non-repeatable and phantom reads?"
level: junior
access: free
order: 130
subtopic: acid-isolation
tags: [isolation, anomalies, mysql, postgresql]
posts: [transaction-isolation-locking, transaction-gay-hai-va-cach-tim]
related: [acid-transaction-properties, mvcc-read-view-innodb-postgresql, lost-update-write-skew-serializable]
quiz:
  question: "Inside one transaction you count `WHERE status = 'NEW'` twice and get 5, then 6, because someone just committed a new row. What is this anomaly?"
  options:
    - "Phantom read"
    - "Dirty read"
    - "Non-repeatable read"
    - "Lost update"
  answer: 0
  why: "A phantom is when the same condition returns a different set of rows because a new row was committed. A non-repeatable read is the same row changing value; a dirty read is reading uncommitted data."
  wrong:
    - "A dirty read is reading uncommitted data. Here the new row was already committed."
    - "A non-repeatable read is the same row showing a changed value. Here a new row entered the condition."
    - "A lost update is two transactions overwriting each other on one row. Here you only read and wrote nothing."
---

## Short answer

The **isolation level** decides **how much of other transactions' changes** you see: higher means fewer bad reads but slower. Defaults: **PostgreSQL READ COMMITTED**, **MySQL REPEATABLE READ**.

```mermaid
flowchart TD
  RU["READ UNCOMMITTED<br/>dirty reads happen"] -->|"blocks dirty reads"| RC["READ COMMITTED<br/>PostgreSQL default"]
  RC -->|"blocks non-repeatable"| RR["REPEATABLE READ<br/>InnoDB default"]
  RR -->|"blocks every anomaly"| S["SERIALIZABLE"]
```


**3 points to say:**

1. Dirty: reading uncommitted data.
2. Non-repeatable: the same row reads differently.
3. Phantom: the same filter returns a different set of rows.

## 1. What are the three bad reads?

Like reading a notice board someone is editing: sometimes you see a draft, sometimes the text changed when you look again, sometimes a new line appears.

- **Dirty read**: you see someone's **uncommitted** data (which may be undone).
- **Non-repeatable read**: reading **the same row** again gives a new value.
- **Phantom read**: counting **the same filter** again shows extra or missing rows.

## 2. Which level blocks which?

| Level | Dirty | Non-repeatable | Phantom |
|---|---|---|---|
| READ UNCOMMITTED | Possible | Possible | Possible |
| READ COMMITTED | Blocked | Possible | Possible |
| REPEATABLE READ | Blocked | Blocked | Standard allows; MySQL, PG block |
| SERIALIZABLE | Blocked | Blocked | Blocked |

## 3. How do you set it safely?

Use `@Transactional(isolation = ...)` **per transaction**. Don't `SET SESSION` with a connection pool: the connection goes back to the pool still carrying that setting.

## Follow-up questions

- **Make the whole system SERIALIZABLE?** No; choose per use case and lock explicitly where needed.
- **What does the standard table miss?** Lost update and write skew, the two most common bugs.
- **Trap:** "REPEATABLE READ is safe from every race." Lost update and write skew can still happen.
