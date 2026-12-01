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
---

## Short answer

**Pessimistic locking** assumes conflicts will happen, so it **locks before reading** (`SELECT ... FOR UPDATE`); **optimistic locking** assumes they are rare: **no lock**, just **check the `version` on write**. Choose by **how much contention** there is.

```mermaid
flowchart TD
  Q{"Contention on the row?"} -->|"low, or across requests"| O["Optimistic<br/>check version on write"]
  Q -->|"high, few hot rows"| P["Pessimistic<br/>SELECT ... FOR UPDATE"]
  Q -->|"hot counter, flash sale"| U["Atomic UPDATE<br/>WHERE stock > 0"]
```

**3 points to say:**

1. **Pessimistic** locks first and others wait; **optimistic** doesn't lock, and **0 rows means a conflict**, so retry or tell the user.
2. An edit form spanning several requests can only use **optimistic** (no lock survives across HTTP); a flash sale at 1,000 req/s on one SKU can make **90% of optimistic requests fail**.
3. **`synchronized` is no substitute**: it only locks inside one JVM; **the right boundary for correctness is the database**.

## 1. How do they differ?

| Criterion | Optimistic | Pessimistic |
|---|---|---|
| Mechanism | Version check on write | Row lock on read |
| Low conflict | Almost free | Lock cost, waiting |
| High conflict | Constant retries, waste | Orderly queueing |
| Across requests (edit forms) | Yes, version travels along | No, can't hold a lock over HTTP |
| Risk | Errors to handle in UI/retry | Deadlocks, held connections |

## 2. An example with numbers?

- **Editing customer profiles**: a few edits per record per day, the chance of two simultaneous edits is near 0 → optimistic.
- **Flash sale**: 1,000 requests/second on one SKU. Optimistic can make **90% of requests fail** and retry in a storm. Use an atomic UPDATE:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;      -- a short row lock inside the UPDATE itself
```

Or pessimistic, or a queue.

## 3. Why not `synchronized`?

It only locks **inside one JVM**. 3 instances mean 3 independent locks; plus jobs, admin tools and other services also write. **The right boundary for correctness is the database.**

## Follow-up questions

- **Which category is a conditional atomic UPDATE?** It uses the UPDATE's own short row lock; usually the best choice for counters.
- **Is "it depends" a good answer?** No; give contention numbers and retry costs.
- **Can you combine them?** Yes: optimistic for normal edit flows, pessimistic for a few hot spots.
- **Trap:** "Optimistic is always faster because it doesn't lock." Under high contention, retries make it slower.
