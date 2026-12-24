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

**Pessimistic** **locks before reading** (`FOR UPDATE`); **optimistic** **takes no lock** and only **checks a version on write**. Choose by **how much contention** you expect.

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

## 1. How do they differ?

Like a restaurant: pessimistic is booking a table in advance (a sure seat), optimistic is just showing up and leaving if it's full.

| | Optimistic | Pessimistic |
|---|---|---|
| Mechanism | Check version on write | Lock row on read |
| Low contention | Nearly free | Waiting on locks |
| High contention | Endless retries | Orderly queue |
| Across requests | Yes | No |

## 2. How do you pick?

- **Editing a customer profile**: two people rarely edit at once → optimistic.
- **Flash sale**, 1,000 requests/second on one product: optimistic makes most requests fail. Use an atomic UPDATE:

```sql
UPDATE product SET stock = stock - 1
WHERE id = ? AND stock > 0;   -- 0 rows = sold out
```

## 3. Why not `synchronized`?

It locks **inside one JVM** only. Three instances are three separate locks, and jobs and other services write too. **The place that guarantees correctness is the database.**

## Follow-up questions

- **Can you combine them?** Yes: optimistic for normal flows, pessimistic for a few hot spots.
- **What is a conditional UPDATE?** A short row lock inside the UPDATE itself, the best choice for counters.
- **Trap:** "Optimistic is always faster since it doesn't lock." Under high contention, retries make it slower.
