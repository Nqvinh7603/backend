---
title: "How do optimistic and pessimistic locking differ, and when do you use each?"
level: mid
access: pro
order: 320
subtopic: concurrency-control
tags: [optimistic-locking, pessimistic-locking, concurrency]
posts: [optimistic-va-pessimistic-locking, transaction-isolation-locking, orm-va-jpa-phan-2]
related: [optimistic-locking-version-column, jpa-lock-mode-types-pessimistic-write, lost-update-write-skew-serializable]
quiz:
  question: "A product edit form: the user opens it and clicks save 5 minutes later. How should you stop users overwriting each other?"
  options:
    - "`SELECT ... FOR UPDATE` when the form opens, released on save"
    - "`synchronized` on the service so only one person edits at a time"
    - "Use SERIALIZABLE isolation for the save request"
    - "Optimistic locking: send the version with the form, report a conflict on mismatch"
  answer: 3
  why: "You cannot hold a DB lock across HTTP requests, so a multi-request edit can only use optimistic locking: check the version on write. SERIALIZABLE protects within one transaction, but the read happened in a different request."
  wrong:
    - "A row lock lives only inside one transaction on one connection; it cannot span two HTTP requests 5 minutes apart."
    - "`synchronized` releases when the method returns, so it covers one request, not the gap between opening the form and saving."
    - "SERIALIZABLE only protects what one transaction reads and writes. The stale read happened in the form-open request 5 minutes ago."
---

## Short answer

Pessimistic locking locks the row as you read it (`FOR UPDATE`). Optimistic locking takes no lock on read and only checks a version on write. Choose by how contended that row is.

```mermaid
flowchart TD
  Q{"Contention on the row?"} -->|"low, or across requests"| O["Optimistic<br/>check version on write"]
  Q -->|"high, few hot rows"| P["Pessimistic<br/>SELECT ... FOR UPDATE"]
  Q -->|"hot counter, flash sale"| U["Atomic UPDATE<br/>WHERE stock > 0"]
```

**3 points to say:**

1. Pessimistic locks first; others wait.
2. Optimistic doesn't lock; on conflict, retry.
3. A form edited over several requests can only use optimistic.

## 1. Pessimistic makes the second writer wait, optimistic makes them redo the work

Two admins, An and Binh, edit product 15. With pessimistic locking, An runs `SELECT ... FOR UPDATE` and holds the row lock until commit. Binh's `FOR UPDATE` waits, then reads the new values. With optimistic locking both read straight away; whoever writes second finds the version no longer matches and has to start again from a fresh read.

A row lock lives only inside one transaction. If An opens a form and saves 5 minutes later, those are two separate requests, so only optimistic locking works.

## 2. Choose by how many people write the same row

Two people rarely edit one customer profile at once, so pick optimistic there: it costs almost nothing and a retry is rare. When many writers hit one row and you need to compute something between the read and the write, pick pessimistic, because waiting in turn is cheaper than constant retries.

A flash sale with 1,000 requests per second on one product should put the check and the write in one statement:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;   -- 0 rows = sold out
```

## 3. `synchronized` only locks inside one JVM

Three instances have three separate locks, so two requests on two instances still overwrite each other. Jobs and other services writing to the same table don't know about the lock either. Lock or check the version in the database, since every write goes through it.

## Follow-up questions

- **Can you combine them?** Yes: optimistic for normal flows, pessimistic for the few rows many people write.
- **Which kind is a conditional UPDATE?** The database takes a short row lock inside the UPDATE itself; it's the best fit for counters.
- **Trap:** Optimistic locking holds no lock on read, but that doesn't always make it faster. With many writers on one row, most of the work is thrown away and retried.
